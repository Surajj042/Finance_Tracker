"""Export service — parity ports of /api/export/transactions (sanitized CSV)
and /api/export/archive (full JSON backup)."""

import json
from datetime import UTC, datetime
from uuid import UUID

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models import (
    Account,
    Budget,
    Category,
    Portfolio,
    PortfolioHolding,
    Profile,
    SavingsGoal,
    Transaction,
    Watchlist,
)
from app.utils.csv_sanitize import escape_csv_field

CSV_HEADERS = ["Date", "Account", "Category", "Type", "Amount", "Status", "Merchant", "Notes"]


def _iso_date(value) -> str:
    return value.strftime("%Y-%m-%d")


async def export_transactions_csv(session: AsyncSession, user_id: UUID) -> str:
    """RFC-4180 CSV with formula-injection neutralization (parity with the
    Next.js export route, including the header-only output for empty ledgers)."""
    rows = (
        (
            await session.execute(
                select(Transaction)
                .where(Transaction.user_id == user_id)
                .order_by(Transaction.date.desc())
            )
        )
        .scalars()
        .all()
    )

    account_names: dict[UUID, str] = dict(
        (await session.execute(select(Account.id, Account.name).where(Account.user_id == user_id))).all()
    )
    category_names: dict[UUID, str] = dict(
        (await session.execute(select(Category.id, Category.name).where(Category.user_id == user_id))).all()
    )

    lines = [",".join(CSV_HEADERS)]
    for txn in rows:
        amount_major = f"{txn.amount / 100:.2f}"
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
