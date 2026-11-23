"""Profile schema — camelCase wire shape for GET /profile.

Without a response_model here, FastAPI fell back to vars() on the raw ORM
object and emitted snake_case keys (full_name, avatar_url, …) while the
frontend reads camelCase (dbProfile?.fullName) — every settings page then
rendered blank defaults regardless of what was saved."""

from datetime import datetime
from typing import Any
from uuid import UUID

from app.schemas.base import ApiModel


class ProfileOut(ApiModel):
    id: UUID
    email: str
    currency: str
    theme_preference: str
    full_name: str | None = None
    avatar_url: str | None = None
    phone: str | None = None
    country: str | None = None
    timezone: str | None = None
    bio: str | None = None
    preferences: dict[str, Any] = {}
    created_at: datetime
    updated_at: datetime
