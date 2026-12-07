"""Profile schema — camelCase wire shape for GET /profile.

Without a response_model here, FastAPI fell back to vars() on the raw ORM
object and emitted snake_case keys (full_name, avatar_url, …) while the
frontend reads camelCase (dbProfile?.fullName) — every settings page then
rendered blank defaults regardless of what was saved."""

import re
from datetime import datetime
from typing import Any
from uuid import UUID

from pydantic import Field, field_validator

from app.schemas.base import ApiModel

_EMAIL_RE = re.compile(r"^[^@\s]+@[^@\s]+\.[^@\s]+$")
_SAFE_URL_RE = re.compile(r"^(https?://|/|data:image/)", re.IGNORECASE)


class PrivacyPreferencesPatch(ApiModel):
    privacy_mask: bool | None = None
    start_in_privacy_mode: bool | None = None
    inactivity_minutes: int | None = Field(default=None, ge=0, le=120)
    peek_on_hold: bool | None = None
    blur_charts: bool | None = None
    telemetry: bool | None = None
    auto_lock_minutes: int | None = Field(default=None, ge=0, le=240)


class BudgetCyclePreferencesPatch(ApiModel):
    cycle_start_day: int | None = Field(default=None, ge=1, le=31)
    shift_weekend_to_friday: bool | None = None


class ProfilePreferencesPatchIn(ApiModel):
    preferences: dict[str, Any] = Field(default_factory=dict)

    @field_validator("preferences")
    @classmethod
    def validate_nested_privacy(cls, value: dict[str, Any]) -> dict[str, Any]:
        result = dict(value)
        if "privacy" in result and result["privacy"] is not None:
            if not isinstance(result["privacy"], dict):
                raise ValueError("privacy preferences must be an object")
            validated = PrivacyPreferencesPatch.model_validate(result["privacy"])
            result["privacy"] = validated.model_dump(by_alias=True, exclude_none=True)
        if "budgetCycle" in result and result["budgetCycle"] is not None:
            if not isinstance(result["budgetCycle"], dict):
                raise ValueError("budgetCycle preferences must be an object")
            validated_cycle = BudgetCyclePreferencesPatch.model_validate(result["budgetCycle"])
            result["budgetCycle"] = validated_cycle.model_dump(by_alias=True, exclude_none=True)
        return result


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
    preferences: dict[str, Any] = Field(default_factory=dict)
    created_at: datetime
    updated_at: datetime


class ProfilePatchIn(ApiModel):
    full_name: str | None = Field(default=None, max_length=120)
    email: str | None = Field(default=None, max_length=254)
    currency: str | None = Field(default=None, min_length=3, max_length=6)
    phone: str | None = Field(default=None, max_length=40)
    country: str | None = Field(default=None, max_length=80)
    timezone: str | None = Field(default=None, max_length=80)
    bio: str | None = Field(default=None, max_length=1000)
    avatar_url: str | None = Field(default=None, max_length=2_000_000)
    theme_preference: str | None = Field(default=None, pattern=r"^(light|dark|system)$")

    @field_validator("email")
    @classmethod
    def _validate_email(cls, value: str | None) -> str | None:
        if value is None or value == "":
            return None
        cleaned = value.strip()
        if not _EMAIL_RE.match(cleaned):
            raise ValueError("Invalid email address")
        return cleaned

    @field_validator("avatar_url")
    @classmethod
    def _validate_avatar_url(cls, value: str | None) -> str | None:
        if value is None or value == "":
            return None
        if not _SAFE_URL_RE.match(value.strip()):
            raise ValueError("Invalid avatar URL scheme")
        return value.strip()

    @field_validator("timezone")
    @classmethod
    def _validate_timezone(cls, value: str | None) -> str | None:
        if value is None or value == "":
            return None
        from zoneinfo import ZoneInfo, ZoneInfoNotFoundError

        cleaned = value.strip()
        try:
            ZoneInfo(cleaned)
        except (ZoneInfoNotFoundError, ValueError) as exc:
            raise ValueError(f"Invalid IANA timezone: {cleaned}") from exc
        return cleaned
