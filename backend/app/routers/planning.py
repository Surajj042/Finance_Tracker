"""Router: budgets, goals, dashboard, reports, profile."""

from uuid import UUID

from fastapi import APIRouter, Depends
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.security import AuthUser
from app.deps import get_current_user, get_db, get_read_db
from app.schemas.planning import (
    BudgetSaveIn,
    DashboardDataOut,
    GoalContributeIn,
    GoalSaveIn,
    GoalStatusIn,
    SavingsGoalOut,
)
from app.schemas.profile import ProfileOut, ProfilePatchIn, ProfilePreferencesPatchIn
from app.services import (
    budget_service,
    dashboard_service,
    fx_service,
    goal_service,
    profile_service,
    report_service,
)

router = APIRouter(dependencies=[Depends(get_current_user)])


# ---------- Budgets ----------

@router.get("/budgets", response_model=list[budget_service.BudgetOut])
async def get_budgets(
    cycle_offset: int = 0,
    start_date: str | None = None,
    end_date: str | None = None,
    user: AuthUser = Depends(get_current_user),
):
    return await budget_service.list_budgets_with_spent(
        user.id,
        cycle_offset=cycle_offset,
        start_date=start_date,
        end_date=end_date,
    )


@router.post("/budgets")
async def post_budget(
    data: BudgetSaveIn,
    session: AsyncSession = Depends(get_db),
    user: AuthUser = Depends(get_current_user),
):
    await budget_service.save_budget(
        session,
        user.id,
        {
            "id": data.id,
            "category_id": data.category_id,
            "amount": data.amount,
            "period": data.period,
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

@router.get("/goals", response_model=list[SavingsGoalOut])
async def get_goals(
    session: AsyncSession = Depends(get_read_db),
    user: AuthUser = Depends(get_current_user),
):
    return await goal_service.list_goals(session, user.id)


@router.post("/goals")
async def post_goal(
    data: GoalSaveIn,
    session: AsyncSession = Depends(get_db),
    user: AuthUser = Depends(get_current_user),
):
    await goal_service.save_goal(
        session,
        user.id,
        {
            "id": data.id,
            "name": data.name,
            "target_amount": data.target_amount,
            "current_amount": data.current_amount,
            "deadline": data.deadline,
            "description": data.description,
            "category_id": data.category_id,
        },
    )
    return {"success": True}


@router.post("/goals/{goal_id}/contribute")
async def contribute(
    goal_id: UUID,
    data: GoalContributeIn,
    session: AsyncSession = Depends(get_db),
    user: AuthUser = Depends(get_current_user),
):
    await goal_service.contribute_to_goal(session, user.id, goal_id, data.add_amount)
    return {"success": True}


@router.patch("/goals/{goal_id}/status")
async def change_status(
    goal_id: UUID,
    data: GoalStatusIn,
    session: AsyncSession = Depends(get_db),
    user: AuthUser = Depends(get_current_user),
):
    await goal_service.change_goal_status(session, user.id, goal_id, data.status)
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

@router.get("/dashboard/data", response_model=DashboardDataOut)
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
    if device not in ("desktop", "tablet", "mobile"):
        from fastapi import HTTPException

        raise HTTPException(status_code=400, detail="device must be 'desktop', 'tablet', or 'mobile'")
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

@router.get("/fx/rates")
async def get_fx_rates(
    base: str | None = None,
    session: AsyncSession = Depends(get_read_db),
    user: AuthUser = Depends(get_current_user),
):
    if base:
        base_cur = base.strip().upper()
    else:
        prof = await profile_service.get_profile(session, user.id)
        base_cur = (getattr(prof, "currency", None) or "NPR").strip().upper()
    fx_table = await fx_service.load_fx_table(session)
    return {"base": base_cur, "rates": fx_table.spot_rates_to_base(base_cur)}


@router.get("/profile", response_model=ProfileOut | None)
async def get_profile(
    session: AsyncSession = Depends(get_read_db),
    user: AuthUser = Depends(get_current_user),
):
    return await profile_service.get_profile(session, user.id)


@router.patch("/profile")
async def patch_profile(
    data: ProfilePatchIn,
    session: AsyncSession = Depends(get_db),
    user: AuthUser = Depends(get_current_user),
):
    await profile_service.update_profile(session, user.id, data.model_dump(by_alias=True, exclude_none=True))
    return {"success": True}


@router.patch("/profile/preferences")
async def patch_preferences(
    data: ProfilePreferencesPatchIn,
    session: AsyncSession = Depends(get_db),
    user: AuthUser = Depends(get_current_user),
):
    result = await profile_service.update_preferences(session, user.id, data.preferences)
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
