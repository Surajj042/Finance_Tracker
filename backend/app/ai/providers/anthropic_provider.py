"""Anthropic (Claude) Messages API v1 adapter.

Verified against current `anthropic-sdk-python` specs via Context7:
- Uses `x-api-key` + `anthropic-version: 2023-06-01` headers over `httpx.AsyncClient`.
- Uses top-level `cache_control: {"type": "ephemeral"}` for automatic prompt caching.
- Omits deprecated `temperature` parameter so current Claude 4.5+ models never error.
- Enforces Pydantic structured outputs via single-tool `tool_choice` (`{"type": "tool"}`)
  with 1 automatic validation-repair round.
"""

import asyncio
import base64
import json
import time
from collections.abc import AsyncIterator
from typing import Any

import httpx
from pydantic import BaseModel, ValidationError

from app.ai.providers.base import (
    AIProvider,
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

ANTHROPIC_VERSION = "2023-06-01"


def _split_system_and_messages(
    messages: list[dict[str, Any]],
) -> tuple[str | None, list[dict[str, Any]]]:
    sys_parts: list[str] = []
    chat_msgs: list[dict[str, Any]] = []
    for m in messages:
        role = m.get("role", "user")
        content = m.get("content", "")
        if role == "system":
            if isinstance(content, str) and content.strip():
                sys_parts.append(content.strip())
        elif role in ("user", "assistant"):
            chat_msgs.append({"role": role, "content": content})
    if not chat_msgs:
        chat_msgs = [{"role": "user", "content": "Hello"}]
    return ("\n\n".join(sys_parts) if sys_parts else None), chat_msgs


class AnthropicProvider(AIProvider):
    id = "anthropic"
    display_name = "Anthropic (Claude)"
    capabilities = ProviderCapabilities(
        structured=True,
        tools=True,
        vision=True,
        embeddings=False,
        streaming=True,
        is_local=False,
        max_context=200_000,
    )

    def _headers(self) -> dict[str, str]:
        if not self.api_key:
            raise NormalizedAIError(
                "auth", "anthropic: API key is not configured", provider_id=self.id
            )
        return {
            "x-api-key": self.api_key,
            "anthropic-version": ANTHROPIC_VERSION,
            "content-type": "application/json",
        }

    def _endpoint(self, path: str) -> str:
        base = self.base_url or "https://api.anthropic.com/v1"
        return f"{base}{path}"

    def _usage(self, data: dict[str, Any], model: str) -> NormalizedUsage:
        u = data.get("usage") or {}
        cached = int(u.get("cache_read_input_tokens", 0) or 0)
        cache_write = int(u.get("cache_creation_input_tokens", 0) or 0)
        in_tok = int(u.get("input_tokens", 0) or 0) + cached + cache_write
        out_tok = int(u.get("output_tokens", 0) or 0)
        usage = NormalizedUsage(input_tokens=in_tok, output_tokens=out_tok, cached_tokens=cached)
        usage.estimated_cost_usd = self.estimate_cost(usage, model)
        return usage

    async def _post(self, path: str, payload: dict[str, Any], timeout: float) -> dict[str, Any]:
        headers = self._headers()
        try:
            if self._http_client is not None:
                res = await self._http_client.post(
                    self._endpoint(path), headers=headers, json=payload, timeout=timeout
                )
            else:
                async with httpx.AsyncClient(timeout=timeout) as c:
                    res = await c.post(self._endpoint(path), headers=headers, json=payload)
        except httpx.TimeoutException as exc:
            raise NormalizedAIError(
                "timeout", "anthropic: request timed out", provider_id=self.id, retryable=True
            ) from exc
        except httpx.HTTPError as exc:
            raise NormalizedAIError(
                "unavailable", "anthropic: network error", provider_id=self.id, retryable=True
            ) from exc

        if res.status_code >= 400:
            raise classify_http_error(self.id, res.status_code, res.text)
        return res.json()

    async def list_models(self) -> list[ModelInfo]:
        base_models = catalog_models_for_provider(self.id)
        if not self.api_key:
            return base_models

        cache_k = f"models:{self.id}"
        cached = app_cache.get(cache_k)
        if isinstance(cached, list):
            return cached

        known = {m.id: m for m in base_models}
        try:
            headers = self._headers()
            if self._http_client is not None:
                res = await self._http_client.get(
                    self._endpoint("/models"), headers=headers, timeout=6.0
                )
            else:
                async with httpx.AsyncClient(timeout=6.0) as c:
                    res = await c.get(self._endpoint("/models"), headers=headers)
            if res.status_code == 200:
                out = list(base_models)
                for item in res.json().get("data", [])[:30]:
                    mid = item.get("id")
                    if not mid or mid in known:
                        continue
                    out.append(
                        ModelInfo(
                            id=mid,
                            name=item.get("display_name") or mid,
                            provider_id=self.id,
                            capabilities=self.capabilities,
                            input_cost_per_1m=3.0,
                            output_cost_per_1m=15.0,
                            cached_input_cost_per_1m=0.30,
                        )
                    )
                app_cache.set(cache_k, out, ttl_seconds=600)
                return out
        except Exception:
            pass
        return base_models

    async def generate_text(self, req: TextRequest) -> TextResult:
        system_str, msgs = _split_system_and_messages(req.messages)
        body: dict[str, Any] = {
            "model": req.model,
            "max_tokens": req.max_tokens,
            "messages": msgs,
            "cache_control": {"type": "ephemeral"},
        }
        if system_str:
            body["system"] = system_str
        data = await self._post("/messages", body, timeout=req.timeout)
        blocks = data.get("content") or []
        text = "".join(b.get("text", "") for b in blocks if b.get("type") == "text").strip()
        if not text:
            raise NormalizedAIError(
                "invalid_output", "anthropic: empty text response", provider_id=self.id
            )
        return TextResult(
            text=text,
            model=req.model,
            provider_id=self.id,
            usage=self._usage(data, req.model),
        )

    async def generate_structured[ModelT: BaseModel](
        self, req: TextRequest, schema: type[ModelT]
    ) -> StructuredResult[ModelT]:
        system_str, msgs = _split_system_and_messages(req.messages)
        tool_name = schema.__name__
        tool_def = {
            "name": tool_name,
            "description": f"Return structured output conforming to {tool_name}.",
            "input_schema": schema.model_json_schema(),
        }
        total_usage = NormalizedUsage()

        async def _call(extra: list[dict[str, Any]]) -> dict[str, Any]:
            body: dict[str, Any] = {
                "model": req.model,
                "max_tokens": req.max_tokens,
                "messages": [*msgs, *extra],
                "tools": [tool_def],
                "tool_choice": {"type": "tool", "name": tool_name},
                "cache_control": {"type": "ephemeral"},
            }
            if system_str:
                body["system"] = system_str
            data = await self._post("/messages", body, timeout=req.timeout)
            total_usage.add(self._usage(data, req.model))
            for block in data.get("content") or []:
                if block.get("type") == "tool_use" and isinstance(block.get("input"), dict):
                    return block["input"]
            raise NormalizedAIError(
                "invalid_output", "anthropic: missing structured tool_use output", provider_id=self.id
            )

        raw_dict = await _call([])
        try:
            validated = schema.model_validate(raw_dict)
        except ValidationError as exc:
            raw_dict2 = await _call(
                [
                    {"role": "assistant", "content": json.dumps(raw_dict)},
                    {
                        "role": "user",
                        "content": (
                            f"Validation failed: {exc.errors()[:4]}. "
                            f"Invoke tool {tool_name} again with valid fields."
                        ),
                    },
                ]
            )
            try:
                validated = schema.model_validate(raw_dict2)
            except ValidationError as exc2:
                raise NormalizedAIError(
                    "invalid_output",
                    f"anthropic: {tool_name} failed validation after repair",
                    provider_id=self.id,
                ) from exc2
        return StructuredResult(
            data=validated, model=req.model, provider_id=self.id, usage=total_usage
        )

    async def stream(self, req: TextRequest) -> AsyncIterator[StreamChunk]:
        system_str, msgs = _split_system_and_messages(req.messages)
        body: dict[str, Any] = {
            "model": req.model,
            "max_tokens": req.max_tokens,
            "messages": msgs,
            "stream": True,
        }
        if system_str:
            body["system"] = system_str

        headers = self._headers()
        usage = NormalizedUsage()
        try:
            client_ctx = (
                self._http_client
                if self._http_client is not None
                else httpx.AsyncClient(timeout=req.timeout)
            )
            if self._http_client is not None:
                async with client_ctx.stream(
                    "POST", self._endpoint("/messages"), headers=headers, json=body, timeout=req.timeout
                ) as res:
                    if res.status_code >= 400:
                        err_body = (await res.aread()).decode("utf-8", errors="replace")
                        raise classify_http_error(self.id, res.status_code, err_body)
                    async for line in res.aiter_lines():
                        if not line.startswith("data: "):
                            continue
                        payload = line[6:].strip()
                        if not payload or payload == "[DONE]":
                            continue
                        ev = json.loads(payload)
                        if ev.get("type") == "content_block_delta":
                            delta = (ev.get("delta") or {}).get("text", "")
                            if delta:
                                yield StreamChunk(delta=delta)
                        elif ev.get("type") == "message_delta" and ev.get("usage"):
                            usage.output_tokens = int(ev["usage"].get("output_tokens", 0) or 0)
            else:
                async with client_ctx as c, c.stream(
                    "POST", self._endpoint("/messages"), headers=headers, json=body
                ) as res:
                    if res.status_code >= 400:
                        err_body = (await res.aread()).decode("utf-8", errors="replace")
                        raise classify_http_error(self.id, res.status_code, err_body)
                    async for line in res.aiter_lines():
                        if not line.startswith("data: "):
                            continue
                        payload = line[6:].strip()
                        if not payload or payload == "[DONE]":
                            continue
                        ev = json.loads(payload)
                        if ev.get("type") == "content_block_delta":
                            delta = (ev.get("delta") or {}).get("text", "")
                            if delta:
                                yield StreamChunk(delta=delta)
                        elif ev.get("type") == "message_delta" and ev.get("usage"):
                            usage.output_tokens = int(ev["usage"].get("output_tokens", 0) or 0)
            usage.estimated_cost_usd = self.estimate_cost(usage, req.model)
            yield StreamChunk(delta="", done=True, usage=usage)
        except httpx.TimeoutException as exc:
            raise NormalizedAIError(
                "timeout", "anthropic: stream timed out", provider_id=self.id, retryable=True
            ) from exc
        except httpx.HTTPError as exc:
            raise NormalizedAIError(
                "unavailable", "anthropic: stream network error", provider_id=self.id, retryable=True
            ) from exc

    async def call_with_tools(
        self, req: TextRequest, tools: list[dict[str, Any]], executor: ToolExecutor
    ) -> ToolResult:
        system_str, msgs = _split_system_and_messages(req.messages)
        anth_tools = [
            {
                "name": t["function"]["name"],
                "description": t["function"].get("description", ""),
                "input_schema": t["function"].get("parameters", {"type": "object", "properties": {}}),
            }
            for t in tools
            if t.get("type") == "function" and "function" in t
        ]
        convo: list[dict[str, Any]] = list(msgs)
        executed: list[dict[str, Any]] = []
        total_usage = NormalizedUsage()

        for _ in range(3):
            body: dict[str, Any] = {
                "model": req.model,
                "max_tokens": req.max_tokens,
                "messages": convo,
                "tools": anth_tools,
                "cache_control": {"type": "ephemeral"},
            }
            if system_str:
                body["system"] = system_str
            data = await self._post("/messages", body, timeout=req.timeout)
            total_usage.add(self._usage(data, req.model))
            blocks = data.get("content") or []
            tool_uses = [b for b in blocks if b.get("type") == "tool_use"]
            if not tool_uses:
                text = "".join(b.get("text", "") for b in blocks if b.get("type") == "text").strip()
                if not text:
                    raise NormalizedAIError(
                        "invalid_output", "anthropic: empty tool response", provider_id=self.id
                    )
                return ToolResult(
                    text=text,
                    tool_records=executed,
                    model=req.model,
                    provider_id=self.id,
                    usage=total_usage,
                )

            convo.append({"role": "assistant", "content": blocks})

            async def _exec(tu: dict[str, Any]) -> tuple[str, str, dict[str, Any], dict[str, Any]]:
                args = tu.get("input") if isinstance(tu.get("input"), dict) else {}
                out = await executor(tu["name"], args)
                return tu["id"], tu["name"], args, out

            results = await asyncio.gather(*(_exec(tu) for tu in tool_uses))
            tool_results_blocks = []
            for tid, name, args, out in results:
                executed.append({"tool": name, "args": args, "output": out})
                llm_view = {k: v for k, v in out.items() if not k.startswith("_")}
                tool_results_blocks.append(
                    {
                        "type": "tool_result",
                        "tool_use_id": tid,
                        "content": json.dumps(llm_view, ensure_ascii=False, default=str),
                    }
                )
            convo.append({"role": "user", "content": tool_results_blocks})

        final_body: dict[str, Any] = {
            "model": req.model,
            "max_tokens": req.max_tokens,
            "messages": convo,
        }
        if system_str:
            final_body["system"] = system_str
        final_data = await self._post("/messages", final_body, timeout=req.timeout)
        total_usage.add(self._usage(final_data, req.model))
        final_text = "".join(
            b.get("text", "") for b in (final_data.get("content") or []) if b.get("type") == "text"
        ).strip()
        if not final_text:
            raise NormalizedAIError(
                "invalid_output", "anthropic: empty synthesis", provider_id=self.id
            )
        return ToolResult(
            text=final_text,
            tool_records=executed,
            model=req.model,
            provider_id=self.id,
            usage=total_usage,
        )

    def _vision_messages(self, req: VisionRequest) -> list[dict[str, Any]]:
        b64 = base64.b64encode(req.image_bytes).decode("ascii")
        msgs: list[dict[str, Any]] = []
        if req.system_prompt:
            msgs.append({"role": "system", "content": req.system_prompt})
        msgs.append(
            {
                "role": "user",
                "content": [
                    {
                        "type": "image",
                        "source": {
                            "type": "base64",
                            "media_type": req.mime_type,
                            "data": b64,
                        },
                    },
                    {"type": "text", "text": req.prompt},
                ],
            }
        )
        return msgs

    async def vision(self, req: VisionRequest) -> TextResult:
        return await self.generate_text(
            TextRequest(
                messages=self._vision_messages(req),
                model=req.model,
                max_tokens=req.max_tokens,
                timeout=req.timeout,
            )
        )

    async def vision_structured[ModelT: BaseModel](
        self, req: VisionRequest, schema: type[ModelT]
    ) -> StructuredResult[ModelT]:
        return await self.generate_structured(
            TextRequest(
                messages=self._vision_messages(req),
                model=req.model,
                max_tokens=req.max_tokens,
                timeout=req.timeout,
            ),
            schema,
        )

    async def health_check(self, model: str | None = None) -> HealthStatus:
        if not self.api_key:
            return HealthStatus(
                ok=False,
                provider_id=self.id,
                status="unconfigured",
                message="Anthropic API key is not configured",
            )
        t0 = time.perf_counter()
        try:
            headers = self._headers()
            if self._http_client is not None:
                res = await self._http_client.get(
                    self._endpoint("/models"), headers=headers, timeout=8.0
                )
            else:
                async with httpx.AsyncClient(timeout=8.0) as c:
                    res = await c.get(self._endpoint("/models"), headers=headers)
            elapsed = round((time.perf_counter() - t0) * 1000, 1)
            if res.status_code >= 400:
                err = classify_http_error(self.id, res.status_code, res.text)
                return HealthStatus(
                    ok=False, provider_id=self.id, status="error", message=str(err), latency_ms=elapsed
                )
            count = len(res.json().get("data", []))
            return HealthStatus(
                ok=True,
                provider_id=self.id,
                status="healthy",
                message=f"Connected ({count} Claude models reachable)",
                latency_ms=elapsed,
                models_count=count,
            )
        except Exception as exc:
            elapsed = round((time.perf_counter() - t0) * 1000, 1)
            return HealthStatus(
                ok=False, provider_id=self.id, status="error", message=str(exc), latency_ms=elapsed
            )
