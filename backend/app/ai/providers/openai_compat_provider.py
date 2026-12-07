"""OpenAI-compatible gateway adapter (Groq, OpenRouter, Together, DeepSeek, custom)."""

from app.ai.privacy import is_local_base_url
from app.ai.providers.base import ProviderCapabilities
from app.ai.providers.openai_provider import OpenAIProvider


class OpenAICompatibleProvider(OpenAIProvider):
    id = "openai_compat"
    display_name = "OpenAI-Compatible Gateway"

    def __init__(
        self,
        *,
        api_key: str | None = None,
        base_url: str | None = None,
        http_client=None,
    ) -> None:
        resolved_url = (base_url or "https://openrouter.ai/api/v1").strip().rstrip("/")
        super().__init__(api_key=api_key, base_url=resolved_url, http_client=http_client)
        self.capabilities = ProviderCapabilities(
            structured=True,
            tools=True,
            vision=True,
            embeddings=False,
            streaming=True,
            is_local=is_local_base_url(resolved_url),
            max_context=128_000,
        )
