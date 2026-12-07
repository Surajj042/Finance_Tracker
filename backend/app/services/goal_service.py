"""Savings-goal service — parity port of goal-actions.ts (contribute + auto-complete)."""

from uuid import UUID

from sqlalchemy import select, update
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.cache import app_cache
from app.core.errors import NotFoundError, ValidationError
from app.models import Category, SavingsGoal
from app.utils.dates import parse_date_input
from app.utils.naive import to_naive_utc, utcnow

_ALLOWED_STATUSES = ("active", "paused", "archived", "completed")


async def list_goals(session: AsyncSession, user_id: UUID) -> list[SavingsGoal]:
    cached = app_cache.get(f"goals:{user_id}")
    if cached is not None:
        return cached
    rows = list(
        (
            await session.execute(
                select(SavingsGoal)
                .where(SavingsGoal.user_id == user_id)
                .order_by(SavingsGoal.created_at)
            )
        )
        .scalars()
        .all()
    )
    app_cache.set(f"goals:{user_id}", rows, ttl_seconds=1800)
    return rows


async def save_goal(
    session: AsyncSession,
    user_id: UUID,
    data: dict,
) -> None:
    """Upsert — mirrors saveGoal (update never overwrites currentAmount/status)."""
    category_id = data.get("category_id") or data.get("categoryId")
    if category_id:
        if isinstance(category_id, str):
            try:
                category_id = UUID(category_id)
            except (ValueError, TypeError):
                category_id = None
    deadline_raw = data.get("deadline")
    deadline = to_naive_utc(parse_date_input(deadline_raw)) if deadline_raw else None

    goal_id = data.get("id")
    if goal_id and isinstance(goal_id, str):
        try:
            goal_id = UUID(goal_id)
        except (ValueError, TypeError):
            goal_id = None

    name = (data.get("name") or "").strip() if isinstance(data.get("name"), str) else ""
    if not name:
        raise ValidationError("Goal name is required")

    try:
        raw_target = data.get("target_amount") if "target_amount" in data else data.get("targetAmount")
        target_amount = int(raw_target)
    except (TypeError, ValueError) as exc:
        raise ValidationError("Target amount must be a positive integer") from exc
    if target_amount <= 0:
        raise ValidationError("Target amount must be positive")

    raw_current = data.get("current_amount") if "current_amount" in data else data.get("currentAmount")
    try:
        current_amount = int(raw_current) if raw_current is not None else 0
    except (TypeError, ValueError) as exc:
        raise ValidationError("Current amount must be a non-negative integer") from exc
    if current_amount < 0:
        raise ValidationError("Current amount cannot be negative")

    async with session.begin():
        if category_id:
            category = (
                await session.execute(
                    select(Category).where(
                        Category.id == category_id, Category.user_id == user_id
                    )
                )
            ).scalar_one_or_none()
            if not category:
                raise NotFoundError("Category not found or access denied")

        if goal_id:
            existing = (
                await session.execute(
                    select(SavingsGoal).where(
                        SavingsGoal.id == goal_id, SavingsGoal.user_id == user_id
                    )
                )
            ).scalar_one_or_none()
            if not existing:
                raise NotFoundError("Goal not found or access denied")
            synced_status = (
                "completed"
                if existing.current_amount >= target_amount
                else ("active" if existing.status == "completed" else existing.status)
            )
            await session.execute(
                update(SavingsGoal)
                .where(SavingsGoal.id == goal_id, SavingsGoal.user_id == user_id)
                .values(
                    name=name,
                    target_amount=target_amount,
                    deadline=deadline,
                    description=data.get("description"),
                    category_id=category_id,
                    status=synced_status,
                    updated_at=utcnow(),
                )
            )
        else:
            session.add(
                SavingsGoal(
                    user_id=user_id,
                    name=name,
                    target_amount=target_amount,
                    current_amount=current_amount,
                    deadline=deadline,
                    description=data.get("description"),
                    category_id=category_id,
                    status="completed" if current_amount >= target_amount else "active",
                )
            )
    app_cache.invalidate(f"goals:{user_id}")
    app_cache.invalidate(f"dashboard:{user_id}")


async def contribute_to_goal(
    session: AsyncSession, user_id: UUID, goal_id: UUID, add_amount_minor: int
) -> None:
    """Parity port of updateGoalProgress: positive contribution, auto-complete at 100%."""
    add_amount_minor = int(add_amount_minor)
    if add_amount_minor <= 0:
        raise ValidationError("Contribution must be a positive number")

    if isinstance(goal_id, str):
        goal_id = UUID(goal_id)

    async with session.begin():
        goal = (
            await session.execute(
                select(SavingsGoal)
                .where(SavingsGoal.id == goal_id, SavingsGoal.user_id == user_id)
                .with_for_update()
            )
        ).scalar_one_or_none()
        if not goal:
            raise NotFoundError("Goal not found")

        new_amount = max(0, goal.current_amount + add_amount_minor)
        new_status = "completed" if new_amount >= goal.target_amount else goal.status
        await session.execute(
            update(SavingsGoal)
            .where(SavingsGoal.id == goal_id, SavingsGoal.user_id == user_id)
            .values(current_amount=new_amount, status=new_status, updated_at=utcnow())
        )
    app_cache.invalidate(f"goals:{user_id}")
    app_cache.invalidate(f"dashboard:{user_id}")


async def change_goal_status(session: AsyncSession, user_id: UUID, goal_id: UUID, status: str) -> None:
    if status not in _ALLOWED_STATUSES:
        raise ValidationError("Invalid goal status")

    async with session.begin():
        result = await session.execute(
            update(SavingsGoal)
            .where(SavingsGoal.id == goal_id, SavingsGoal.user_id == user_id)
            .values(status=status, updated_at=utcnow())
        )
        if result.rowcount == 0:
            raise NotFoundError("Goal not found or access denied")
    app_cache.invalidate(f"goals:{user_id}")
    app_cache.invalidate(f"dashboard:{user_id}")


async def delete_goal(session: AsyncSession, user_id: UUID, goal_id: UUID) -> None:
    from sqlalchemy import delete as sa_delete

    async with session.begin():
        result = await session.execute(
            sa_delete(SavingsGoal).where(SavingsGoal.id == goal_id, SavingsGoal.user_id == user_id)
        )
        if result.rowcount == 0:
            raise NotFoundError("Goal not found or access denied")
    app_cache.invalidate(f"goals:{user_id}")
    app_cache.invalidate(f"dashboard:{user_id}")
