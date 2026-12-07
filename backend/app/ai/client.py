"""Provider-agnostic AI client facade.

Feature modules (`categorizer`, `ocr`, `quick_parse`, `anomaly`, `forecasting`,
`reports`, `rag`, `chat`) call ONLY this facade and `router.ai_execution_scope`.
No feature module imports a vendor SDK (`openai`, `anthropic`, etc.) directly.
"""

import hashlib
import json
from collections.abc import AsyncIterator, Awaitable, Callable
from typing import Any, Never

from pydantic import BaseModel

from app.ai.privacy import UserAiPrivacyContext, allows_ai_execution, is_local_base_url
from app.ai.providers.base import (
    NormalizedAIError,
    TextRequest,
    VisionRequest,
)
from app.ai.providers.openai_provider import OpenAIProvider, strict_json_schema
from app.ai.router import (
    any_env_provider_configured,
    execute_routed,
    get_active_scope,
    log_ai_usage,
    stream_routed,
)
from app.core.cache import app_cache
from app.core.config import get_settings


class AIUnavailableError(RuntimeError):
    """AI not configured or blocked by privacy/budget policy (features degrade cleanly)."""


class AIResponseError(RuntimeError):
    """Provider failed or returned output that does not satisfy the schema."""


# Test-only override hook preserved for mock suites (`test_ai_pipeline_mock.py`, `test_phase8_resilience.py`)
_CLIENT: Any = None
_strict_schema = strict_json_schema


def __getattr__(name: str) -> Any:
    if name == "AsyncOpenAI":
        from app.ai.providers.openai_provider import AsyncOpenAI

        return AsyncOpenAI
    raise AttributeError(f"module {__name__!r} has no attribute {name!r}")


def _default_ai_enabled() -> bool:
    return (_CLIENT is not None) or any_env_provider_configured()


ai_enabled = _default_ai_enabled


def is_ai_allowed(privacy_ctx: UserAiPrivacyContext | None = None) -> bool:
    monkeypatched = ai_enabled is not _default_ai_enabled
    configured = ai_enabled() if monkeypatched else (
        ai_enabled() or bool(privacy_ctx and privacy_ctx.has_user_provider)
    )
    if not configured:
        return False
    if privacy_ctx is not None:
        has_local = is_local_base_url(get_settings().ai_base_url) or privacy_ctx.has_local_provider
        return allows_ai_execution(privacy_ctx, is_local_provider=has_local)
    return True


def content_cache_key(prefix: str, payload: Any) -> str:
    serialized = json.dumps(payload, sort_keys=True, ensure_ascii=False, default=str)
    digest = hashlib.sha256(serialized.encode("utf-8")).hexdigest()[:32]
    return f"ai:{prefix}:{digest}"


def _client() -> Any:
    return _CLIENT


def _override_provider() -> OpenAIProvider | None:
    sdk = _client()
    if sdk is not None:
        return OpenAIProvider(api_key="test-override", sdk_client=sdk)
    return None


def _raise_client_error(exc: NormalizedAIError) -> Never:  # type: ignore[valid-type]
    if exc.kind == "unavailable" and "No eligible AI provider" in str(exc):
        raise AIUnavailableError(str(exc)) from exc
    raise AIResponseError(str(exc)) from exc


async def chat_text(
    messages: list[dict[str, Any]],
    *,
    model: str | None = None,
    temperature: float = 0.4,
    max_tokens: int = 700,
    timeout: float = 25.0,
    cache_key: str | None = None,
    cache_ttl: float = 300.0,
) -> str:
    """Plain completion — narratives, explanations, grounded chat answers."""
    uid, task = get_active_scope()
    if cache_key:
        hit = app_cache.get(cache_key)
        if isinstance(hit, str):
            await log_ai_usage(
                user_id=uid, task=task, provider_id="cache", model=model or "cached", cache_hit=True
            )
            return hit

    override = _override_provider()
    try:
        if override is not None:
            res = await override.generate_text(
                TextRequest(
                    messages=messages,
                    model=model or get_settings().ai_model,
                    temperature=temperature,
                    max_tokens=max_tokens,
                    timeout=timeout,
                )
            )
            content = res.text
        else:
            async def _run(prov, routed_model: str):
                r = await prov.generate_text(
                    TextRequest(
                        messages=messages,
                        model=routed_model,
                        temperature=temperature,
                        max_tokens=max_tokens,
                        timeout=timeout,
                    )
                )
                return r.text, r.usage

            content = await execute_routed(task, _run, user_id=uid, explicit_model=model)
    except NormalizedAIError as exc:
        _raise_client_error(exc)

    if cache_key:
        app_cache.set(cache_key, content, ttl_seconds=cache_ttl)
    return content


async def chat_stream(
    messages: list[dict[str, Any]],
    *,
    model: str | None = None,
    temperature: float = 0.3,
    max_tokens: int = 500,
    timeout: float = 30.0,
) -> AsyncIterator[str]:
    """Stream text deltas from the routed model across the fallback chain."""
    uid, task = get_active_scope()
    override = _override_provider()
    try:
        if override is not None:
            async for chunk in override.stream(
                TextRequest(
                    messages=messages,
                    model=model or get_settings().ai_model,
                    temperature=temperature,
                    max_tokens=max_tokens,
                    timeout=timeout,
                )
            ):
                if chunk.delta:
                    yield chunk.delta
            return

        async for delta in stream_routed(
            task,
            messages,
            user_id=uid,
            temperature=temperature,
            max_tokens=max_tokens,
            timeout=timeout,
        ):
            yield delta
    except NormalizedAIError as exc:
        _raise_client_error(exc)


async def chat_structured[ModelT: BaseModel](
    messages: list[dict[str, Any]],
    schema: type[ModelT],
    *,
    model: str | None = None,
    temperature: float = 0.1,
    max_tokens: int = 1500,
    timeout: float = 25.0,
    cache_key: str | None = None,
    cache_ttl: float = 600.0,
) -> ModelT:
    """Completion forced into a Pydantic v2 schema with 1 automatic repair round."""
    uid, task = get_active_scope()
    if cache_key:
        cached = app_cache.get(cache_key)
        if isinstance(cached, schema):
            await log_ai_usage(
                user_id=uid, task=task, provider_id="cache", model=model or "cached", cache_hit=True
            )
            return cached

    override = _override_provider()
    try:
        if override is not None:
            res = await override.generate_structured(
                TextRequest(
                    messages=messages,
                    model=model or get_settings().ai_model,
                    temperature=temperature,
                    max_tokens=max_tokens,
                    timeout=timeout,
                ),
                schema,
            )
            validated = res.data
        else:
            async def _run(prov, routed_model: str):
                r = await prov.generate_structured(
                    TextRequest(
                        messages=messages,
                        model=routed_model,
                        temperature=temperature,
                        max_tokens=max_tokens,
                        timeout=timeout,
                    ),
                    schema,
                )
                return r.data, r.usage

            validated = await execute_routed(task, _run, user_id=uid, explicit_model=model)
    except NormalizedAIError as exc:
        _raise_client_error(exc)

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
    """Bounded function-calling loop across any tool-capable provider."""
    _ = max_rounds
    uid, task = get_active_scope()
    override = _override_provider()
    try:
        if override is not None:
            res = await override.call_with_tools(
                TextRequest(
                    messages=messages,
                    model=model or get_settings().ai_model,
                    temperature=temperature,
                    max_tokens=max_tokens,
                    timeout=timeout,
                ),
                tools,
                tool_executor,
            )
            return res.text, res.tool_records

        async def _run(prov, routed_model: str):
            r = await prov.call_with_tools(
                TextRequest(
                    messages=messages,
                    model=routed_model,
                    temperature=temperature,
                    max_tokens=max_tokens,
                    timeout=timeout,
                ),
                tools,
                tool_executor,
            )
            return (r.text, r.tool_records), r.usage

        return await execute_routed(task, _run, user_id=uid, explicit_model=model)
    except NormalizedAIError as exc:
        _raise_client_error(exc)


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
    uid, _ = get_active_scope()
    if cache_key:
        cached = app_cache.get(cache_key)
        if isinstance(cached, schema):
            await log_ai_usage(
                user_id=uid, task="ocr", provider_id="cache", model=model or "cached", cache_hit=True
            )
            return cached

    override = _override_provider()
    try:
        if override is not None:
            res = await override.vision_structured(
                VisionRequest(
                    prompt=prompt,
                    image_bytes=image_bytes,
                    mime_type=mime_type,
                    model=model or get_settings().ai_vision_model,
                    system_prompt=system_prompt,
                    temperature=temperature,
                    max_tokens=max_tokens,
                    timeout=timeout,
                ),
                schema,
            )
            validated = res.data
        else:
            async def _run(prov, routed_model: str):
                r = await prov.vision_structured(
                    VisionRequest(
                        prompt=prompt,
                        image_bytes=image_bytes,
                        mime_type=mime_type,
                        model=routed_model,
                        system_prompt=system_prompt,
                        temperature=temperature,
                        max_tokens=max_tokens,
                        timeout=timeout,
                    ),
                    schema,
                )
                return r.data, r.usage

            validated = await execute_routed("ocr", _run, user_id=uid, explicit_model=model)
    except NormalizedAIError as exc:
        _raise_client_error(exc)

    if cache_key:
        app_cache.set(cache_key, validated, ttl_seconds=cache_ttl)
    return validated


async def embed_texts(
    texts: list[str], *, timeout: float = 15.0
) -> list[list[float]]:
    """Batch embeddings for the pgvector semantic path (Feature 6)."""
    if not texts:
        return []
    uid, _ = get_active_scope()
    dims = get_settings().ai_embedding_dimensions
    override = _override_provider()
    try:
        if override is not None:
            res = await override.embed(
                texts,
                model=get_settings().ai_embedding_model,
                dimensions=dims,
                timeout=timeout,
            )
            return res.vectors

        async def _run(prov, routed_model: str):
            r = await prov.embed(
                texts,
                model=routed_model,
                dimensions=dims,
                timeout=timeout,
            )
            return r.vectors, r.usage

        return await execute_routed("embeddings", _run, user_id=uid)
    except NormalizedAIError as exc:
        _raise_client_error(exc)
