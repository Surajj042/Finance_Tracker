"""Single-line-per-provider registry.

To add a new provider:
1. Create `backend/app/ai/providers/<name>_provider.py` subclassing `AIProvider`.
2. Add one `register_provider(<ProviderClass>)` line below + entry in `catalog.json`.
"""

from typing import Any

from app.ai.providers.anthropic_provider import AnthropicProvider
from app.ai.providers.base import AIProvider, NormalizedAIError
from app.ai.providers.gemini_provider import GeminiProvider
from app.ai.providers.ollama_provider import OllamaProvider
from app.ai.providers.openai_compat_provider import OpenAICompatibleProvider
from app.ai.providers.openai_provider import OpenAIProvider

_REGISTRY: dict[str, type[AIProvider]] = {}


def register_provider(cls: type[AIProvider]) -> None:
    _REGISTRY[cls.id] = cls


def list_provider_ids() -> list[str]:
    return list(_REGISTRY.keys())


def get_provider_class(provider_id: str) -> type[AIProvider]:
    cls = _REGISTRY.get(provider_id)
    if cls is None:
        raise NormalizedAIError(
            "unavailable", f"Unknown AI provider: {provider_id}", provider_id=provider_id
        )
    return cls


def build_provider(
    provider_id: str,
    *,
    api_key: str | None = None,
    base_url: str | None = None,
    http_client: Any = None,
) -> AIProvider:
    cls = get_provider_class(provider_id)
    return cls(api_key=api_key, base_url=base_url, http_client=http_client)


# --- Registered Adapters ---
register_provider(OpenAIProvider)
register_provider(AnthropicProvider)
register_provider(GeminiProvider)
register_provider(OpenAICompatibleProvider)
register_provider(OllamaProvider)
