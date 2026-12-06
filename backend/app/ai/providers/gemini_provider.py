"""Google Gemini Developer API (`v1beta`) native adapter.

Verified against `google-genai` specs via Context7:
- Authenticates via `x-goog-api-key` HTTP header (never URL query string!).
- Supports `GET /models`, `POST /models/{m}:generateContent` (`responseMimeType:
  "application/json"` + `responseJsonSchema`), `functionDeclarations` tool use,
  `inlineData` multimodal vision, `:streamGenerateContent?alt=sse`, and
  `POST /models/{m}:batchEmbedContents` with `outputDimensionality`.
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
from app.core.cache import app_cache


def _clean_gemini_schema(node: Any) -> Any:
    """Normalize JSON Schema 2020-12 into Gemini's OpenAPI 3.0 Protobuf Schema subset."""
    if isinstance(node, list):
        return [_clean_gemini_schema(x) for x in node]
    if not isinstance(node, dict):
        return node
    out: dict[str, Any] = {}
    for k, v in node.items():
        if k in ("additionalProperties", "title", "default", "$schema", "minimum", "maximum"):
            continue
        if k == "type" and isinstance(v, list):
            non_null = [t for t in v if t != "null"]
            out["type"] = non_null[0] if non_null else "string"
            if "null" in v:
                out["nullable"] = True
            continue
        out[k] = _clean_gemini_schema(v)
    return out


def _to_gemini_contents(
    messages: list[dict[str, Any]],
) -> tuple[dict[str, Any] | None, list[dict[str, Any]]]:
    sys_parts: list[str] = []
    contents: list[dict[str, Any]] = []
    for m in messages:
        role = m.get("role", "user")
        content = m.get("content", "")
        if role == "system":
            if isinstance(content, str) and content.strip():
                sys_parts.append(content.strip())
        elif role == "assistant":
            contents.append({"role": "model", "parts": [{"text": str(content)}]})
        else:
            if isinstance(content, list):
                contents.append({"role": "user", "parts": content})
            else:
                contents.append({"role": "user", "parts": [{"text": str(content)}]})
    if not contents:
        contents = [{"role": "user", "parts": [{"text": "Hello"}]}]
    sys_inst = {"parts": [{"text": "\n\n".join(sys_parts)}]} if sys_parts else None
    return sys_inst, contents


class GeminiProvider(AIProvider):
    id = "gemini"
    display_name = "Google (Gemini)"
    capabilities = ProviderCapabilities(
        structured=True,
        tools=True,
        vision=True,
        embeddings=True,
        streaming=True,
        is_local=False,
        max_context=1_048_576,
    )

    def _headers(self) -> dict[str, str]:
        if not self.api_key:
            raise NormalizedAIError(
                "auth", "gemini: API key is not configured", provider_id=self.id
            )
        return {
            "x-goog-api-key": self.api_key,
            "content-type": "application/json",
        }

    def _base(self) -> str:
        url = self.base_url or "https://generativelanguage.googleapis.com/v1beta"
        # Normalize if user supplied Gemini's /v1beta/openai suffix
        if url.endswith("/openai"):
            url = url[: -len("/openai")]
        return url

    def _model_path(self, model: str) -> str:
        return model if model.startswith("models/") else f"models/{model}"

    def _usage(self, data: dict[str, Any], model: str) -> NormalizedUsage:
        meta = data.get("usageMetadata") or {}
        in_tok = int(meta.get("promptTokenCount", 0) or 0)
        out_tok = int(meta.get("candidatesTokenCount", 0) or 0) + int(
            meta.get("thoughtsTokenCount", 0) or 0
        )
        cached = int(meta.get("cachedContentTokenCount", 0) or 0)
        usage = NormalizedUsage(input_tokens=in_tok, output_tokens=out_tok, cached_tokens=cached)
        usage.estimated_cost_usd = self.estimate_cost(usage, model)
        return usage

    async def _post(self, path: str, payload: dict[str, Any], timeout: float) -> dict[str, Any]:
        headers = self._headers()
        url = f"{self._base()}/{path.lstrip('/')}"
        try:
            if self._http_client is not None:
                res = await self._http_client.post(url, headers=headers, json=payload, timeout=timeout)
            else:
                async with httpx.AsyncClient(timeout=timeout) as c:
                    res = await c.post(url, headers=headers, json=payload)
        except httpx.TimeoutException as exc:
            raise NormalizedAIError(
                "timeout", "gemini: request timed out", provider_id=self.id, retryable=True
            ) from exc
        except httpx.HTTPError as exc:
            raise NormalizedAIError(
                "unavailable", "gemini: network error", provider_id=self.id, retryable=True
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
            url = f"{self._base()}/models"
            if self._http_client is not None:
                res = await self._http_client.get(url, headers=headers, timeout=6.0)
            else:
                async with httpx.AsyncClient(timeout=6.0) as c:
                    res = await c.get(url, headers=headers)
            if res.status_code == 200:
                out = list(base_models)
                for item in res.json().get("models", [])[:40]:
                    raw_name = item.get("name", "")
                    mid = raw_name.removeprefix("models/")
                    if not mid or mid in known or "gemini" not in mid.lower():
                        continue
                    methods = item.get("supportedGenerationMethods") or []
                    is_embed = "embedContent" in methods
                    out.append(
                        ModelInfo(
                            id=mid,
                            name=item.get("displayName") or mid,
                            provider_id=self.id,
                            capabilities=ProviderCapabilities(
                                structured=not is_embed,
                                tools=not is_embed,
                                vision=not is_embed,
                                embeddings=is_embed,
                                streaming=not is_embed,
                                is_local=False,
                                max_context=int(item.get("inputTokenLimit") or 1_048_576),
                            ),
                        )
                    )
                app_cache.set(cache_k, out, ttl_seconds=600)
                return out
        except Exception:
            pass
        return base_models

    def _extract_candidate_text(self, data: dict[str, Any]) -> str:
        cands = data.get("candidates") or []
        if not cands:
            if (data.get("promptFeedback") or {}).get("blockReason"):
                raise NormalizedAIError(
                    "content_filter", "gemini: blocked by safety settings", provider_id=self.id
                )
            raise NormalizedAIError("invalid_output", "gemini: no candidates", provider_id=self.id)
        finish = cands[0].get("finishReason", "")
        if finish in ("SAFETY", "BLOCKLIST", "PROHIBITED_CONTENT"):
            raise NormalizedAIError(
                "content_filter", f"gemini: blocked ({finish})", provider_id=self.id
            )
        parts = (cands[0].get("content") or {}).get("parts") or []
        return "".join(
            p.get("text", "") for p in parts if "text" in p and not p.get("thought")
        ).strip()

    async def generate_text(self, req: TextRequest) -> TextResult:
        sys_inst, contents = _to_gemini_contents(req.messages)
        body: dict[str, Any] = {
            "contents": contents,
            "generationConfig": {
                "temperature": req.temperature,
                "maxOutputTokens": req.max_tokens,
            },
        }
        if sys_inst:
            body["systemInstruction"] = sys_inst
        data = await self._post(
            f"{self._model_path(req.model)}:generateContent", body, timeout=req.timeout
        )
        text = self._extract_candidate_text(data)
        if not text:
            raise NormalizedAIError("invalid_output", "gemini: empty completion", provider_id=self.id)
        return TextResult(
            text=text,
            model=req.model,
            provider_id=self.id,
            usage=self._usage(data, req.model),
        )

    async def generate_structured[ModelT: BaseModel](
        self, req: TextRequest, schema: type[ModelT]
    ) -> StructuredResult[ModelT]:
        sys_inst, contents = _to_gemini_contents(req.messages)
        total_usage = NormalizedUsage()
        json_schema = schema.model_json_schema()

        async def _call(extra_parts: list[dict[str, Any]], include_schema: bool) -> str:
            gen_cfg: dict[str, Any] = {
                "temperature": req.temperature,
                "maxOutputTokens": req.max_tokens,
                "responseMimeType": "application/json",
            }
            if include_schema:
                gen_cfg["responseJsonSchema"] = json_schema
            body: dict[str, Any] = {
                "contents": [*contents, *extra_parts],
                "generationConfig": gen_cfg,
            }
            if sys_inst:
                body["systemInstruction"] = sys_inst
            data = await self._post(
                f"{self._model_path(req.model)}:generateContent", body, timeout=req.timeout
            )
            total_usage.add(self._usage(data, req.model))
            return self._extract_candidate_text(data)

        try:
            raw = await _call([], include_schema=True)
        except NormalizedAIError as exc:
            if exc.status_code not in (400, 422):
                raise
            hint = json.dumps(json_schema.get("properties", {}))
            raw = await _call(
                [{"role": "user", "parts": [{"text": f"Return JSON with fields: {hint}"}]}],
                include_schema=False,
            )

        try:
            validated = schema.model_validate_json(raw)
        except ValidationError as exc:
            raw2 = await _call(
                [
                    {"role": "model", "parts": [{"text": raw}]},
                    {
                        "role": "user",
                        "parts": [
                            {
                                "text": (
                                    f"Validation failed: {exc.errors()[:4]}. "
                                    "Return corrected JSON only."
                                )
                            }
                        ],
                    },
                ],
                include_schema=False,
            )
            try:
                validated = schema.model_validate_json(raw2)
            except ValidationError as exc2:
                raise NormalizedAIError(
                    "invalid_output",
                    f"gemini: {schema.__name__} failed schema validation after repair",
                    provider_id=self.id,
                ) from exc2
        return StructuredResult(
            data=validated, model=req.model, provider_id=self.id, usage=total_usage
        )

    async def stream(self, req: TextRequest) -> AsyncIterator[StreamChunk]:
        sys_inst, contents = _to_gemini_contents(req.messages)
        body: dict[str, Any] = {
            "contents": contents,
            "generationConfig": {
                "temperature": req.temperature,
                "maxOutputTokens": req.max_tokens,
            },
        }
        if sys_inst:
            body["systemInstruction"] = sys_inst
        headers = self._headers()
        url = f"{self._base()}/{self._model_path(req.model)}:streamGenerateContent?alt=sse"
        usage = NormalizedUsage()

        try:
            if self._http_client is not None:
                async with self._http_client.stream(
                    "POST", url, headers=headers, json=body, timeout=req.timeout
                ) as res:
                    if res.status_code >= 400:
                        err = (await res.aread()).decode("utf-8", errors="replace")
                        raise classify_http_error(self.id, res.status_code, err)
                    async for line in res.aiter_lines():
                        if not line.startswith("data: "):
                            continue
                        chunk = json.loads(line[6:])
                        if chunk.get("usageMetadata"):
                            usage = self._usage(chunk, req.model)
                        cands = chunk.get("candidates") or []
                        if cands:
                            for p in (cands[0].get("content") or {}).get("parts") or []:
                                if p.get("text") and not p.get("thought"):
                                    yield StreamChunk(delta=p["text"])
            else:
                async with httpx.AsyncClient(timeout=req.timeout) as c, c.stream(
                    "POST", url, headers=headers, json=body
                ) as res:
                    if res.status_code >= 400:
                        err = (await res.aread()).decode("utf-8", errors="replace")
                        raise classify_http_error(self.id, res.status_code, err)
                    async for line in res.aiter_lines():
                        if not line.startswith("data: "):
                            continue
                        chunk = json.loads(line[6:])
                        if chunk.get("usageMetadata"):
                            usage = self._usage(chunk, req.model)
                        cands = chunk.get("candidates") or []
                        if cands:
                            for p in (cands[0].get("content") or {}).get("parts") or []:
                                if p.get("text") and not p.get("thought"):
                                    yield StreamChunk(delta=p["text"])
            yield StreamChunk(delta="", done=True, usage=usage)
        except httpx.TimeoutException as exc:
            raise NormalizedAIError(
                "timeout", "gemini: stream timed out", provider_id=self.id, retryable=True
            ) from exc
        except httpx.HTTPError as exc:
            raise NormalizedAIError(
                "unavailable", "gemini: stream network error", provider_id=self.id, retryable=True
            ) from exc

    async def call_with_tools(
        self, req: TextRequest, tools: list[dict[str, Any]], executor: ToolExecutor
    ) -> ToolResult:
        sys_inst, contents = _to_gemini_contents(req.messages)
        fn_decls = [
            {
                "name": t["function"]["name"],
                "description": t["function"].get("description", ""),
                "parameters": _clean_gemini_schema(
                    t["function"].get("parameters", {"type": "object", "properties": {}})
                ),
            }
            for t in tools
            if t.get("type") == "function" and "function" in t
        ]
        convo = list(contents)
        executed: list[dict[str, Any]] = []
        total_usage = NormalizedUsage()

        for _ in range(3):
            body: dict[str, Any] = {
                "contents": convo,
                "tools": [{"functionDeclarations": fn_decls}],
                "generationConfig": {
                    "temperature": req.temperature,
                    "maxOutputTokens": req.max_tokens,
                },
            }
            if sys_inst:
                body["systemInstruction"] = sys_inst
            data = await self._post(
                f"{self._model_path(req.model)}:generateContent", body, timeout=req.timeout
            )
            total_usage.add(self._usage(data, req.model))
            cands = data.get("candidates") or []
            if not cands:
                raise NormalizedAIError("invalid_output", "gemini: no candidates", provider_id=self.id)
            parts = (cands[0].get("content") or {}).get("parts") or []
            fn_calls = [p["functionCall"] for p in parts if "functionCall" in p]
            if not fn_calls:
                text = self._extract_candidate_text(data)
                if not text:
                    raise NormalizedAIError("invalid_output", "gemini: empty answer", provider_id=self.id)
                return ToolResult(
                    text=text,
                    tool_records=executed,
                    model=req.model,
                    provider_id=self.id,
                    usage=total_usage,
                )

            convo.append({"role": "model", "parts": parts})

            async def _exec(fc: dict[str, Any]) -> tuple[str, dict[str, Any], dict[str, Any]]:
                args = fc.get("args") if isinstance(fc.get("args"), dict) else {}
                out = await executor(fc["name"], args)
                return fc["name"], args, out

            results = await asyncio.gather(*(_exec(fc) for fc in fn_calls))
            resp_parts = []
            for name, args, out in results:
                executed.append({"tool": name, "args": args, "output": out})
                llm_view = {k: v for k, v in out.items() if not k.startswith("_")}
                resp_parts.append(
                    {"functionResponse": {"name": name, "response": llm_view}}
                )
            convo.append({"role": "user", "parts": resp_parts})

        final_data = await self._post(
            f"{self._model_path(req.model)}:generateContent",
            {
                "contents": convo,
                **({"systemInstruction": sys_inst} if sys_inst else {}),
                "generationConfig": {"temperature": req.temperature, "maxOutputTokens": req.max_tokens},
            },
            timeout=req.timeout,
        )
        total_usage.add(self._usage(final_data, req.model))
        final_text = self._extract_candidate_text(final_data)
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
                    {"text": req.prompt},
                    {"inlineData": {"mimeType": req.mime_type, "data": b64}},
                ],
            }
        )
        return msgs

    async def vision(self, req: VisionRequest) -> TextResult:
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
        if not texts:
            return EmbedResult(vectors=[], model=model or "", provider_id=self.id)
        target_model = model or "gemini-embedding-001"
        mpath = self._model_path(target_model)
        requests_payload = [
            {
                "model": mpath,
                "content": {"parts": [{"text": t}]},
                "outputDimensionality": dimensions,
            }
            for t in texts
        ]
        data = await self._post(
            f"{mpath}:batchEmbedContents",
            {"requests": requests_payload},
            timeout=timeout,
        )
        vectors = [item.get("values") or [] for item in data.get("embeddings", [])]
        for vec in vectors:
            if len(vec) != dimensions:
                raise NormalizedAIError(
                    "invalid_output",
                    f"{target_model} returned {len(vec)} dims; expected {dimensions}",
                    provider_id=self.id,
                )
        est_tokens = sum(max(1, len(t) // 4) for t in texts)
        usage = NormalizedUsage(input_tokens=est_tokens)
        usage.estimated_cost_usd = self.estimate_cost(usage, target_model)
        return EmbedResult(vectors=vectors, model=target_model, provider_id=self.id, usage=usage)

    async def health_check(self, model: str | None = None) -> HealthStatus:
        if not self.api_key:
            return HealthStatus(
                ok=False,
                provider_id=self.id,
                status="unconfigured",
                message="Gemini API key is not configured",
            )
        t0 = time.perf_counter()
        try:
            headers = self._headers()
            url = f"{self._base()}/models"
            if self._http_client is not None:
                res = await self._http_client.get(url, headers=headers, timeout=8.0)
            else:
                async with httpx.AsyncClient(timeout=8.0) as c:
                    res = await c.get(url, headers=headers)
            elapsed = round((time.perf_counter() - t0) * 1000, 1)
            if res.status_code >= 400:
                err = classify_http_error(self.id, res.status_code, res.text)
                return HealthStatus(
                    ok=False, provider_id=self.id, status="error", message=str(err), latency_ms=elapsed
                )
            count = len(res.json().get("models", []))
            return HealthStatus(
                ok=True,
                provider_id=self.id,
                status="healthy",
                message=f"Connected ({count} Gemini models reachable)",
                latency_ms=elapsed,
                models_count=count,
            )
        except Exception as exc:
            elapsed = round((time.perf_counter() - t0) * 1000, 1)
            return HealthStatus(
                ok=False, provider_id=self.id, status="error", message=str(exc), latency_ms=elapsed
            )
