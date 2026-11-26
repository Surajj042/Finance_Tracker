"""Profile schema — camelCase wire shape for GET /profile.

Without a response_model here, FastAPI fell back to vars() on the raw ORM
object and emitted snake_case keys (full_name, avatar_url, …) while the
frontend reads camelCase (dbProfile?.fullName) — every settings page then
rendered blank defaults regardless of what was saved."""

from datetime import datetime
from typing import Any
from uuid import UUID

from pydantic import Field, field_validator

from app.schemas.base import ApiModel


class PrivacyPreferencesPatch(ApiModel):
    privacy_mask: bool | None = None
    start_in_privacy_mode: bool | None = None
    inactivity_minutes: int | None = Field(default=None, ge=0, le=120)
    peek_on_hold: bool | None = None
    blur_charts: bool | None = None
    telemetry: bool | None = None
    auto_lock_minutes: int | None = Field(default=None, ge=0, le=240)


class ProfilePreferencesPatchIn(ApiModel):
    preferences: dict[str, Any] = Field(default_factory=dict)

    @field_validator("preferences")
    @classmethod
    def validate_nested_privacy(cls, value: dict[str, Any]) -> dict[str, Any]:
        if "privacy" in value and value["privacy"] is not None:
            if not isinstance(value["privacy"], dict):
                raise ValueError("privacy preferences must be an object")
            validated = PrivacyPreferencesPatch.model_validate(value["privacy"])
            return {
                **value,
                "privacy": validated.model_dump(by_alias=True, exclude_none=True),
            }
        return value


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
