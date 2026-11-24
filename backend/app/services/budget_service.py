"""Budget service — parity port of budget-actions.ts + the progress computation
from budgets/page.tsx (UTC month-aligned spending per category)."""

from datetime import datetime
from uuid import UUID

from sqlalchemy import func, select, update
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.database import read_parallel
from app.core.errors import NotFoundError
from app.models import Budget, Transaction
from app.schemas.base import ApiModel
from app.utils.dates import get_utc_month_range
from app.utils.naive import to_naive_utc, utcnow


class BudgetOut(ApiModel):
    id: UUID
    user_id: UUID
    category_id: UUID
    amount: int
    period: str
    created_at: datetime
    updated_at: datetime
    spent: int = 0


async def list_budgets_with_spent(user_id: UUID) -> list[BudgetOut]:
    """Budgets + current-UTC-month spend per category. Two independent reads
    fanned out concurrently (each round trip costs ~150ms+ against Supabase,
    so sequential execution doubles the wall time)."""
    now = utcnow()
    # Month boundaries are aware UTC; columns are timestamp-without-tz, so
    # bind naive values (asyncpg rejects mixing offsets with naive columns).
    start, end = get_utc_month_range(now.year, now.month)
    start, end = to_naive_utc(start), to_naive_utc(end)

    def budgets_task():
        async def run(session: AsyncSession):
            return (
                (
                    await session.execute(
                        select(Budget)
                        .where(Budget.user_id == user_id)
                        .order_by(Budget.created_at)
                    )
                )
                .scalars()
                .all()
            )

        return run

    def spent_task():
        async def run(session: AsyncSession):
            return (
                await session.execute(
                    select(
                        Transaction.category_id,
                        func.sum(func.abs(Transaction.amount)).label("spent"),
                    )
                    .where(
                        Transaction.user_id == user_id,
                        Transaction.type == "expense",
                        Transaction.date >= start,
                        Transaction.date <= end,
                        Transaction.category_id.isnot(None),
                    )
                    .group_by(Transaction.category_id)
                )
            ).all()

        return run

    budgets, spent_rows = await read_parallel([budgets_task(), spent_task()])
    spent_by_category = {row.category_id: int(row.spent) for row in spent_rows}

    return [
        BudgetOut(
            id=b.id,
            user_id=b.user_id,
            category_id=b.category_id,
            amount=b.amount,
            period=b.period,
            created_at=b.created_at,
            updated_at=b.updated_at,
            spent=spent_by_category.get(b.category_id, 0),
        )
        for b in budgets
    ]


async def save_budget(
    session: AsyncSession, user_id: UUID, data: dict
) -> None:
    """Upsert — mirrors saveBudget with category-ownership verification."""
    from app.core.errors import ValidationError
    from app.models import Category

    raw_cat_id = data.get("category_id") or data.get("categoryId")
    if not raw_cat_id:
        raise ValidationError("Category is required")
    try:
        category_id = UUID(str(raw_cat_id))
    except (ValueError, TypeError):
        raise ValidationError("Invalid category ID")

    budget_id = data.get("id")
    if budget_id and isinstance(budget_id, str):
        try:
            budget_id = UUID(budget_id)
        except (ValueError, TypeError):
            budget_id = None

    amount = int(data["amount"])
    period = data.get("period") or "monthly"

    async with session.begin():
        category = (
            await session.execute(
                select(Category).where(Category.id == category_id, Category.user_id == user_id)
            )
        ).scalar_one_or_none()
        if not category:
            raise NotFoundError("Category not found or access denied")

        if budget_id:
            result = await session.execute(
                update(Budget)
                .where(Budget.id == budget_id, Budget.user_id == user_id)
                .values(
                    category_id=category_id,
                    amount=amount,
                    period=period,
                    updated_at=utcnow(),
                )
            )
            if result.rowcount == 0:
                raise NotFoundError("Budget not found or access denied")
        else:
            session.add(
                Budget(
                    user_id=user_id,
                    category_id=category_id,
                    amount=amount,
                    period=period,
                )
            )
    from app.core.cache import app_cache
    app_cache.invalidate(f"dashboard:{user_id}")


async def delete_budget(session: AsyncSession, user_id: UUID, budget_id: UUID) -> None:
    from sqlalchemy import delete as sa_delete

    async with session.begin():
        result = await session.execute(
            sa_delete(Budget).where(Budget.id == budget_id, Budget.user_id == user_id)
        )
        if result.rowcount == 0:
            raise NotFoundError("Budget not found or access denied")
