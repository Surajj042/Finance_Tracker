"""FinSpace backend settings (Pydantic v2 BaseSettings)."""

from functools import lru_cache

from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

    # Database — SAME Supabase Postgres instance as the Next.js app.
    # Session pooler (port 5432) is recommended; if the transaction pooler (6543)
    # is used, pass statement_cache_size=0 / prepared_statement_cache_size=0 in
    # core/database.py connect_args.
    database_url: str = "postgresql+asyncpg://postgres:postgres@localhost:5432/postgres"

    # Supabase auth
    supabase_url: str = "https://example.supabase.co"
    supabase_jwt_secret: str | None = None  # HS256 (legacy JWT secret); None → JWKS
    supabase_audience: str = "authenticated"

    # CORS / internal
    cors_origins: str = "http://localhost:3000"
    api_internal_key: str | None = None

    # Integrations
    cron_secret: str | None = None
    plaid_env: str = "sandbox"
    plaid_client_id: str | None = None
    plaid_secret: str | None = None
    plaid_token_encryption_key: str | None = None
    gemini_api_key: str | None = None
    sharehub_api_key: str | None = None
    sharehub_base_url: str = "https://sharehubnepal.com"

    # Provider-agnostic AI layer (any OpenAI-compatible endpoint: OpenAI,
    # Gemini's OpenAI-compat base, OpenRouter, or a local gateway).
    ai_base_url: str = "https://api.openai.com/v1"
    ai_api_key: str | None = None
    ai_model: str = "gpt-4o-mini"
    ai_vision_model: str = "gpt-4o-mini"
    ai_embedding_model: str = "text-embedding-3-small"
    ai_embedding_dimensions: int = 1536
    ai_key_encryption_secret: str | None = None
    ai_allow_shared_env_keys: bool = False  # BYOK: never share host .env keys across users unless opted in
    openai_api_key: str | None = None
    anthropic_api_key: str | None = None
    openai_compat_api_key: str | None = None
    openai_compat_base_url: str | None = None
    ollama_base_url: str = "http://localhost:11434"

    @property
    def cors_origin_list(self) -> list[str]:
        return [origin.strip() for origin in self.cors_origins.split(",") if origin.strip()]


@lru_cache
def get_settings() -> Settings:
    return Settings()
