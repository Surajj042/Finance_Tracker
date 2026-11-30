"""Cron service — parity port of /api/cron/process-recurring: scans due
schedules, logs transactions, updates balances, advances next_date with
anchor-day preservation, and records executions idempotently."""

from datetime import UTC, datetime

from sqlalchemy import select, update
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.cache import app_cache
from app.models import Account, RecurringExecution, RecurringTransaction, Transaction
from app.utils.naive import to_naive_utc, utcnow
from app.utils.recurring import calculate_next_recurring_date


async def process_recurring(session: AsyncSession) -> dict:
    """Claim due rows with FOR UPDATE SKIP LOCKED so overlapping runs cannot
    double-process a schedule (parity with the Next.js implementation)."""
    now = utcnow()

    # Close the scan transaction before per-item processing opens its own begin().
    async with session.begin():
        due_rows = (
            (
                await session.execute(
                    select(
                        RecurringTransaction.id, RecurringTransaction.next_date
                    ).where(
                        RecurringTransaction.status == "active",
                        RecurringTransaction.next_date <= now,
                    )
                )
            )
            .all()
        )

    results: list[dict] = []

    for due_id, due_next_date in due_rows:
        try:
            result = await _process_one(session, due_id, now)
            results.append(result)
        except Exception as exc:
            await _log_execution(
                session, due_id, "failed", str(exc), to_naive_utc(due_next_date),
                ignore_conflicts=True,
            )
            results.append({"id": str(due_id), "status": "failed", "error": str(exc)})

    return {"success": True, "processed": len(results), "results": results}


async def _process_one(session: AsyncSession, recurring_id, now: datetime) -> dict:

    async with session.begin():
        # Lock and re-check: another worker may have claimed this row already.
        locked = (
            await session.execute(
                select(RecurringTransaction)
                .where(
                    RecurringTransaction.id == recurring_id,
                    RecurringTransaction.status == "active",
                    RecurringTransaction.next_date <= now,
                )
                .with_for_update(skip_locked=True)
            )
        ).scalar_one_or_none()

        if not locked:
            return {"id": str(recurring_id), "status": "skipped"}

        if locked.end_date and locked.end_date < now:
            await session.execute(
                update(RecurringTransaction)
                .where(RecurringTransaction.id == locked.id)
                .values(status="paused", updated_at=utcnow())
            )
            return {"id": str(locked.id), "status": "expired"}

        session.add(
            Transaction(
                user_id=locked.user_id,
                account_id=locked.account_id,
                category_id=locked.category_id,
                amount=locked.amount,
                type=locked.type,
                date=locked.next_date,
                merchant=locked.merchant or "Recurring Transaction",
                notes=locked.notes,
                recurring_id=locked.id,
                status="completed",
            )
        )

        await session.execute(
            update(Account)
            .where(Account.id == locked.account_id, Account.user_id == locked.user_id)
            .values(balance=Account.balance + locked.amount, updated_at=utcnow())
        )

        scheduled_for = locked.next_date
        next_date = calculate_next_recurring_date(
            scheduled_for.replace(tzinfo=UTC),
            locked.frequency,
            locked.start_date.replace(tzinfo=UTC) if locked.start_date else None,
        )
        await session.execute(
            update(RecurringTransaction)
            .where(RecurringTransaction.id == locked.id)
            .values(next_date=to_naive_utc(next_date), updated_at=utcnow())
        )

        # The execution log opens its own transaction — it must run AFTER this
        # begin block closes (nested Session.begin() raises).
        result = {"id": str(locked.id), "status": "success"}

    await _log_execution(session, locked.id, "success", None, scheduled_for)
    app_cache.invalidate(f"accounts:{locked.user_id}")
    app_cache.invalidate(f"dashboard:{locked.user_id}")
    return result


async def _log_execution(
    session: AsyncSession,
    recurring_id,
    status: str,
    error_message: str | None,
    scheduled_for: datetime,
    ignore_conflicts: bool = False,
) -> None:
    """Execution log outside the main transaction (idempotent on the unique key)."""
    from sqlalchemy.dialects.postgresql import insert as pg_insert

    stmt = pg_insert(RecurringExecution).values(
        recurring_id=recurring_id,
        status=status,
        error_message=error_message,
        scheduled_for=to_naive_utc(scheduled_for),
        executed_at=utcnow(),
    )
    if ignore_conflicts:
        stmt = stmt.on_conflict_do_nothing(
            index_elements=["recurring_id", "scheduled_for"]
        )
    else:
        stmt = stmt.on_conflict_do_update(
            index_elements=["recurring_id", "scheduled_for"],
            set_={
                "status": status,
                "error_message": error_message,
                "executed_at": utcnow(),
            },
        )
    async with session.begin():
        await session.execute(stmt)
