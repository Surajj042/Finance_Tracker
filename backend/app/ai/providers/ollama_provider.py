"""Ollama & LM Studio local model adapter (`is_local=True`, $0.00 cost).

Verified against current Ollama API docs via Context7:
- Supports native Ollama endpoints (`GET /api/tags`, `POST /api/chat` with
  `stream: false|true`, `format: <json_schema>`, `tools`, `images`, `POST /api/embed`).
- Automatically delegates to OpenAI-compatible `/v1` transport when `base_url`
  points at LM Studio (`http://localhost:1234/v1`) or an `/v1` local server.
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
from app.ai.providers.openai_provider import OpenAIProvider


class OllamaProvider(AIProvider):
    id = "ollama"
    display_name = "Ollama / LM Studio (Local)"
    capabilities = ProviderCapabilities(
        structured=True,
        tools=True,
        vision=True,
        embeddings=True,
        streaming=True,
        is_local=True,
        max_context=128_000,
    )

    def __init__(
        self,
        *,
        api_key: str | None = None,
        base_url: str | None = None,
        http_client: Any = None,
    ) -> None:
        resolved = (base_url or "http://localhost:11434").strip().rstrip("/")
        super().__init__(api_key=api_key, base_url=resolved, http_client=http_client)

    def _is_v1_mode(self) -> bool:
        return bool(self.base_url and self.base_url.endswith("/v1"))

    def _v1_delegate(self) -> OpenAIProvider:
        p = OpenAIProvider(
            api_key=self.api_key or "lm-studio",
            base_url=self.base_url,
            http_client=self._http_client,
        )
        p.id = self.id
        p.capabilities = self.capabilities
        return p

    def _usage(self, data: dict[str, Any]) -> NormalizedUsage:
        return NormalizedUsage(
            input_tokens=int(data.get("prompt_eval_count", 0) or 0),
            output_tokens=int(data.get("eval_count", 0) or 0),
            cached_tokens=int(data.get("prompt_eval_cached_count", 0) or 0),
            estimated_cost_usd=0.0,
        )

    async def _post(self, path: str, payload: dict[str, Any], timeout: float) -> dict[str, Any]:
        url = f"{self.base_url}{path}"
        headers = {"content-type": "application/json"}
        if self.api_key:
            headers["authorization"] = f"Bearer {self.api_key}"
        try:
            if self._http_client is not None:
                res = await self._http_client.post(url, headers=headers, json=payload, timeout=timeout)
            else:
                async with httpx.AsyncClient(timeout=timeout) as c:
                    res = await c.post(url, headers=headers, json=payload)
        except httpx.TimeoutException as exc:
            raise NormalizedAIError(
                "timeout", "ollama: local model timed out", provider_id=self.id, retryable=True
            ) from exc
        except httpx.HTTPError as exc:
            raise NormalizedAIError(
                "unavailable",
                f"ollama: cannot reach local server at {self.base_url}",
                provider_id=self.id,
                retryable=True,
            ) from exc
        if res.status_code >= 400:
            raise classify_http_error(self.id, res.status_code, res.text)
        return res.json()

    async def list_models(self) -> list[ModelInfo]:
        if self._is_v1_mode():
            return await self._v1_delegate().list_models()
        base_models = catalog_models_for_provider(self.id)
        known = {m.id: m for m in base_models}
        try:
            url = f"{self.base_url}/api/tags"
            if self._http_client is not None:
                res = await self._http_client.get(url, timeout=3.0)
            else:
                async with httpx.AsyncClient(timeout=3.0) as c:
                    res = await c.get(url)
            if res.status_code == 200:
                live: list[ModelInfo] = []
                for item in res.json().get("models", []):
                    mid = item.get("name") or item.get("model")
                    if not mid:
                        continue
                    if mid in known:
                        live.append(known[mid])
                        continue
                    families = ((item.get("details") or {}).get("families") or [])
                    low = mid.lower()
                    is_embed = "embed" in low or "bert" in str(families).lower()
                    is_vis = "vision" in low or "llava" in low or "vl" in low or "clip" in str(families).lower()
                    live.append(
                        ModelInfo(
                            id=mid,
                            name=f"{mid} (Local)",
                            provider_id=self.id,
                            capabilities=ProviderCapabilities(
                                structured=not is_embed,
                                tools=not is_embed and not is_vis,
                                vision=is_vis,
                                embeddings=is_embed,
                                streaming=not is_embed,
                                is_local=True,
                                max_context=32_768,
                            ),
                        )
                    )
                return live or base_models
        except Exception:
            pass
        return base_models

    async def generate_text(self, req: TextRequest) -> TextResult:
        if self._is_v1_mode():
            return await self._v1_delegate().generate_text(req)
        data = await self._post(
            "/api/chat",
            {
                "model": req.model,
                "messages": req.messages,
                "stream": False,
                "options": {"temperature": req.temperature, "num_predict": req.max_tokens},
            },
            timeout=req.timeout,
        )
        text = ((data.get("message") or {}).get("content") or "").strip()
        if not text:
            raise NormalizedAIError("invalid_output", "ollama: empty completion", provider_id=self.id)
        return TextResult(
            text=text, model=req.model, provider_id=self.id, usage=self._usage(data)
        )

    async def generate_structured[ModelT: BaseModel](
        self, req: TextRequest, schema: type[ModelT]
    ) -> StructuredResult[ModelT]:
        if self._is_v1_mode():
            return await self._v1_delegate().generate_structured(req, schema)
        total_usage = NormalizedUsage()
        json_schema = schema.model_json_schema()

        async def _call(extra: list[dict[str, Any]]) -> str:
            data = await self._post(
                "/api/chat",
                {
                    "model": req.model,
                    "messages": [*req.messages, *extra],
                    "format": json_schema,
                    "stream": False,
                    "options": {"temperature": req.temperature, "num_predict": req.max_tokens},
                },
                timeout=req.timeout,
            )
            total_usage.add(self._usage(data))
            content = ((data.get("message") or {}).get("content") or "").strip()
            if not content:
                raise NormalizedAIError(
                    "invalid_output", "ollama: empty structured output", provider_id=self.id
                )
            return content

        raw = await _call([])
        try:
            validated = schema.model_validate_json(raw)
        except ValidationError as exc:
            raw2 = await _call(
                [
                    {"role": "assistant", "content": raw},
                    {
                        "role": "user",
                        "content": f"Validation failed: {exc.errors()[:4]}. Return valid JSON only.",
                    },
                ]
            )
            try:
                validated = schema.model_validate_json(raw2)
            except ValidationError as exc2:
                raise NormalizedAIError(
                    "invalid_output",
                    f"ollama: {schema.__name__} failed validation after repair",
                    provider_id=self.id,
                ) from exc2
        return StructuredResult(
            data=validated, model=req.model, provider_id=self.id, usage=total_usage
        )

    async def stream(self, req: TextRequest) -> AsyncIterator[StreamChunk]:
        if self._is_v1_mode():
            async for ch in self._v1_delegate().stream(req):
                yield ch
            return
        url = f"{self.base_url}/api/chat"
        body = {
            "model": req.model,
            "messages": req.messages,
            "stream": True,
            "options": {"temperature": req.temperature, "num_predict": req.max_tokens},
        }
        try:
            if self._http_client is not None:
                async with self._http_client.stream("POST", url, json=body, timeout=req.timeout) as res:
                    if res.status_code >= 400:
                        err = (await res.aread()).decode("utf-8", errors="replace")
                        raise classify_http_error(self.id, res.status_code, err)
                    async for line in res.aiter_lines():
                        if not line.strip():
                            continue
                        obj = json.loads(line)
                        delta = ((obj.get("message") or {}).get("content")) or ""
                        if delta:
                            yield StreamChunk(delta=delta)
                        if obj.get("done"):
                            yield StreamChunk(delta="", done=True, usage=self._usage(obj))
                            return
            else:
                async with httpx.AsyncClient(timeout=req.timeout) as c, c.stream(
                    "POST", url, json=body
                ) as res:
                    if res.status_code >= 400:
                        err = (await res.aread()).decode("utf-8", errors="replace")
                        raise classify_http_error(self.id, res.status_code, err)
                    async for line in res.aiter_lines():
                        if not line.strip():
                            continue
                        obj = json.loads(line)
                        delta = ((obj.get("message") or {}).get("content")) or ""
                        if delta:
                            yield StreamChunk(delta=delta)
                        if obj.get("done"):
                            yield StreamChunk(delta="", done=True, usage=self._usage(obj))
                            return
        except httpx.TimeoutException as exc:
            raise NormalizedAIError(
                "timeout", "ollama: stream timed out", provider_id=self.id, retryable=True
            ) from exc
        except httpx.HTTPError as exc:
            raise NormalizedAIError(
                "unavailable", "ollama: stream connection failed", provider_id=self.id, retryable=True
            ) from exc

    async def call_with_tools(
        self, req: TextRequest, tools: list[dict[str, Any]], executor: ToolExecutor
    ) -> ToolResult:
        if self._is_v1_mode():
            return await self._v1_delegate().call_with_tools(req, tools, executor)
        convo = list(req.messages)
        executed: list[dict[str, Any]] = []
        total_usage = NormalizedUsage()

        for _ in range(3):
            data = await self._post(
                "/api/chat",
                {
                    "model": req.model,
                    "messages": convo,
                    "tools": tools,
                    "stream": False,
                    "options": {"temperature": req.temperature, "num_predict": req.max_tokens},
                },
                timeout=req.timeout,
            )
            total_usage.add(self._usage(data))
            msg = data.get("message") or {}
            tcs = msg.get("tool_calls") or []
            if not tcs:
                text = (msg.get("content") or "").strip()
                if not text:
                    raise NormalizedAIError("invalid_output", "ollama: empty answer", provider_id=self.id)
                return ToolResult(
                    text=text,
                    tool_records=executed,
                    model=req.model,
                    provider_id=self.id,
                    usage=total_usage,
                )

            convo.append(msg)

            async def _exec(tc: dict[str, Any]) -> tuple[str, dict[str, Any], dict[str, Any]]:
                fn = tc.get("function") or {}
                name = fn.get("name", "")
                raw_args = fn.get("arguments") or {}
                if isinstance(raw_args, str):
                    try:
                        args = json.loads(raw_args)
                    except ValueError:
                        args = {}
                else:
                    args = raw_args if isinstance(raw_args, dict) else {}
                out = await executor(name, args)
                return name, args, out

            results = await asyncio.gather(*(_exec(tc) for tc in tcs))
            for name, args, out in results:
                executed.append({"tool": name, "args": args, "output": out})
                llm_view = {k: v for k, v in out.items() if not k.startswith("_")}
                convo.append(
                    {
                        "role": "tool",
                        "content": json.dumps(llm_view, ensure_ascii=False, default=str),
                    }
                )

        final = await self.generate_text(
            TextRequest(messages=convo, model=req.model, max_tokens=req.max_tokens, timeout=req.timeout)
        )
        total_usage.add(final.usage)
        return ToolResult(
            text=final.text,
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
        msgs.append({"role": "user", "content": req.prompt, "images": [b64]})
        return msgs

    async def vision(self, req: VisionRequest) -> TextResult:
        if self._is_v1_mode():
            return await self._v1_delegate().vision(req)
        return await self.generate_text(
            TextRequest(
                messages=self._vision_messages(req),
                model=req.model,
                temperature=req.temperature,
                max_tokens=req.max_tokens,
                timeout=req.timeout,
            )
        )

    async def vision_structured[ModelT: BaseModel](
        self, req: VisionRequest, schema: type[ModelT]
    ) -> StructuredResult[ModelT]:
        if self._is_v1_mode():
            return await self._v1_delegate().vision_structured(req, schema)
        return await self.generate_structured(
            TextRequest(
                messages=self._vision_messages(req),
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
        if self._is_v1_mode():
            return await self._v1_delegate().embed(
                texts, model=model, dimensions=dimensions, timeout=timeout
            )
        target_model = model or "nomic-embed-text"
        data = await self._post(
            "/api/embed",
            {"model": target_model, "input": texts, "dimensions": dimensions},
            timeout=timeout,
        )
        vectors = data.get("embeddings") or []
        for vec in vectors:
            if len(vec) != dimensions:
                raise NormalizedAIError(
                    "invalid_output",
                    f"{target_model} returned {len(vec)} dims; pgvector expects {dimensions}",
                    provider_id=self.id,
                )
        return EmbedResult(
            vectors=vectors, model=target_model, provider_id=self.id, usage=self._usage(data)
        )

    async def health_check(self, model: str | None = None) -> HealthStatus:
        if self._is_v1_mode():
            return await self._v1_delegate().health_check(model)
        t0 = time.perf_counter()
        try:
            url = f"{self.base_url}/api/tags"
            if self._http_client is not None:
                res = await self._http_client.get(url, timeout=4.0)
            else:
                async with httpx.AsyncClient(timeout=4.0) as c:
                    res = await c.get(url)
            elapsed = round((time.perf_counter() - t0) * 1000, 1)
            if res.status_code >= 400:
                return HealthStatus(
                    ok=False,
                    provider_id=self.id,
                    status="error",
                    message=f"Local server returned HTTP {res.status_code}",
                    latency_ms=elapsed,
                )
            models = res.json().get("models") or []
            return HealthStatus(
                ok=True,
                provider_id=self.id,
                status="healthy",
                message=f"Local server online ({len(models)} installed models)",
                latency_ms=elapsed,
                models_count=len(models),
            )
        except Exception:
            elapsed = round((time.perf_counter() - t0) * 1000, 1)
            return HealthStatus(
                ok=False,
                provider_id=self.id,
                status="error",
                message=f"Cannot connect to {self.base_url} (is Ollama / LM Studio running?)",
                latency_ms=elapsed,
            )
