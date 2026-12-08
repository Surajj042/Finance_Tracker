"""Export service — parity ports of /api/export/transactions (sanitized CSV)
and /api/export/archive (full JSON backup)."""

import json
from datetime import UTC, datetime
from uuid import UUID

from sqlalchemy import or_, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models import (
    Account,
    Budget,
    Category,
    Portfolio,
    PortfolioHolding,
    Preset,
    Profile,
    RecurringTransaction,
    SavingsGoal,
    Transaction,
    Watchlist,
)
from app.utils.csv_sanitize import escape_csv_field
from app.utils.money import get_currency_minor_scale

CSV_HEADERS = ["Date", "Account", "Category", "Type", "Amount", "Status", "Merchant", "Notes"]


def _iso_date(value) -> str:
    return value.strftime("%Y-%m-%d")


async def export_transactions_csv(
    session: AsyncSession,
    user_id: UUID,
    *,
    q: str | None = None,
    account_id: UUID | None = None,
    category_id: UUID | None = None,
    tx_type: str | None = None,
) -> str:
    """RFC-4180 CSV with formula-injection neutralization and optional filters."""
    account_rows = (
        await session.execute(
            select(Account.id, Account.name, Account.currency).where(Account.user_id == user_id)
        )
    ).all()
    account_names: dict[UUID, str] = {r[0]: r[1] for r in account_rows}
    account_currencies: dict[UUID, str] = {r[0]: (r[2] or "NPR") for r in account_rows}
    category_names: dict[UUID, str] = dict(
        (await session.execute(select(Category.id, Category.name).where(Category.user_id == user_id))).all()
    )

    stmt = select(Transaction).where(Transaction.user_id == user_id)
    if account_id is not None:
        stmt = stmt.where(Transaction.account_id == account_id)
    if category_id is not None:
        stmt = stmt.where(Transaction.category_id == category_id)
    if tx_type and tx_type != "all":
        if tx_type == "transfer":
            stmt = stmt.where(
                or_(Transaction.type == "transfer", Transaction.transfer_group_id.isnot(None))
            )
        elif tx_type == "iou":
            stmt = stmt.where(
                Transaction.type.in_(["iou_lend", "iou_borrow", "iou_repayment"])
            )
        else:
            stmt = stmt.where(Transaction.type == tx_type)
    if q and q.strip():
        needle = q.strip().lower()
        matching_cat_ids = [
            cid for cid, cname in category_names.items() if needle in (cname or "").lower()
        ]
        search_clauses = [
            Transaction.merchant.ilike(f"%{q.strip()}%"),
            Transaction.notes.ilike(f"%{q.strip()}%"),
        ]
        if matching_cat_ids:
            search_clauses.append(Transaction.category_id.in_(matching_cat_ids))
        stmt = stmt.where(or_(*search_clauses))

    rows = (
        (
            await session.execute(
                stmt.order_by(
                    Transaction.date.desc(),
                    Transaction.created_at.desc(),
                    Transaction.id.desc(),
                )
            )
        )
        .scalars()
        .all()
    )

    lines = [",".join(CSV_HEADERS)]
    for txn in rows:
        acc_cur = account_currencies.get(txn.account_id, "NPR")
        scale = get_currency_minor_scale(acc_cur)
        dec = 3 if scale == 1000 else 2
        amount_major = f"{txn.amount / scale:.{dec}f}"
        lines.append(
            ",".join(
                [
                    escape_csv_field(_iso_date(txn.date)),
                    escape_csv_field(account_names.get(txn.account_id, "Unknown")),
                    escape_csv_field(
                        category_names.get(txn.category_id, "")
                        or (
                            "Transfer"
                            if txn.type == "transfer"
                            else ("IOU / Lending" if txn.type.startswith("iou_") else "Uncategorized")
                        )
                    ),
                    escape_csv_field(txn.type),
                    escape_csv_field(amount_major),
                    escape_csv_field(txn.status),
                    escape_csv_field(txn.merchant or ""),
                    escape_csv_field(txn.notes or ""),
                ]
            )
        )
    return "\n".join(lines) + "\n"


async def export_archive(session: AsyncSession, user_id: UUID, email: str) -> dict:
    """Structured JSON archive (parity with the Next.js /api/export/archive)."""
    profile = (
        await session.execute(select(Profile).where(Profile.id == user_id))
    ).scalar_one_or_none()

    async def fetch_all(model, order_by=None):
        stmt = select(model).where(model.user_id == user_id)
        if order_by is not None:
            stmt = stmt.order_by(order_by)
        return list((await session.execute(stmt)).scalars().all())

    from app.models.ious import Iou, IouPayment, Person

    return {
        "generatedAt": datetime.now(UTC).isoformat(),
        "user": {"id": str(user_id), "email": email, "profile": profile},
        "data": {
            "accounts": await fetch_all(Account),
            "categories": await fetch_all(Category),
            "transactions": await fetch_all(Transaction, Transaction.date.desc()),
            "savingsGoals": await fetch_all(SavingsGoal),
            "budgets": await fetch_all(Budget),
            "presets": await fetch_all(Preset),
            "recurringTransactions": await fetch_all(
                RecurringTransaction, RecurringTransaction.next_date.desc()
            ),
            "portfolios": await fetch_all(Portfolio),
            "holdings": await fetch_all(PortfolioHolding),
            "watchlists": await fetch_all(Watchlist),
            "people": await fetch_all(Person),
            "ious": await fetch_all(Iou, Iou.date.desc()),
            "iouPayments": await fetch_all(IouPayment, IouPayment.date.desc()),
        },
    }


def dumps_pretty(value) -> str:
    return json.dumps(value, indent=2, default=str)
