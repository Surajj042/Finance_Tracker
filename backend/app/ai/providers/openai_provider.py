"""OpenAI hosted adapter (and base for OpenAI-compatible gateways)."""

import asyncio
import base64
import json
import time
from collections.abc import AsyncIterator
from typing import Any

from openai import APIConnectionError, APIError, APIStatusError, APITimeoutError, AsyncOpenAI
from pydantic import BaseModel, ValidationError

from app.ai.providers.base import (
    AIProvider,
    EmbedResult,
    HealthStatus,
    ModelInfo,
    NormalizedAIError,
    NormalizedUsage,
    ProviderCapabilities,
    StreamChunk,
    StructuredResult,
    TextRequest,
    TextResult,
    ToolExecutor,
    ToolResult,
    VisionRequest,
    catalog_models_for_provider,
    classify_http_error,
)
from app.core.cache import app_cache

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


def strict_json_schema(schema: type[BaseModel]) -> dict[str, Any]:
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


def _extract_openai_usage(resp: Any, provider: AIProvider, model: str) -> NormalizedUsage:
    u = getattr(resp, "usage", None)
    if u is None:
        return NormalizedUsage()
    in_tok = int(getattr(u, "prompt_tokens", 0) or 0)
    out_tok = int(getattr(u, "completion_tokens", 0) or 0)
    details = getattr(u, "prompt_tokens_details", None)
    cached = int(getattr(details, "cached_tokens", 0) or 0) if details else 0
    usage = NormalizedUsage(input_tokens=in_tok, output_tokens=out_tok, cached_tokens=cached)
    usage.estimated_cost_usd = provider.estimate_cost(usage, model)
    return usage


def _normalize_sdk_error(provider_id: str, exc: Exception) -> NormalizedAIError:
    if isinstance(exc, NormalizedAIError):
        return exc
    if isinstance(exc, APITimeoutError):
        return NormalizedAIError(
            "timeout", f"{provider_id}: request timed out", provider_id=provider_id, retryable=True
        )
    if isinstance(exc, APIConnectionError):
        return NormalizedAIError(
            "unavailable",
            f"{provider_id}: network connection failed",
            provider_id=provider_id,
            retryable=True,
        )
    if isinstance(exc, APIStatusError):
        return classify_http_error(provider_id, exc.status_code, str(exc))
    return NormalizedAIError(
        "unavailable", f"{provider_id}: provider request failed", provider_id=provider_id, retryable=False
    )


class OpenAIProvider(AIProvider):
    id = "openai"
    display_name = "OpenAI"
    capabilities = ProviderCapabilities(
        structured=True,
        tools=True,
        vision=True,
        embeddings=True,
        streaming=True,
        is_local=False,
        max_context=128_000,
    )

    def __init__(
        self,
        *,
        api_key: str | None = None,
        base_url: str | None = None,
        http_client: Any = None,
        sdk_client: Any = None,
    ) -> None:
        super().__init__(api_key=api_key, base_url=base_url, http_client=http_client)
        self._sdk_client = sdk_client

    def _sdk(self) -> AsyncOpenAI:
        if self._sdk_client is not None:
            return self._sdk_client
        if not self.api_key and not self.capabilities.is_local:
            raise NormalizedAIError(
                "auth", f"{self.id}: API key is not configured", provider_id=self.id
            )
        return AsyncOpenAI(
            base_url=self.base_url or "https://api.openai.com/v1",
            api_key=self.api_key or "local-no-key",
            http_client=self._http_client,
            max_retries=0,
        )

    async def list_models(self) -> list[ModelInfo]:
        base_models = catalog_models_for_provider(self.id)
        if not self.api_key and not self.capabilities.is_local:
            return base_models

        cache_k = f"models:{self.id}:{self.base_url or 'default'}"
        cached = app_cache.get(cache_k)
        if isinstance(cached, list):
            return cached

        known_by_id = {m.id: m for m in base_models}
        try:
            sdk = self._sdk()
            page = await sdk.models.list(timeout=6.0)
            out = list(base_models)
            for item in getattr(page, "data", [])[:60]:
                mid = getattr(item, "id", "")
                if not mid or mid in known_by_id:
                    continue
                is_embed = "embed" in mid.lower()
                is_vis = any(v in mid.lower() for v in ("4o", "4.1", "vision", "pixtral", "vl"))
                out.append(
                    ModelInfo(
                        id=mid,
                        name=mid,
                        provider_id=self.id,
                        capabilities=ProviderCapabilities(
                            structured=not is_embed,
                            tools=not is_embed,
                            vision=is_vis,
                            embeddings=is_embed,
                            streaming=not is_embed,
                            is_local=self.capabilities.is_local,
                            max_context=128_000,
                        ),
                    )
                )
            app_cache.set(cache_k, out, ttl_seconds=600)
            return out
        except Exception:
            return base_models

    async def generate_text(self, req: TextRequest) -> TextResult:
        try:
            resp = await self._sdk().chat.completions.create(
                model=req.model,
                messages=req.messages,  # type: ignore[arg-type]
                temperature=req.temperature,
                max_tokens=req.max_tokens,
                timeout=req.timeout,
            )
        except APIError as exc:
            raise _normalize_sdk_error(self.id, exc) from exc

        content = resp.choices[0].message.content if resp.choices else None
        if not content:
            raise NormalizedAIError(
                "invalid_output", f"{self.id}: empty completion", provider_id=self.id
            )
        return TextResult(
            text=content,
            model=req.model,
            provider_id=self.id,
            usage=_extract_openai_usage(resp, self, req.model),
        )

    async def generate_structured[ModelT: BaseModel](
        self, req: TextRequest, schema: type[ModelT]
    ) -> StructuredResult[ModelT]:
        sdk = self._sdk()
        total_usage = NormalizedUsage()
        strict_fmt = {
            "type": "json_schema",
            "json_schema": {
                "name": schema.__name__,
                "schema": strict_json_schema(schema),
                "strict": True,
            },
        }

        async def _complete(extra_msgs: list[dict[str, Any]], fmt: dict[str, Any]) -> str:
            msgs: Any = [*req.messages, *extra_msgs]
            if fmt.get("type") == "json_object" and not extra_msgs:
                # Ensure prompt explicitly mentions JSON + schema fields for json_object gateways
                schema_hint = json.dumps(schema.model_json_schema().get("properties", {}))
                msgs = [
                    *msgs,
                    {
                        "role": "user",
                        "content": f"Respond with valid JSON matching these properties: {schema_hint}",
                    },
                ]
            resp = await sdk.chat.completions.create(
                model=req.model,
                messages=msgs,
                temperature=req.temperature,
                max_tokens=req.max_tokens,
                response_format=fmt,  # type: ignore[arg-type]
                timeout=req.timeout,
            )
            total_usage.add(_extract_openai_usage(resp, self, req.model))
            text = resp.choices[0].message.content if resp.choices else None
            if not text:
                raise NormalizedAIError(
                    "invalid_output", f"{self.id}: empty structured output", provider_id=self.id
                )
            return text

        try:
            try:
                raw = await _complete([], strict_fmt)
            except APIStatusError as exc:
                if exc.status_code not in (400, 422):
                    raise
                raw = await _complete([], {"type": "json_object"})

            try:
                parsed = schema.model_validate_json(raw)
            except ValidationError as exc:
                raw2 = await _complete(
                    [
                        {"role": "assistant", "content": raw},
                        {
                            "role": "user",
                            "content": (
                                f"Your JSON failed schema validation: {exc.errors()[:4]}. "
                                "Return corrected JSON only, no prose."
                            ),
                        },
                    ],
                    {"type": "json_object"},
                )
                try:
                    parsed = schema.model_validate_json(raw2)
                except ValidationError as exc2:
                    raise NormalizedAIError(
                        "invalid_output",
                        f"{self.id}: {schema.__name__} failed schema validation after repair",
                        provider_id=self.id,
                    ) from exc2
            return StructuredResult(
                data=parsed, model=req.model, provider_id=self.id, usage=total_usage
            )
        except APIError as exc:
            raise _normalize_sdk_error(self.id, exc) from exc

    async def stream(self, req: TextRequest) -> AsyncIterator[StreamChunk]:
        try:
            stream = await self._sdk().chat.completions.create(
                model=req.model,
                messages=req.messages,  # type: ignore[arg-type]
                temperature=req.temperature,
                max_tokens=req.max_tokens,
                timeout=req.timeout,
                stream=True,
                stream_options={"include_usage": True},
            )
            final_usage = NormalizedUsage()
            async for chunk in stream:
                if getattr(chunk, "usage", None):
                    final_usage = _extract_openai_usage(chunk, self, req.model)
                if chunk.choices and chunk.choices[0].delta and chunk.choices[0].delta.content:
                    yield StreamChunk(delta=chunk.choices[0].delta.content)
            yield StreamChunk(delta="", done=True, usage=final_usage)
        except APIError as exc:
            raise _normalize_sdk_error(self.id, exc) from exc

    async def call_with_tools(
        self, req: TextRequest, tools: list[dict[str, Any]], executor: ToolExecutor
    ) -> ToolResult:
        sdk = self._sdk()
        convo: list[dict[str, Any]] = list(req.messages)
        executed: list[dict[str, Any]] = []
        total_usage = NormalizedUsage()

        try:
            for _ in range(3):
                resp = await sdk.chat.completions.create(
                    model=req.model,
                    messages=convo,  # type: ignore[arg-type]
                    tools=tools,  # type: ignore[arg-type]
                    tool_choice="auto",
                    temperature=req.temperature,
                    max_tokens=req.max_tokens,
                    timeout=req.timeout,
                )
                total_usage.add(_extract_openai_usage(resp, self, req.model))
                msg = resp.choices[0].message if resp.choices else None
                if msg is None:
                    raise NormalizedAIError(
                        "invalid_output", f"{self.id}: empty response", provider_id=self.id
                    )
                tcs = getattr(msg, "tool_calls", None) or []
                if not tcs:
                    text = (msg.content or "").strip()
                    if not text:
                        raise NormalizedAIError(
                            "invalid_output", f"{self.id}: empty answer", provider_id=self.id
                        )
                    return ToolResult(
                        text=text,
                        tool_records=executed,
                        model=req.model,
                        provider_id=self.id,
                        usage=total_usage,
                    )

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
                            for tc in tcs
                        ],
                    }
                )

                async def _run_tc(tc: Any) -> tuple[str, str, dict[str, Any], dict[str, Any]]:
                    try:
                        parsed_args = json.loads(tc.function.arguments or "{}")
                        if not isinstance(parsed_args, dict):
                            parsed_args = {}
                    except ValueError:
                        parsed_args = {}
                    out = await executor(tc.function.name, parsed_args)
                    return tc.id, tc.function.name, parsed_args, out

                results = await asyncio.gather(*(_run_tc(tc) for tc in tcs))
                for call_id, name, args, out in results:
                    executed.append({"tool": name, "args": args, "output": out})
                    llm_view = {k: v for k, v in out.items() if not k.startswith("_")}
                    convo.append(
                        {
                            "role": "tool",
                            "tool_call_id": call_id,
                            "content": json.dumps(llm_view, ensure_ascii=False, default=str),
                        }
                    )

            final_resp = await sdk.chat.completions.create(
                model=req.model,
                messages=convo,  # type: ignore[arg-type]
                temperature=req.temperature,
                max_tokens=req.max_tokens,
                timeout=req.timeout,
            )
            total_usage.add(_extract_openai_usage(final_resp, self, req.model))
            final_text = (
                final_resp.choices[0].message.content
                if final_resp.choices and final_resp.choices[0].message.content
                else ""
            ).strip()
            if not final_text:
                raise NormalizedAIError(
                    "invalid_output", f"{self.id}: empty synthesis", provider_id=self.id
                )
            return ToolResult(
                text=final_text,
                tool_records=executed,
                model=req.model,
                provider_id=self.id,
                usage=total_usage,
            )
        except APIError as exc:
            raise _normalize_sdk_error(self.id, exc) from exc

    async def vision(self, req: VisionRequest) -> TextResult:
        data_url = f"data:{req.mime_type};base64," + base64.b64encode(req.image_bytes).decode("ascii")
        msgs: list[dict[str, Any]] = []
        if req.system_prompt:
            msgs.append({"role": "system", "content": req.system_prompt})
        msgs.append(
            {
                "role": "user",
                "content": [
                    {"type": "text", "text": req.prompt},
                    {"type": "image_url", "image_url": {"url": data_url}},
                ],
            }
        )
        return await self.generate_text(
            TextRequest(
                messages=msgs,
                model=req.model,
                temperature=req.temperature,
                max_tokens=req.max_tokens,
                timeout=req.timeout,
            )
        )

    async def vision_structured[ModelT: BaseModel](
        self, req: VisionRequest, schema: type[ModelT]
    ) -> StructuredResult[ModelT]:
        data_url = f"data:{req.mime_type};base64," + base64.b64encode(req.image_bytes).decode("ascii")
        msgs: list[dict[str, Any]] = []
        if req.system_prompt:
            msgs.append({"role": "system", "content": req.system_prompt})
        msgs.append(
            {
                "role": "user",
                "content": [
                    {"type": "text", "text": req.prompt},
                    {"type": "image_url", "image_url": {"url": data_url}},
                ],
            }
        )
        return await self.generate_structured(
            TextRequest(
                messages=msgs,
                model=req.model,
                temperature=req.temperature,
                max_tokens=req.max_tokens,
                timeout=req.timeout,
            ),
            schema,
        )

    async def embed(
        self,
        texts: list[str],
        *,
        model: str | None = None,
        dimensions: int = 1536,
        timeout: float = 15.0,
    ) -> EmbedResult:
        if not texts:
            return EmbedResult(vectors=[], model=model or "", provider_id=self.id)
        target_model = model or "text-embedding-3-small"
        try:
            resp = await self._sdk().embeddings.create(
                model=target_model,
                input=texts,
                dimensions=dimensions,
                timeout=timeout,
            )
        except APIError as exc:
            raise _normalize_sdk_error(self.id, exc) from exc
        vectors = [item.embedding for item in resp.data]
        for vec in vectors:
            if len(vec) != dimensions:
                raise NormalizedAIError(
                    "invalid_output",
                    f"{target_model} returned {len(vec)} dims; expected {dimensions}",
                    provider_id=self.id,
                )
        return EmbedResult(
            vectors=vectors,
            model=target_model,
            provider_id=self.id,
            usage=_extract_openai_usage(resp, self, target_model),
        )

    async def health_check(self, model: str | None = None) -> HealthStatus:
        if not self.api_key and not self.capabilities.is_local:
            return HealthStatus(
                ok=False,
                provider_id=self.id,
                status="unconfigured",
                message="API key is not configured",
            )
        t0 = time.perf_counter()
        try:
            page = await self._sdk().models.list(timeout=8.0)
            count = len(getattr(page, "data", []) or [])
            elapsed = round((time.perf_counter() - t0) * 1000, 1)
            return HealthStatus(
                ok=True,
                provider_id=self.id,
                status="healthy",
                message=f"Connected ({count} models reachable)",
                latency_ms=elapsed,
                models_count=count,
            )
        except Exception as exc:
            elapsed = round((time.perf_counter() - t0) * 1000, 1)
            norm = _normalize_sdk_error(self.id, exc)
            return HealthStatus(
                ok=False,
                provider_id=self.id,
                status="error",
                message=str(norm),
                latency_ms=elapsed,
            )
