"""Provider-agnostic AI client facade.

Phase 2 upgrades over baseline:
- Recursive strict-schema sanitizer strips validation keywords (`pattern`,
  `minLength`, `maxLength`, `minimum`, `maximum`, `default`) that cause strict
  `json_schema` rejections on OpenAI-compatible gateways, while Pydantic v2
  still enforces every constraint at runtime (+ 1 repair round).
- Per-task timeouts + exponential backoff with random jitter on transient HTTP /
  rate-limit / timeout errors.
- Content-hash response caching (`cache_key` + `cache_ttl`) via `app_cache`.
- Native tool-calling (`chat_with_tools`) and async chunk streaming (`chat_stream`).
"""

import asyncio
import base64
import hashlib
import json
import random
from collections.abc import AsyncIterator, Awaitable, Callable
from typing import Any
from weakref import WeakKeyDictionary

from openai import APIConnectionError, APIError, APIStatusError, APITimeoutError, AsyncOpenAI
from pydantic import BaseModel, ValidationError

from app.ai.privacy import UserAiPrivacyContext, allows_ai_execution, is_local_base_url
from app.core.cache import app_cache
from app.core.config import get_settings


class AIUnavailableError(RuntimeError):
    """AI not configured or blocked by privacy policy (features degrade cleanly)."""


class AIResponseError(RuntimeError):
    """Provider failed or returned output that does not satisfy the schema."""


_CLIENT: AsyncOpenAI | None = None
_CLIENTS: WeakKeyDictionary[asyncio.AbstractEventLoop, AsyncOpenAI] = WeakKeyDictionary()

# Validation keywords rejected by strict structured-output grammars on several providers.
# Runtime Pydantic validation still checks all of them after generation.
_UNSUPPORTED_STRICT_KEYS = {
    "default",
    "title",
    "minimum",
    "maximum",
    "exclusiveMinimum",
    "exclusiveMaximum",
    "minLength",
    "maxLength",
    "minItems",
    "maxItems",
    "pattern",
    "format",
}


def ai_enabled() -> bool:
    settings = get_settings()
    return bool(settings.ai_api_key) or is_local_base_url(settings.ai_base_url) or (_CLIENT is not None)


def is_ai_allowed(privacy_ctx: UserAiPrivacyContext | None = None) -> bool:
    if not ai_enabled():
        return False
    if privacy_ctx is not None:
        return allows_ai_execution(
            privacy_ctx, is_local_provider=is_local_base_url(get_settings().ai_base_url)
        )
    return True


def content_cache_key(prefix: str, payload: Any) -> str:
    serialized = json.dumps(payload, sort_keys=True, ensure_ascii=False, default=str)
    digest = hashlib.sha256(serialized.encode("utf-8")).hexdigest()[:32]
    return f"ai:{prefix}:{digest}"


def _client() -> AsyncOpenAI:
    if _CLIENT is not None:
        return _CLIENT
    settings = get_settings()
    local = is_local_base_url(settings.ai_base_url)
    if not settings.ai_api_key and not local:
        raise AIUnavailableError("AI provider is not configured")
    loop = asyncio.get_running_loop()
    client = _CLIENTS.get(loop)
    if client is None:
        client = AsyncOpenAI(
            base_url=settings.ai_base_url,
            api_key=settings.ai_api_key or "local-no-key",
            timeout=30.0,
            max_retries=0,  # retries handled explicitly below with jitter
        )
        _CLIENTS[loop] = client
    return client


async def _call_with_backoff[T](
    op: Callable[[], Awaitable[T]],
    *,
    max_attempts: int = 2,
    base_delay: float = 0.35,
) -> T:
    last_exc: Exception | None = None
    for attempt in range(max_attempts):
        try:
            return await op()
        except (APITimeoutError, APIConnectionError) as exc:
            last_exc = exc
        except APIStatusError as exc:
            if exc.status_code not in (408, 409, 429, 500, 502, 503, 504):
                raise
            last_exc = exc
        if attempt + 1 < max_attempts:
            delay = base_delay * (2**attempt) + random.uniform(0.05, 0.25)
            await asyncio.sleep(delay)
    assert last_exc is not None
    raise last_exc


def _strict_schema(schema: type[BaseModel]) -> dict:
    """Pydantic JSON schema -> strict-mode object schema (all fields required,
    no defaults, no additional properties, unsupported validation keys stripped
    recursively across nested models, arrays, and anyOf unions)."""

    def normalize(node: Any) -> Any:
        if isinstance(node, list):
            return [normalize(item) for item in node]
        if not isinstance(node, dict):
            return node
        for k in list(node.keys()):
            if k in _UNSUPPORTED_STRICT_KEYS and k != "type":
                node.pop(k, None)
        for key, value in list(node.items()):
            node[key] = normalize(value)
        if node.get("type") == "object" or "properties" in node:
            props = node.get("properties", {})
            if isinstance(props, dict):
                for prop in props.values():
                    if isinstance(prop, dict):
                        for k in _UNSUPPORTED_STRICT_KEYS:
                            prop.pop(k, None)
                node["required"] = list(props.keys())
            node["additionalProperties"] = False
        return node

    return normalize(schema.model_json_schema())


def _schema_response_format(schema: type[BaseModel]) -> dict:
    return {
        "type": "json_schema",
        "json_schema": {
            "name": schema.__name__,
            "schema": _strict_schema(schema),
            "strict": True,
        },
    }


async def chat_text(
    messages: list[dict],
    *,
    model: str | None = None,
    temperature: float = 0.4,
    max_tokens: int = 700,
    timeout: float = 25.0,
    cache_key: str | None = None,
    cache_ttl: float = 300.0,
) -> str:
    """Plain completion — narratives, explanations, grounded chat answers."""
    if cache_key:
        hit = app_cache.get(cache_key)
        if isinstance(hit, str):
            return hit

    target_model = model or get_settings().ai_model
    try:
        response = await _call_with_backoff(
            lambda: _client().chat.completions.create(
                model=target_model,
                messages=messages,  # type: ignore[arg-type]
                temperature=temperature,
                max_tokens=max_tokens,
                timeout=timeout,
            )
        )
    except APIError as exc:
        raise AIResponseError("AI provider request failed") from exc

    content = response.choices[0].message.content if response.choices else None
    if not content:
        raise AIResponseError("Empty completion")
    if cache_key:
        app_cache.set(cache_key, content, ttl_seconds=cache_ttl)
    return content


async def chat_stream(
    messages: list[dict],
    *,
    model: str | None = None,
    temperature: float = 0.3,
    max_tokens: int = 500,
    timeout: float = 30.0,
) -> AsyncIterator[str]:
    """Stream text deltas from the configured model."""
    target_model = model or get_settings().ai_model
    try:
        stream = await _client().chat.completions.create(
            model=target_model,
            messages=messages,  # type: ignore[arg-type]
            temperature=temperature,
            max_tokens=max_tokens,
            timeout=timeout,
            stream=True,
        )
        async for chunk in stream:
            if chunk.choices and chunk.choices[0].delta and chunk.choices[0].delta.content:
                yield chunk.choices[0].delta.content
    except APIError as exc:
        raise AIResponseError("AI streaming request failed") from exc


async def chat_structured[ModelT: BaseModel](
    messages: list[dict],
    schema: type[ModelT],
    *,
    model: str | None = None,
    temperature: float = 0.1,
    max_tokens: int = 1500,
    timeout: float = 25.0,
    cache_key: str | None = None,
    cache_ttl: float = 600.0,
) -> ModelT:
    """Completion forced into a Pydantic v2 schema. Tries strict json_schema,
    falls back to json_object on providers that reject it, and runs one repair
    round (with validation errors fed back) if the payload still fails."""
    if cache_key:
        cached = app_cache.get(cache_key)
        if isinstance(cached, schema):
            return cached

    target_model = model or get_settings().ai_model

    async def complete(extra_messages: list[dict], response_format: dict) -> str:
        req_messages: Any = [*messages, *extra_messages]
        req_format: Any = response_format
        response = await _call_with_backoff(
            lambda: _client().chat.completions.create(
                model=target_model,
                messages=req_messages,
                temperature=temperature,
                max_tokens=max_tokens,
                response_format=req_format,
                timeout=timeout,
            )
        )
        content = response.choices[0].message.content if response.choices else None
        if not content:
            raise AIResponseError("Empty completion")
        return content

    try:
        try:
            raw = await complete([], _schema_response_format(schema))
        except APIStatusError as exc:
            if exc.status_code not in (400, 422):
                raise
            raw = await complete([], {"type": "json_object"})

        try:
            validated = schema.model_validate_json(raw)
        except ValidationError as exc:
            raw2 = await complete(
                [
                    {"role": "assistant", "content": raw},
                    {
                        "role": "user",
                        "content": (
                            "Your JSON failed schema validation: "
                            f"{exc.errors()[:4]}. Return corrected JSON only, no prose."
                        ),
                    },
                ],
                {"type": "json_object"},
            )
            try:
                validated = schema.model_validate_json(raw2)
            except ValidationError as exc2:
                raise AIResponseError(
                    f"{schema.__name__} failed validation after repair"
                ) from exc2
    except APIError as exc:
        raise AIResponseError("AI provider request failed") from exc

    if cache_key:
        app_cache.set(cache_key, validated, ttl_seconds=cache_ttl)
    return validated


async def chat_with_tools(
    messages: list[dict[str, Any]],
    tools: list[dict[str, Any]],
    tool_executor: Callable[[str, dict[str, Any]], Awaitable[dict[str, Any]]],
    *,
    model: str | None = None,
    temperature: float = 0.2,
    max_tokens: int = 500,
    max_rounds: int = 3,
    timeout: float = 25.0,
) -> tuple[str, list[dict[str, Any]]]:
    """Bounded function-calling loop. Returns `(final_text, executed_tool_records)`."""
    target_model = model or get_settings().ai_model
    convo: list[dict[str, Any]] = list(messages)
    executed: list[dict[str, Any]] = []

    try:
        for _round in range(max_rounds):
            response = await _call_with_backoff(
                lambda: _client().chat.completions.create(
                    model=target_model,
                    messages=convo,  # type: ignore[arg-type]
                    tools=tools,  # type: ignore[arg-type]
                    tool_choice="auto",
                    temperature=temperature,
                    max_tokens=max_tokens,
                    timeout=timeout,
                )
            )
            msg = response.choices[0].message if response.choices else None
            if msg is None:
                raise AIResponseError("Empty tool-calling response")

            tool_calls = getattr(msg, "tool_calls", None) or []
            if not tool_calls:
                text = (msg.content or "").strip()
                if not text:
                    raise AIResponseError("Empty assistant answer")
                return text, executed

            convo.append(
                {
                    "role": "assistant",
                    "content": msg.content or "",
                    "tool_calls": [
                        {
                            "id": tc.id,
                            "type": "function",
                            "function": {
                                "name": tc.function.name,
                                "arguments": tc.function.arguments or "{}",
                            },
                        }
                        for tc in tool_calls
                    ],
                }
            )

            async def _invoke(tc: Any) -> tuple[str, str, dict[str, Any], dict[str, Any]]:
                name = tc.function.name
                try:
                    args = json.loads(tc.function.arguments or "{}")
                    if not isinstance(args, dict):
                        args = {}
                except ValueError:
                    args = {}
                out = await tool_executor(name, args)
                return tc.id, name, args, out

            results = await asyncio.gather(*(_invoke(tc) for tc in tool_calls))
            for call_id, name, args, out in results:
                executed.append({"tool": name, "args": args, "output": out})
                # Remove internal raw citation helpers before handing prompt JSON to LLM
                llm_view = {k: v for k, v in out.items() if not k.startswith("_")}
                convo.append(
                    {
                        "role": "tool",
                        "tool_call_id": call_id,
                        "content": json.dumps(llm_view, ensure_ascii=False, default=str),
                    }
                )

        # Final synthesis turn without tools if max_rounds reached
        final_resp = await _call_with_backoff(
            lambda: _client().chat.completions.create(
                model=target_model,
                messages=convo,  # type: ignore[arg-type]
                temperature=temperature,
                max_tokens=max_tokens,
                timeout=timeout,
            )
        )
        final_text = (
            final_resp.choices[0].message.content
            if final_resp.choices and final_resp.choices[0].message.content
            else ""
        ).strip()
        if not final_text:
            raise AIResponseError("Empty synthesis after tool execution")
        return final_text, executed
    except APIError as exc:
        raise AIResponseError("AI tool-calling request failed") from exc


async def vision_structured[ModelT: BaseModel](
    prompt: str,
    image_bytes: bytes,
    mime_type: str,
    schema: type[ModelT],
    *,
    system_prompt: str | None = None,
    model: str | None = None,
    temperature: float = 0.1,
    max_tokens: int = 2000,
    timeout: float = 35.0,
    cache_key: str | None = None,
    cache_ttl: float = 900.0,
) -> ModelT:
    """Vision completion (receipt/bill OCR) forced into a Pydantic schema."""
    data_url = f"data:{mime_type};base64," + base64.b64encode(image_bytes).decode("ascii")
    messages: list[dict[str, Any]] = []
    if system_prompt:
        messages.append({"role": "system", "content": system_prompt})
    messages.append(
        {
            "role": "user",
            "content": [
                {"type": "text", "text": prompt},
                {"type": "image_url", "image_url": {"url": data_url}},
            ],
        }
    )
    return await chat_structured(
        messages,
        schema,
        model=model or get_settings().ai_vision_model,
        temperature=temperature,
        max_tokens=max_tokens,
        timeout=timeout,
        cache_key=cache_key,
        cache_ttl=cache_ttl,
    )


async def embed_texts(
    texts: list[str], *, timeout: float = 15.0
) -> list[list[float]]:
    """Batch embeddings for the pgvector semantic path (Feature 6)."""
    if not texts:
        return []
    settings = get_settings()
    try:
        response = await _call_with_backoff(
            lambda: _client().embeddings.create(
                model=settings.ai_embedding_model,
                input=texts,
                dimensions=settings.ai_embedding_dimensions,
                timeout=timeout,
            )
        )
    except APIError as exc:
        raise AIResponseError("Embedding provider request failed") from exc
    vectors = [item.embedding for item in response.data]
    for vector in vectors:
        if len(vector) != settings.ai_embedding_dimensions:
            raise AIResponseError(
                f"Embedding model returned {len(vector)} dims; "
                f"expected {settings.ai_embedding_dimensions}"
            )
    return vectors
