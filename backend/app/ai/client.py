"""Provider-agnostic AI client (OpenAI-compatible SDK pattern).

One lazily-created AsyncOpenAI client configured from env — points at OpenAI,
Gemini's OpenAI-compatible endpoint, OpenRouter, or any local gateway by
changing AI_BASE_URL / AI_API_KEY / AI_MODEL in backend/.env. Nothing else in
the AI layer touches provider APIs directly.

Guarantees (documents/rules.md + the AI upgrade spec):
- Structured outputs always end as validated Pydantic v2 models — malformed
  JSON from the LLM can never leak into the app (strict json_schema is
  attempted first, json_object is the portable fallback, and one repair round
  re-feeds Pydantic validation errors to the model).
- Non-blocking: everything is async over the SDK's httpx client.
"""

import asyncio
import base64
from typing import Any
from weakref import WeakKeyDictionary

from openai import APIError, APIStatusError, AsyncOpenAI
from pydantic import BaseModel, ValidationError

from app.core.config import get_settings


class AIUnavailableError(RuntimeError):
    """AI_API_KEY not configured (features degrade instead of failing)."""


class AIResponseError(RuntimeError):
    """Provider failed or returned JSON that does not satisfy the schema."""


_CLIENT: AsyncOpenAI | None = None
_CLIENTS: WeakKeyDictionary[asyncio.AbstractEventLoop, AsyncOpenAI] = WeakKeyDictionary()


def ai_enabled() -> bool:
    return bool(get_settings().ai_api_key)


def _client() -> AsyncOpenAI:
    if _CLIENT is not None:
        return _CLIENT
    settings = get_settings()
    if not settings.ai_api_key:
        raise AIUnavailableError("AI_API_KEY is not configured")
    loop = asyncio.get_running_loop()
    client = _CLIENTS.get(loop)
    if client is None:
        # One httpx pool per running event loop so loop teardown never stales another loop.
        client = AsyncOpenAI(
            base_url=settings.ai_base_url,
            api_key=settings.ai_api_key,
            timeout=60,
            max_retries=1,
        )
        _CLIENTS[loop] = client
    return client


def _strict_schema(schema: type[BaseModel]) -> dict:
    """Pydantic JSON schema → strict-mode object schema (all fields required,
    no defaults, no additional properties — recursively for nested models)."""

    def normalize(node: dict) -> dict:
        if not isinstance(node, dict):
            return node
        for value in node.values():
            normalize(value)
        if node.get("type") == "object" or "properties" in node:
            for prop in node.get("properties", {}).values():
                prop.pop("default", None)
                prop.pop("title", None)
            node["required"] = list(node.get("properties", {}))
            node["additionalProperties"] = False
        node.pop("title", None)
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
) -> str:
    """Plain completion — narratives, explanations, grounded chat answers."""
    try:
        response = await _client().chat.completions.create(
            model=model or get_settings().ai_model,
            messages=messages,  # type: ignore[arg-type]
            temperature=temperature,
            max_tokens=max_tokens,
        )
    except APIError as exc:
        # Provider outages/limits surface as APIError — normalize so every
        # caller's `except (AIUnavailableError, AIResponseError)` degrades
        # gracefully instead of leaking a 500.
        raise AIResponseError(f"Provider error: {exc}") from exc
    content = response.choices[0].message.content
    if not content:
        raise AIResponseError("Empty completion")
    return content


async def chat_structured[ModelT: BaseModel](
    messages: list[dict],
    schema: type[ModelT],
    *,
    model: str | None = None,
    temperature: float = 0.1,
    max_tokens: int = 1500,
) -> ModelT:
    """Completion forced into a Pydantic v2 schema. Tries strict json_schema,
    falls back to json_object on providers that reject it, and runs one repair
    round (with the validation error fed back) if the payload still fails."""

    async def complete(extra_messages: list[dict], response_format: dict) -> str:
        req_messages: Any = [*messages, *extra_messages]
        req_format: Any = response_format
        response = await _client().chat.completions.create(
            model=model or get_settings().ai_model,
            messages=req_messages,
            temperature=temperature,
            max_tokens=max_tokens,
            response_format=req_format,
        )
        content = response.choices[0].message.content
        if not content:
            raise AIResponseError("Empty completion")
        return content

    try:
        try:
            raw = await complete([], _schema_response_format(schema))
        except APIStatusError as exc:
            if exc.status_code not in (400, 422):
                raise
            # Gateway without json_schema support — portable json_object fallback.
            raw = await complete([], {"type": "json_object"})

        try:
            return schema.model_validate_json(raw)
        except ValidationError as exc:
            # One repair round: show the model its output + the validation errors.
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
                return schema.model_validate_json(raw2)
            except ValidationError as exc2:
                raise AIResponseError(
                    f"{schema.__name__} failed validation after repair: {exc2.errors()[:2]}"
                ) from exc2
    except APIError as exc:
        # Provider outages/limits surface as APIError — normalize so every caller's
        # `except (AIUnavailableError, AIResponseError)` degrades gracefully.
        raise AIResponseError(f"Provider error: {exc}") from exc


async def vision_structured[ModelT: BaseModel](
    prompt: str,
    image_bytes: bytes,
    mime_type: str,
    schema: type[ModelT],
    *,
    model: str | None = None,
    temperature: float = 0.1,
    max_tokens: int = 2000,
) -> ModelT:
    """Vision completion (receipt/bill OCR) forced into a Pydantic schema."""
    data_url = f"data:{mime_type};base64," + base64.b64encode(image_bytes).decode("ascii")
    messages = [
        {
            "role": "user",
            "content": [
                {"type": "text", "text": prompt},
                {"type": "image_url", "image_url": {"url": data_url}},
            ],
        }
    ]
    return await chat_structured(
        messages,
        schema,
        model=model or get_settings().ai_vision_model,
        temperature=temperature,
        max_tokens=max_tokens,
    )


async def embed_texts(texts: list[str]) -> list[list[float]]:
    """Batch embeddings for the pgvector semantic path (Feature 6).

    Validates the returned vector length against AI_EMBEDDING_DIMENSIONS so a
    misconfigured model surfaces as a clean AIResponseError (degrading
    callers) instead of an obscure asyncpg dimension-mismatch error at
    upsert time."""
    if not texts:
        return []
    settings = get_settings()
    try:
        response = await _client().embeddings.create(
            model=settings.ai_embedding_model,
            input=texts,
            dimensions=settings.ai_embedding_dimensions,
        )
    except APIError as exc:
        raise AIResponseError(f"Provider error: {exc}") from exc
    vectors = [item.embedding for item in response.data]
    for vector in vectors:
        if len(vector) != settings.ai_embedding_dimensions:
            raise AIResponseError(
                f"{settings.ai_embedding_model} returned {len(vector)} dims; "
                f"expected {settings.ai_embedding_dimensions} (pgvector column)"
            )
    return vectors
