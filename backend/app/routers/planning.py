"""Router: budgets, goals, dashboard, reports, profile."""

from datetime import datetime
from uuid import UUID

from fastapi import APIRouter, Depends
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.security import AuthUser
from app.deps import get_current_user, get_db, get_read_db
from app.schemas.base import ApiBody, ApiModel
from app.schemas.profile import ProfileOut
from app.services import (
    budget_service,
    dashboard_service,
    goal_service,
    profile_service,
    report_service,
)

router = APIRouter(dependencies=[Depends(get_current_user)])


# ---------- Budgets ----------

@router.get("/budgets", response_model=list[budget_service.BudgetOut])
async def get_budgets(
    session: AsyncSession = Depends(get_read_db),
    user: AuthUser = Depends(get_current_user),
):
    return await budget_service.list_budgets_with_spent(user.id)


@router.post("/budgets")
async def post_budget(
    data: ApiBody,
    session: AsyncSession = Depends(get_db),
    user: AuthUser = Depends(get_current_user),
):
    payload = data.model_dump(by_alias=False)
    await budget_service.save_budget(
        session,
        user.id,
        {
            "id": payload.get("id"),
            "category_id": payload.get("categoryId") or payload.get("category_id"),
            "amount": payload.get("amount"),
            "period": payload.get("period") or "monthly",
        },
    )
    return {"success": True}


@router.delete("/budgets/{budget_id}")
async def delete_budget(
    budget_id: UUID,
    session: AsyncSession = Depends(get_db),
    user: AuthUser = Depends(get_current_user),
):
    await budget_service.delete_budget(session, user.id, budget_id)
    return {"success": True}


# ---------- Goals ----------

class SavingsGoalOut(ApiModel):
    id: UUID
    user_id: UUID
    category_id: UUID | None = None
    name: str
    description: str | None = None
    target_amount: int
    current_amount: int
    deadline: datetime | None = None
    status: str
    created_at: datetime
    updated_at: datetime


@router.get("/goals", response_model=list[SavingsGoalOut])
async def get_goals(
    session: AsyncSession = Depends(get_read_db),
    user: AuthUser = Depends(get_current_user),
):
    return await goal_service.list_goals(session, user.id)


@router.post("/goals")
async def post_goal(
    data: ApiBody,
    session: AsyncSession = Depends(get_db),
    user: AuthUser = Depends(get_current_user),
):
    payload = data.model_dump(by_alias=False)
    await goal_service.save_goal(
        session,
        user.id,
        {
            "id": payload.get("id"),
            "name": payload.get("name"),
            "target_amount": payload.get("targetAmount") or payload.get("target_amount"),
            "current_amount": payload.get("currentAmount") or payload.get("current_amount") or 0,
            "deadline": payload.get("deadline"),
            "description": payload.get("description"),
            "category_id": payload.get("categoryId") or payload.get("category_id"),
        },
    )
    return {"success": True}


@router.post("/goals/{goal_id}/contribute")
async def contribute(
    goal_id: UUID,
    data: ApiBody,
    session: AsyncSession = Depends(get_db),
    user: AuthUser = Depends(get_current_user),
):
    payload = data.model_dump(by_alias=False)
    amount = payload.get("addAmount") or payload.get("add_amount")
    await goal_service.contribute_to_goal(session, user.id, goal_id, int(amount))
    return {"success": True}


@router.patch("/goals/{goal_id}/status")
async def change_status(
    goal_id: UUID,
    data: ApiBody,
    session: AsyncSession = Depends(get_db),
    user: AuthUser = Depends(get_current_user),
):
    payload = data.model_dump(by_alias=False)
    await goal_service.change_goal_status(session, user.id, goal_id, payload["status"])
    return {"success": True}


@router.delete("/goals/{goal_id}")
async def delete_goal(
    goal_id: UUID,
    session: AsyncSession = Depends(get_db),
    user: AuthUser = Depends(get_current_user),
):
    await goal_service.delete_goal(session, user.id, goal_id)
    return {"success": True}


# ---------- Dashboard ----------

@router.get("/dashboard/data")
async def dashboard_data(
    user: AuthUser = Depends(get_current_user),
):
    return await dashboard_service.get_dashboard_data(user.id, email=user.email)


@router.get("/dashboard/aggregates")
async def dashboard_aggregates(
    user: AuthUser = Depends(get_current_user),
):
    return await dashboard_service.get_dashboard_aggregates(user.id)


@router.get("/dashboard/layout")
async def get_layout(
    device: str | None = None,
    session: AsyncSession = Depends(get_read_db),
    user: AuthUser = Depends(get_current_user),
):
    return await dashboard_service.get_layout(session, user.id, device)


@router.put("/dashboard/layout")
async def put_layout(
    layout: dict,
    device: str = "desktop",
    session: AsyncSession = Depends(get_db),
    user: AuthUser = Depends(get_current_user),
):
    if device not in ("desktop", "mobile"):
        from fastapi import HTTPException

        raise HTTPException(status_code=400, detail="device must be 'desktop' or 'mobile'")
    await dashboard_service.save_layout(session, user.id, layout, device)
    return {"success": True}


@router.delete("/dashboard/layout")
async def reset_layout(
    session: AsyncSession = Depends(get_db),
    user: AuthUser = Depends(get_current_user),
):
    await dashboard_service.reset_layout(session, user.id)
    return {"success": True}


# ---------- Reports ----------

@router.get("/reports")
async def get_report(
    session: AsyncSession = Depends(get_read_db),
    user: AuthUser = Depends(get_current_user),
):
    return await report_service.get_report(user.id)


# ---------- Profile ----------

@router.get("/profile", response_model=ProfileOut | None)
async def get_profile(
    session: AsyncSession = Depends(get_read_db),
    user: AuthUser = Depends(get_current_user),
):
    return await profile_service.get_profile(session, user.id)


@router.patch("/profile")
async def patch_profile(
    data: ApiBody,
    session: AsyncSession = Depends(get_db),
    user: AuthUser = Depends(get_current_user),
):
    await profile_service.update_profile(session, user.id, data.model_dump(by_alias=False))
    return {"success": True}


@router.patch("/profile/preferences")
async def patch_preferences(
    data: ApiBody,
    session: AsyncSession = Depends(get_db),
    user: AuthUser = Depends(get_current_user),
):
    payload = data.model_dump(by_alias=False)
    patch = payload.get("preferences") or {}
    result = await profile_service.update_preferences(session, user.id, patch)
    return {"success": True, "preferences": result}


@router.delete("/profile/data")
async def delete_profile_data(
    session: AsyncSession = Depends(get_db),
    user: AuthUser = Depends(get_current_user),
):
    """DB cascade for account deletion. GoTrue admin deletion + sign-out stay
    in the Next.js auth action (unchanged identity behavior)."""
    await profile_service.delete_all_user_data(session, user.id)
    return {"success": True}
