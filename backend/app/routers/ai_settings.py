"""Router: Multi-provider AI settings, encrypted BYOK credentials, health check, & usage."""

from typing import Any

from fastapi import APIRouter, Depends
from pydantic import Field
from sqlalchemy.ext.asyncio import AsyncSession

from app.ai import settings_service
from app.ai.rate_limit import enforce_ai_rate_limit
from app.core.security import AuthUser
from app.deps import get_current_user, get_db, get_read_db
from app.schemas.base import ApiModel

router = APIRouter(prefix="/ai/settings", dependencies=[Depends(get_current_user)])


class AiSettingsSaveIn(ApiModel):
    ai_enabled: bool = True
    default_provider: str | None = Field(default=None, max_length=40)
    apply_provider_to_all: str | None = Field(default=None, max_length=40)
    redact_pii: bool = True
    local_only: bool = False
    allow_redacted_in_privacy_mode: bool = False
    debug_redacted_logs: bool = False
    monthly_budget_usd: float | None = Field(default=None, ge=0, le=100_000)
    task_routes: dict[str, dict[str, Any]] = Field(default_factory=dict)
    fallback_order: list[str] = Field(default_factory=list)


class ProviderConfigSaveIn(ApiModel):
    is_enabled: bool = True
    api_key: str | None = Field(default=None, max_length=500)
    clear_api_key: bool = False
    base_url: str | None = Field(default=None, max_length=500)
    preset: str | None = Field(default=None, max_length=60)


class ProviderTestIn(ApiModel):
    api_key: str | None = Field(default=None, max_length=500)
    base_url: str | None = Field(default=None, max_length=500)


@router.get("")
async def get_settings_overview(
    session: AsyncSession = Depends(get_read_db),
    user: AuthUser = Depends(get_current_user),
):
    return await settings_service.get_ai_settings_overview(session, user.id)


@router.put("")
async def put_settings(
    data: AiSettingsSaveIn,
    session: AsyncSession = Depends(get_db),
    user: AuthUser = Depends(get_current_user),
):
    return await settings_service.save_ai_settings(
        session,
        user.id,
        data.model_dump(by_alias=True),
    )


@router.put("/providers/{provider_id}")
async def put_provider_config(
    provider_id: str,
    data: ProviderConfigSaveIn,
    session: AsyncSession = Depends(get_db),
    user: AuthUser = Depends(get_current_user),
):
    return await settings_service.save_provider_config(
        session,
        user.id,
        provider_id,
        is_enabled=data.is_enabled,
        api_key=data.api_key,
        clear_api_key=data.clear_api_key,
        base_url=data.base_url,
        preset=data.preset,
    )


@router.post("/providers/{provider_id}/test", dependencies=[Depends(enforce_ai_rate_limit)])
async def test_provider(
    provider_id: str,
    data: ProviderTestIn,
    session: AsyncSession = Depends(get_db),
    user: AuthUser = Depends(get_current_user),
):
    return await settings_service.test_provider_connection(
        session,
        user.id,
        provider_id,
        unsaved_api_key=data.api_key,
        unsaved_base_url=data.base_url,
    )


@router.get("/usage")
async def get_usage(
    session: AsyncSession = Depends(get_read_db),
    user: AuthUser = Depends(get_current_user),
):
    return await settings_service.get_usage_summary(session, user.id)
