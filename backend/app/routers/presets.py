"""Router: One-tap transaction presets CRUD, logging, undo, reorder, suggestions."""

from datetime import datetime
from uuid import UUID

from fastapi import APIRouter, BackgroundTasks, Depends
from pydantic import Field
from sqlalchemy.ext.asyncio import AsyncSession

from app.ai import anomaly, rag
from app.core.security import AuthUser
from app.deps import get_current_user, get_db, get_read_db
from app.schemas.base import ApiModel
from app.schemas.ledger import (
    PresetLogOut,
    PresetLogRequest,
    PresetOut,
    PresetReorderRequest,
    PresetSave,
    PresetSuggestionOut,
    PresetUndoRequest,
)
from app.services import preset_service

router = APIRouter(prefix="/presets", dependencies=[Depends(get_current_user)])


class DismissSuggestionIn(ApiModel):
    key: str = Field(min_length=1, max_length=300)


@router.get("", response_model=list[PresetOut])
async def get_presets(
    day_start: str | None = None,
    session: AsyncSession = Depends(get_read_db),
    user: AuthUser = Depends(get_current_user),
):
    parsed_start: datetime | None = None
    if day_start:
        try:
            parsed_start = datetime.fromisoformat(day_start.replace("Z", "+00:00")).replace(tzinfo=None)
        except ValueError:
            parsed_start = None
    return await preset_service.list_presets(session, user.id, day_start=parsed_start)


@router.get("/suggestions", response_model=list[PresetSuggestionOut])
async def get_preset_suggestions(
    session: AsyncSession = Depends(get_read_db),
    user: AuthUser = Depends(get_current_user),
):
    return await preset_service.get_preset_suggestions(session, user.id)


@router.post("/suggestions/dismiss")
async def dismiss_suggestion(
    data: DismissSuggestionIn,
    session: AsyncSession = Depends(get_db),
    user: AuthUser = Depends(get_current_user),
):
    await preset_service.dismiss_preset_suggestion(session, user.id, data.key)
    return {"success": True}


@router.post("", response_model=PresetOut)
async def save_preset(
    data: PresetSave,
    session: AsyncSession = Depends(get_db),
    user: AuthUser = Depends(get_current_user),
):
    return await preset_service.save_preset(session, user.id, data)


@router.patch("/reorder", response_model=list[PresetOut])
async def reorder_presets(
    data: PresetReorderRequest,
    session: AsyncSession = Depends(get_db),
    user: AuthUser = Depends(get_current_user),
):
    return await preset_service.reorder_presets(session, user.id, data)


@router.delete("/{preset_id}")
async def delete_preset(
    preset_id: UUID,
    session: AsyncSession = Depends(get_db),
    user: AuthUser = Depends(get_current_user),
):
    await preset_service.delete_preset(session, user.id, preset_id)
    return {"success": True}


@router.post("/{preset_id}/log", response_model=PresetLogOut)
async def log_preset(
    preset_id: UUID,
    data: PresetLogRequest,
    background_tasks: BackgroundTasks,
    session: AsyncSession = Depends(get_db),
    user: AuthUser = Depends(get_current_user),
):
    result = await preset_service.log_preset(session, user.id, preset_id, data)
    txn = result["transaction"]
    background_tasks.add_task(anomaly.background_anomaly_check, txn.id, user.id)
    background_tasks.add_task(rag.background_embed_transaction, txn.id, user.id)
    return result


@router.post("/{preset_id}/undo", response_model=PresetOut)
async def undo_preset_log(
    preset_id: UUID,
    data: PresetUndoRequest,
    session: AsyncSession = Depends(get_db),
    user: AuthUser = Depends(get_current_user),
):
    return await preset_service.undo_preset_log(session, user.id, preset_id, data)
