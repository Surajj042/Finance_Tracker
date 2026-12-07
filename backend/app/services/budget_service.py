"""Budget service — parity port of budget-actions.ts + the progress computation
from budgets/page.tsx (cycle-aligned spending per category)."""

from datetime import datetime, timedelta
from uuid import UUID

from sqlalchemy import func, select, update
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.database import ReadonlySessionLocal, read_parallel
from app.core.errors import NotFoundError, ValidationError
from app.models import Account, Budget, Profile, Transaction
from app.schemas.base import ApiModel
from app.services.fx_service import load_fx_table
from app.services.iou_service import split_offsets_subquery
from app.utils.dates import (
    cycle_naive_utc_bounds,
    get_current_cycle,
    parse_budget_cycle_config,
    resolve_timezone,
    shift_cycle,
    to_local_date,
    unpack_profile_row,
    user_today,
)
from app.utils.naive import utcnow


class BudgetOut(ApiModel):
    id: UUID
    user_id: UUID
    category_id: UUID
    amount: int
    period: str
    created_at: datetime
    updated_at: datetime
    spent: int = 0


async def list_budgets_with_spent(
    user_id: UUID,
    cycle_offset: int = 0,
    start_date: str | None = None,
    end_date: str | None = None,
) -> list[BudgetOut]:
    """Budgets + budget-cycle-aligned spend per category."""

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

    def profile_prefs_task():
        async def run(session: AsyncSession):
            return (
                await session.execute(
                    select(Profile.preferences, Profile.timezone, Profile.currency).where(
                        Profile.id == user_id
                    )
                )
            ).first()

        return run

    if start_date and end_date:
        try:
            s_day = to_local_date(start_date)
            e_day = to_local_date(end_date)
        except Exception as exc:
            raise ValidationError("Invalid cycle date bounds") from exc
        if s_day > e_day:
            raise ValidationError("start_date must not be after end_date")
        prefetched_budgets, profile_row = await read_parallel([budgets_task(), profile_prefs_task()])
        _, raw_tz = unpack_profile_row(profile_row)
        base_cur = (
            profile_row[2]
            if (profile_row is not None and not isinstance(profile_row, dict) and len(profile_row) > 2)
            else None
        )
        base_cur = (base_cur or "NPR").strip().upper()
        tz_name, _ = resolve_timezone(raw_tz)
        cycle_start_d, cycle_end_d = s_day, e_day
        start, end = cycle_naive_utc_bounds({"start": s_day, "end": e_day}, timezone=tz_name)
    else:
        budgets, profile_row = await read_parallel([budgets_task(), profile_prefs_task()])
        prefetched_budgets = budgets
        prefs, raw_tz = unpack_profile_row(profile_row)
        base_cur = (
            profile_row[2]
            if (profile_row is not None and not isinstance(profile_row, dict) and len(profile_row) > 2)
            else None
        )
        base_cur = (base_cur or "NPR").strip().upper()
        tz_name, _ = resolve_timezone(raw_tz)
        cycle_cfg = parse_budget_cycle_config(prefs)
        current = get_current_cycle(cycle_cfg, user_today(tz_name, utcnow()), timezone=tz_name)
        target_cycle = (
            shift_cycle(current, cycle_offset, cycle_cfg)
            if cycle_offset
            else current
        )
        cycle_start_d, cycle_end_d = target_cycle["start"], target_cycle["end"]
        start, end = cycle_naive_utc_bounds(target_cycle, timezone=tz_name)

    def spent_task(s_dt: datetime, e_dt: datetime):
        async def run(session: AsyncSession):
            tx_day_expr = func.date(func.timezone(tz_name, func.timezone("UTC", Transaction.date)))
            split_subq = split_offsets_subquery(user_id)
            net_abs_expr = func.greatest(
                0, func.abs(Transaction.amount) - func.coalesce(split_subq.c.split_minor, 0)
            )
            return (
                await session.execute(
                    select(
                        Transaction.category_id,
                        Account.currency.label("currency"),
                        tx_day_expr.label("tx_day"),
                        func.sum(net_abs_expr).label("spent"),
                    )
                    .join(Account, Account.id == Transaction.account_id)
                    .outerjoin(split_subq, split_subq.c.tx_id == Transaction.id)
                    .where(
                        Transaction.user_id == user_id,
                        Transaction.type == "expense",
                        Transaction.transfer_group_id.is_(None),
                        Transaction.date >= s_dt,
                        Transaction.date <= e_dt,
                        Transaction.category_id.isnot(None),
                    )
                    .group_by(Transaction.category_id, Account.currency, tx_day_expr)
                )
            ).all()

        return run

    budgets = prefetched_budgets
    has_weekly = any(b.period == "weekly" for b in budgets)
    if has_weekly:
        today_d = user_today(tz_name, utcnow())
        week_end_d = today_d if cycle_start_d <= today_d <= cycle_end_d else cycle_end_d
        week_start_d = week_end_d - timedelta(days=6)
        w_start, w_end = cycle_naive_utc_bounds(
            {"start": week_start_d, "end": week_end_d}, timezone=tz_name
        )
        spent_rows, weekly_spent_rows = await read_parallel(
            [spent_task(start, end), spent_task(w_start, w_end)]
        )
    else:
        async with ReadonlySessionLocal() as session:
            spent_rows = await spent_task(start, end)(session)
        weekly_spent_rows = []

    needs_fx = any(
        getattr(r, "currency", None) and str(r.currency).strip().upper() != base_cur
        for r in (*spent_rows, *weekly_spent_rows)
    )
    if needs_fx:
        async with ReadonlySessionLocal() as session:
            fx_table = await load_fx_table(session)
    else:
        fx_table = None

    def fold_spent(rows) -> dict[UUID, int]:
        out: dict[UUID, int] = {}
        for row in rows:
            raw_cur = getattr(row, "currency", None)
            amt = int(row.spent)
            if fx_table is not None and raw_cur and str(raw_cur).strip().upper() != base_cur:
                conv = fx_table.convert_minor(
                    amt, str(raw_cur), base_cur, on_date=getattr(row, "tx_day", None)
                )
                if conv is None:
                    continue
                amt = conv
            out[row.category_id] = out.get(row.category_id, 0) + amt
        return out

    spent_by_category = fold_spent(spent_rows)
    weekly_spent_by_category = fold_spent(weekly_spent_rows)

    return [
        BudgetOut(
            id=b.id,
            user_id=b.user_id,
            category_id=b.category_id,
            amount=b.amount,
            period=b.period,
            created_at=b.created_at,
            updated_at=b.updated_at,
            spent=(
                weekly_spent_by_category.get(b.category_id, 0)
                if b.period == "weekly"
                else spent_by_category.get(b.category_id, 0)
            ),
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
    except (ValueError, TypeError) as exc:
        raise ValidationError("Invalid category ID") from exc

    budget_id = data.get("id")
    if budget_id and isinstance(budget_id, str):
        try:
            budget_id = UUID(budget_id)
        except (ValueError, TypeError):
            budget_id = None

    try:
        amount = int(data["amount"])
    except (KeyError, TypeError, ValueError) as exc:
        raise ValidationError("Valid budget amount is required") from exc
    if amount <= 0:
        raise ValidationError("Budget amount must be positive")
    period = data.get("period") or "monthly"
    if period not in ("monthly", "weekly"):
        raise ValidationError("Period must be 'monthly' or 'weekly'")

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
    app_cache.invalidate_prefix(f"forecast:{user_id}")


async def delete_budget(session: AsyncSession, user_id: UUID, budget_id: UUID) -> None:
    from sqlalchemy import delete as sa_delete

    async with session.begin():
        result = await session.execute(
            sa_delete(Budget).where(Budget.id == budget_id, Budget.user_id == user_id)
        )
        if result.rowcount == 0:
            raise NotFoundError("Budget not found or access denied")
    from app.core.cache import app_cache
    app_cache.invalidate(f"dashboard:{user_id}")
    app_cache.invalidate_prefix(f"forecast:{user_id}")
