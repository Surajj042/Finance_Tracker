"""Router: People & IOUs (/people, /ious, repayments, forgiveness, snooze, split conversion)."""

from uuid import UUID

from fastapi import APIRouter, Depends, Query
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.security import AuthUser
from app.deps import get_current_user, get_db, get_read_db
from app.schemas.ious import (
    IouCreate,
    IouForgiveRequest,
    IouOut,
    IouOverviewOut,
    IouPaymentCreate,
    IouSplitConvertRequest,
    IouUpdate,
    PersonCreate,
    PersonOut,
    PersonUpdate,
)
from app.services import iou_service

router = APIRouter(dependencies=[Depends(get_current_user)])


@router.get("/ious", response_model=IouOverviewOut)
async def get_iou_overview(
    session: AsyncSession = Depends(get_read_db),
    user: AuthUser = Depends(get_current_user),
):
    return await iou_service.list_overview(session, user.id)


@router.post("/people", response_model=PersonOut)
async def post_person(
    data: PersonCreate,
    session: AsyncSession = Depends(get_db),
    user: AuthUser = Depends(get_current_user),
):
    return await iou_service.create_person(session, user.id, data)


@router.patch("/people/{person_id}", response_model=PersonOut)
async def patch_person(
    person_id: UUID,
    data: PersonUpdate,
    session: AsyncSession = Depends(get_db),
    user: AuthUser = Depends(get_current_user),
):
    return await iou_service.update_person(session, user.id, person_id, data)


@router.post("/ious", response_model=IouOut)
async def post_iou(
    data: IouCreate,
    session: AsyncSession = Depends(get_db),
    user: AuthUser = Depends(get_current_user),
):
    return await iou_service.create_iou(session, user.id, data)


@router.patch("/ious/{iou_id}", response_model=IouOut)
async def patch_iou(
    iou_id: UUID,
    data: IouUpdate,
    session: AsyncSession = Depends(get_db),
    user: AuthUser = Depends(get_current_user),
):
    return await iou_service.update_iou(session, user.id, iou_id, data)


@router.post("/ious/{iou_id}/snooze", response_model=IouOut)
async def snooze_iou(
    iou_id: UUID,
    days: int = Query(default=3, ge=1, le=90),
    session: AsyncSession = Depends(get_db),
    user: AuthUser = Depends(get_current_user),
):
    return await iou_service.snooze_iou(session, user.id, iou_id, days=days)


@router.post("/ious/{iou_id}/payments", response_model=IouOut)
async def post_iou_payment(
    iou_id: UUID,
    data: IouPaymentCreate,
    session: AsyncSession = Depends(get_db),
    user: AuthUser = Depends(get_current_user),
):
    return await iou_service.record_payment(session, user.id, iou_id, data)


@router.post("/ious/{iou_id}/forgive", response_model=IouOut)
async def forgive_iou(
    iou_id: UUID,
    data: IouForgiveRequest,
    session: AsyncSession = Depends(get_db),
    user: AuthUser = Depends(get_current_user),
):
    return await iou_service.forgive_iou(session, user.id, iou_id, data)


@router.delete("/ious/{iou_id}")
async def remove_iou(
    iou_id: UUID,
    session: AsyncSession = Depends(get_db),
    user: AuthUser = Depends(get_current_user),
):
    await iou_service.delete_iou(session, user.id, iou_id)
    return {"success": True}


@router.post("/ious/from-split", response_model=list[IouOut])
async def post_ious_from_split(
    data: IouSplitConvertRequest,
    session: AsyncSession = Depends(get_db),
    user: AuthUser = Depends(get_current_user),
):
    return await iou_service.convert_split_shares(session, user.id, data)
