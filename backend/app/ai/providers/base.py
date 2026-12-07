"""Provider-agnostic AI interface, normalized error taxonomy, and catalog loader.

Feature code (`app/ai/*.py`) NEVER imports a vendor SDK (`openai`, `anthropic`,
etc.) directly. Adding a new provider requires only one adapter module implementing
`AIProvider` and one registration call in `providers/registry.py`.
"""

import json
from abc import ABC, abstractmethod
from collections.abc import AsyncIterator, Awaitable, Callable
from dataclasses import dataclass, field
from functools import lru_cache
from pathlib import Path
from typing import Any, Literal

from pydantic import BaseModel

AIErrorKind = Literal[
    "auth",
    "rate_limit",
    "timeout",
    "context_overflow",
    "content_filter",
    "unavailable",
    "invalid_output",
]

TaskId = Literal[
    "categorization",
    "quick_parse",
    "ocr",
    "insights",
    "chat",
    "embeddings",
]

ToolExecutor = Callable[[str, dict[str, Any]], Awaitable[dict[str, Any]]]


class NormalizedAIError(RuntimeError):
    """Unified provider error normalized across OpenAI, Anthropic, Gemini, Compat, and Ollama."""

    def __init__(
        self,
        kind: AIErrorKind,
        message: str,
        *,
        provider_id: str = "unknown",
        retryable: bool = False,
        status_code: int | None = None,
    ) -> None:
        super().__init__(message)
        self.kind: AIErrorKind = kind
        self.provider_id = provider_id
        self.retryable = retryable
        self.status_code = status_code


@dataclass(frozen=True)
class ProviderCapabilities:
    structured: bool = True
    tools: bool = True
    vision: bool = False
    embeddings: bool = False
    streaming: bool = True
    is_local: bool = False
    max_context: int = 128_000


@dataclass(frozen=True)
class ModelInfo:
    id: str
    name: str
    provider_id: str
    capabilities: ProviderCapabilities
    input_cost_per_1m: float = 0.0
    output_cost_per_1m: float = 0.0
    cached_input_cost_per_1m: float = 0.0
    embedding_dimensions: int | None = None


@dataclass
class NormalizedUsage:
    input_tokens: int = 0
    output_tokens: int = 0
    cached_tokens: int = 0
    estimated_cost_usd: float = 0.0

    def add(self, other: "NormalizedUsage") -> None:
        self.input_tokens += other.input_tokens
        self.output_tokens += other.output_tokens
        self.cached_tokens += other.cached_tokens
        self.estimated_cost_usd += other.estimated_cost_usd


@dataclass
class TextRequest:
    messages: list[dict[str, Any]]
    model: str
    temperature: float = 0.3
    max_tokens: int = 700
    timeout: float = 25.0


@dataclass
class VisionRequest:
    prompt: str
    image_bytes: bytes
    mime_type: str
    model: str
    system_prompt: str | None = None
    temperature: float = 0.1
    max_tokens: int = 2000
    timeout: float = 35.0


@dataclass
class TextResult:
    text: str
    model: str
    provider_id: str
    usage: NormalizedUsage = field(default_factory=NormalizedUsage)


@dataclass
class StructuredResult[ModelT: BaseModel]:
    data: ModelT
    model: str
    provider_id: str
    usage: NormalizedUsage = field(default_factory=NormalizedUsage)


@dataclass
class StreamChunk:
    delta: str
    done: bool = False
    usage: NormalizedUsage | None = None


@dataclass
class ToolResult:
    text: str
    tool_records: list[dict[str, Any]]
    model: str
    provider_id: str
    usage: NormalizedUsage = field(default_factory=NormalizedUsage)


@dataclass
class EmbedResult:
    vectors: list[list[float]]
    model: str
    provider_id: str
    usage: NormalizedUsage = field(default_factory=NormalizedUsage)


@dataclass
class HealthStatus:
    ok: bool
    provider_id: str
    status: Literal["healthy", "error", "unconfigured"]
    message: str
    latency_ms: float = 0.0
    models_count: int = 0


@lru_cache(maxsize=1)
def load_catalog() -> dict[str, Any]:
    path = Path(__file__).with_name("catalog.json")
    return json.loads(path.read_text(encoding="utf-8"))


def catalog_models_for_provider(provider_id: str) -> list[ModelInfo]:
    cat = load_catalog()
    p_meta = cat.get("providers", {}).get(provider_id, {})
    is_local = bool(p_meta.get("isLocal", False))
    out: list[ModelInfo] = []
    for m in p_meta.get("models", []):
        caps_raw = m.get("capabilities", {})
        caps = ProviderCapabilities(
            structured=bool(caps_raw.get("structured", True)),
            tools=bool(caps_raw.get("tools", False)),
            vision=bool(caps_raw.get("vision", False)),
            embeddings=bool(caps_raw.get("embeddings", False)),
            streaming=bool(caps_raw.get("streaming", True)),
            is_local=is_local,
            max_context=int(m.get("maxContext", 128_000)),
        )
        out.append(
            ModelInfo(
                id=m["id"],
                name=m.get("name", m["id"]),
                provider_id=provider_id,
                capabilities=caps,
                input_cost_per_1m=float(m.get("inputCostPer1M", 0.0)),
                output_cost_per_1m=float(m.get("outputCostPer1M", 0.0)),
                cached_input_cost_per_1m=float(m.get("cachedInputCostPer1M", 0.0)),
                embedding_dimensions=m.get("embeddingDimensions"),
            )
        )
    return out


def classify_http_error(
    provider_id: str, status_code: int | None, body_text: str = ""
) -> NormalizedAIError:
    low = (body_text or "").lower()
    if (
        status_code in (401, 403)
        or "invalid api key" in low
        or "authentication" in low
        or "api_key_invalid" in low
    ):
        return NormalizedAIError(
            "auth",
            f"{provider_id}: invalid or unauthorized API key",
            provider_id=provider_id,
            retryable=False,
            status_code=status_code,
        )
    if status_code == 429 or "rate limit" in low or "quota" in low or "resource_exhausted" in low:
        return NormalizedAIError(
            "rate_limit",
            f"{provider_id}: rate limit or quota reached",
            provider_id=provider_id,
            retryable=True,
            status_code=status_code,
        )
    if status_code in (408, 504) or "timed out" in low or "timeout" in low:
        return NormalizedAIError(
            "timeout",
            f"{provider_id}: request timed out",
            provider_id=provider_id,
            retryable=True,
            status_code=status_code,
        )
    if (
        "context_length" in low
        or "maximum context" in low
        or "too many tokens" in low
        or "prompt is too long" in low
    ):
        return NormalizedAIError(
            "context_overflow",
            f"{provider_id}: prompt exceeded model context window",
            provider_id=provider_id,
            retryable=False,
            status_code=status_code,
        )
    if "safety" in low or "content_filter" in low or "blocked" in low or "moderation" in low:
        return NormalizedAIError(
            "content_filter",
            f"{provider_id}: blocked by provider safety filter",
            provider_id=provider_id,
            retryable=False,
            status_code=status_code,
        )
    retryable = status_code is None or status_code >= 500 or status_code == 529
    return NormalizedAIError(
        "unavailable",
        f"{provider_id}: upstream service error ({status_code or 'network'})",
        provider_id=provider_id,
        retryable=retryable,
        status_code=status_code,
    )


class AIProvider(ABC):
    """Single provider-agnostic contract implemented by every AI adapter."""

    id: str
    display_name: str
    capabilities: ProviderCapabilities

    def __init__(
        self,
        *,
        api_key: str | None = None,
        base_url: str | None = None,
        http_client: Any = None,
    ) -> None:
        self.api_key = (api_key or "").strip() or None
        self.base_url = (base_url or "").strip().rstrip("/") or None
        self._http_client = http_client

    @abstractmethod
    async def list_models(self) -> list[ModelInfo]: ...

    @abstractmethod
    async def generate_text(self, req: TextRequest) -> TextResult: ...

    @abstractmethod
    async def generate_structured[ModelT: BaseModel](
        self, req: TextRequest, schema: type[ModelT]
    ) -> StructuredResult[ModelT]: ...

    @abstractmethod
    def stream(self, req: TextRequest) -> AsyncIterator[StreamChunk]: ...

    @abstractmethod
    async def call_with_tools(
        self, req: TextRequest, tools: list[dict[str, Any]], executor: ToolExecutor
    ) -> ToolResult: ...

    async def embed(
        self,
        texts: list[str],
        *,
        model: str | None = None,
        dimensions: int = 1536,
        timeout: float = 15.0,
    ) -> EmbedResult:
        raise NormalizedAIError(
            "unavailable",
            f"{self.id} does not support embeddings",
            provider_id=self.id,
            retryable=False,
        )

    async def vision(
        self, req: VisionRequest
    ) -> TextResult:
        raise NormalizedAIError(
            "unavailable",
            f"{self.id} does not support vision inputs",
            provider_id=self.id,
            retryable=False,
        )

    async def vision_structured[ModelT: BaseModel](
        self, req: VisionRequest, schema: type[ModelT]
    ) -> StructuredResult[ModelT]:
        raise NormalizedAIError(
            "unavailable",
            f"{self.id} does not support structured vision inputs",
            provider_id=self.id,
            retryable=False,
        )

    def estimate_cost(self, usage: NormalizedUsage, model: str | None = None) -> float:
        if self.capabilities.is_local:
            return 0.0
        models = catalog_models_for_provider(self.id)
        info = next((m for m in models if m.id == model), None)
        if info is None and model:
            # Prefix match for dated snapshots (e.g. gpt-4o-mini-2024-07-18)
            info = next((m for m in models if model.startswith(m.id)), None)
        if info is None:
            info = models[0] if models else None
        if info is None:
            return 0.0
        uncached_in = max(0, usage.input_tokens - usage.cached_tokens)
        cost = (
            (uncached_in / 1_000_000.0) * info.input_cost_per_1m
            + (usage.cached_tokens / 1_000_000.0) * info.cached_input_cost_per_1m
            + (usage.output_tokens / 1_000_000.0) * info.output_cost_per_1m
        )
        return round(cost, 8)

    @abstractmethod
    async def health_check(self, model: str | None = None) -> HealthStatus: ...
