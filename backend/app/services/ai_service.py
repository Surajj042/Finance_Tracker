"""AI copilot compatibility service.

Retires the legacy direct `gemini-1.5-flash?key=...` HTTP call (audit F-08) and
delegates categorization to the unified `app.ai.categorizer` pipeline while
keeping pure cash-flow, surge/duplicate, and navigation helpers intact for any
callers of `/api/v1/ai/copilot` and parity tests.
"""

from datetime import UTC, datetime, timedelta
from urllib.parse import quote
from uuid import UUID

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.errors import ValidationError
from app.models import Account, Category, Profile, Transaction
from app.services.fx_service import load_fx_table
from app.utils.money import signed_account_balance

_RULES: list[tuple[list[str], str]] = [
    (["grocery", "supermarket", "mart", "bhatbhateni", "walmart", "trader joe", "costco", "whole foods", "vegetable", "meat", "milk"], "Groceries & Food"),
    (["restaurant", "cafe", "coffee", "starbucks", "mcdonald", "burger", "pizza", "bakery", "bar", "kitchen", "diner", "bhoj", "foodmandu"], "Dining & Drinks"),
    (["fuel", "petrol", "gas", "uber", "lyft", "pathao", "indrive", "taxi", "parking", "subway", "transit", "metro"], "Transportation"),
    (["rent", "mortgage", "apartment", "housing", "lease"], "Housing & Rent"),
    (["electricity", "water", "internet", "wifi", "worldlink", "vianet", "nea", "khanepani", "utility", "telecom", "ntc", "ncell"], "Utilities & Bills"),
    (["netflix", "spotify", "cinema", "qfx", "steam", "game", "movie", "theatre", "concert", "hulu", "disney"], "Entertainment"),
    (["hospital", "pharmacy", "medicine", "clinic", "dental", "doctor", "gym", "fitness", "wellness"], "Health & Wellness"),
    (["salary", "payroll", "wages", "employer", "remittance"], "Salary & Wages"),
    (["dividend", "nepse", "interest", "capital gain", "t-bill", "debenture"], "Investments & Dividends"),
    (["freelance", "upwork", "fiverr", "contract", "consulting"], "Freelance & Extra"),
    (["amazon", "daraz", "ebay", "cloth", "apparel", "shoes", "electronics"], "Shopping"),
]


async def categorize_merchant(
    merchant: str,
    available_categories: list[dict],
    *,
    session: AsyncSession | None = None,
    user_id: UUID | None = None,
) -> dict:
    """Unified categorization delegating to `app.ai.categorizer` when DB context exists,
    or deterministic rules when invoked as a pure helper in unit tests."""
    clean = merchant.strip()
    if not clean or not available_categories:
        return {
            "categoryId": None,
            "categoryName": None,
            "confidence": 0.0,
            "reasoning": "Insufficient input or no categories available",
        }

    if session is not None and user_id is not None:
        from app.ai import categorizer

        return await categorizer.categorize_transaction(
            session,
            user_id,
            merchant=clean,
            categories=available_categories,
        )

    from app.ai.categorizer import _rules_fallback

    return _rules_fallback(clean, None, available_categories, "expense")


def _as_utc(value) -> datetime:
    if isinstance(value, datetime):
        return value if value.tzinfo else value.replace(tzinfo=UTC)
    parsed = datetime.fromisoformat(str(value).replace("Z", "+00:00"))
    return parsed if parsed.tzinfo else parsed.replace(tzinfo=UTC)


def forecast_cash_flow(
    transactions: list[dict], current_total_balance_minor: int
) -> dict:
    """Deterministic cash-flow & runway calculator (all amounts in minor units)."""
    now = datetime.now(UTC)
    cutoff = now - timedelta(days=30)

    recent = [t for t in transactions if _as_utc(t["date"]) >= cutoff]
    income = sum(
        abs(t["amount"]) for t in recent
        if t["type"] != "transfer" and (t["type"] == "income" or t["amount"] > 0)
    )
    expense = sum(
        abs(t["amount"]) for t in recent
        if t["type"] != "transfer" and (t["type"] == "expense" or t["amount"] < 0)
    )
    net = income - expense
    burn_daily = round(expense / 30)
    runway = round(max(0, current_total_balance_minor) / burn_daily) if burn_daily > 0 else 999

    warnings: list[str] = []
    recommendations: list[str] = []
    if expense > income > 0:
        warnings.append(f"Monthly spending exceeds income by {(expense - income) / 100:.2f}.")
        recommendations.append("Review non-essential subscription and dining expenses to balance liquidity.")
    if runway < 60 and burn_daily > 0:
        warnings.append(f"Estimated cash runway is under 60 days ({runway} days remaining at current burn).")
        recommendations.append("Prioritize building a 3-to-6 month emergency cash reserve in a high-yield account.")
    elif runway >= 180:
        recommendations.append("Strong cash reserves. Consider deploying excess liquidity into dividend-yielding NEPSE equities or fixed deposits.")

    return {
        "projectedIncomeCents": income,
        "projectedExpenseCents": expense,
        "projectedNetSavingsCents": net,
        "burnRateDailyCents": burn_daily,
        "runwayDays": runway,
        "liquidityWarnings": warnings,
        "recommendations": recommendations,
    }


def detect_spending_anomalies(transactions: list[dict]) -> list[dict]:
    """Deterministic surge + duplicate-charge detector."""
    anomalies: list[dict] = []
    expenses = [
        t for t in transactions
        if t["type"] != "transfer" and (t["amount"] < 0 or t["type"] == "expense")
    ]

    history: dict[str, list[int]] = {}
    for t in expenses:
        merchant = (t.get("merchant") or "Unknown").strip().lower()
        history.setdefault(merchant, []).append(abs(t["amount"]))

    recent = expenses[:50]
    for t in recent:
        merchant = (t.get("merchant") or "Unknown").strip().lower()
        cents = abs(t["amount"])
        series = history.get(merchant, [])
        if len(series) >= 3:
            avg = sum(series) / len(series)
            if cents > avg * 2.5 and cents - avg > 5000:
                anomalies.append({
                    "transactionId": t.get("id"),
                    "merchant": t.get("merchant") or "Unknown",
                    "amountCents": cents,
                    "anomalyType": "price_surge",
                    "severity": "high" if cents > avg * 4 else "medium",
                    "description": (
                        f"Price surge: {t.get('merchant')} charged {cents / 100:.2f}, "
                        f"which is {cents / avg:.1f}x higher than your average ({avg / 100:.2f})."
                    ),
                })

    limit = min(len(recent), 30)
    for i in range(limit):
        for j in range(i + 1, limit):
            a, b = recent[i], recent[j]
            a_m = a.get("merchant")
            b_m = b.get("merchant")
            if a_m and b_m and a_m.lower() == b_m.lower() and abs(a["amount"]) == abs(b["amount"]):
                a_time = _as_utc(a["date"])
                b_time = _as_utc(b["date"])
                if abs((a_time - b_time).total_seconds()) <= 48 * 3600:
                    anomalies.append({
                        "transactionId": a.get("id"),
                        "merchant": a_m,
                        "amountCents": abs(a["amount"]),
                        "anomalyType": "duplicate_subscription",
                        "severity": "high",
                        "description": (
                            f'Potential duplicate charge: "{a_m}" billed '
                            f"{abs(a['amount']) / 100:.2f} twice within 48 hours."
                        ),
                    })
                    break

    return anomalies[:10]


def parse_natural_language_query(query: str) -> dict:
    """Command-palette deterministic router."""
    q = query.lower().strip()

    def nav(target: str, title: str, summary: str) -> dict:
        return {"actionType": "navigate", "targetUrl": target, "title": title, "summary": summary}

    if any(kw in q for kw in ("nepse", "share", "stock", "market")):
        return nav("/dashboard/investments", "NEPSE Securities & Market",
                   "View real-time Nepal Stock Exchange market index, gainers/losers, and sub-indices.")
    if any(kw in q for kw in ("portfolio", "holdings", "wac", "dividend")):
        return nav("/dashboard/investments/portfolios", "Equity Portfolios & WAC Cost Basis",
                   "Manage stock positions, calculate SEBON capital gains, and record buy/sell transactions.")
    if any(kw in q for kw in ("budget", "envelope", "limit")):
        return nav("/dashboard/budgets", "Category Envelopes & Budgets",
                   "Review real-time monthly spending against envelope thresholds.")
    if any(kw in q for kw in ("goal", "saving", "target")):
        return nav("/dashboard/goals", "Savings Goals & Milestones",
                   "Track goal progress, deposit contributions, and celebrate targets.")
    if any(kw in q for kw in ("csv", "export", "backup", "archive")):
        return nav("/profile/data-export", "Data Portability & CSV Export",
                   "Download instant transaction CSV or complete JSON data archive.")
    if any(kw in q for kw in ("theme", "dark", "light", "accent")):
        return nav("/profile/appearance", "Appearance & Themes",
                   "Customize dark cinematic theme, dynamic accent colors, and navigation layout.")

    encoded = quote(query.strip())
    return {
        "actionType": "filter",
        "targetUrl": f"/dashboard/transactions?q={encoded}",
        "title": f'Search Transactions: "{query}"',
        "summary": f'Filter ledger history for transactions matching "{query}".',
    }


async def run_copilot_action(
    session: AsyncSession,
    user_id: UUID,
    *,
    action: str,
    merchant: str | None = None,
    query: str | None = None,
) -> dict:
    """Service-layer handler for `/api/v1/ai/copilot` (keeps SQL out of routers)."""
    if action == "categorize":
        if not merchant:
            raise ValidationError("Missing merchant parameter")
        categories = (
            await session.execute(
                select(Category.id, Category.name, Category.type).where(Category.user_id == user_id)
            )
        ).all()
        as_dicts = [{"id": str(c.id), "name": c.name, "type": c.type} for c in categories]
        res = await categorize_merchant(merchant, as_dicts, session=session, user_id=user_id)
        return {"success": True, "result": res}

    if action == "forecast":
        accounts = list(
            (await session.execute(select(Account).where(Account.user_id == user_id))).scalars()
        )
        base_cur = (
            (
                await session.execute(select(Profile.currency).where(Profile.id == user_id))
            ).scalar_one_or_none()
            or "NPR"
        ).strip().upper()
        acc_cur = {
            a.id: (getattr(a, "currency", None) or base_cur).strip().upper()
            for a in accounts
        }
        has_foreign = any(c != base_cur for c in acc_cur.values())
        fx_table = await load_fx_table(session) if has_foreign else None

        total_balance = 0
        for a in accounts:
            if a.is_archived:
                continue
            bal = signed_account_balance(a.type, a.balance)
            src_cur = acc_cur.get(a.id, base_cur)
            if fx_table is not None and src_cur != base_cur:
                conv = fx_table.convert_minor(bal, src_cur, base_cur, on_date=None)
                if conv is None:
                    continue
                bal = conv
            total_balance += bal
        transactions = list(
            (
                await session.execute(
                    select(Transaction)
                    .where(Transaction.user_id == user_id)
                    .order_by(
                        Transaction.date.desc(),
                        Transaction.created_at.desc(),
                        Transaction.id.desc(),
                    )
                    .limit(200)
                )
            ).scalars()
        )
        tx_dicts = []
        for t in transactions:
            amt = t.amount
            src_cur = acc_cur.get(t.account_id, base_cur)
            if fx_table is not None and src_cur != base_cur:
                conv = fx_table.convert_minor(
                    amt, src_cur, base_cur, on_date=t.date.date() if t.date else None
                )
                if conv is None:
                    continue
                amt = conv
            tx_dicts.append({"amount": amt, "date": t.date, "type": t.type})
        return {"success": True, "forecast": forecast_cash_flow(tx_dicts, total_balance)}

    if action == "anomalies":
        transactions = list(
            (
                await session.execute(
                    select(Transaction)
                    .where(Transaction.user_id == user_id)
                    .order_by(
                        Transaction.date.desc(),
                        Transaction.created_at.desc(),
                        Transaction.id.desc(),
                    )
                    .limit(150)
                )
            ).scalars()
        )
        tx_dicts = [
            {
                "id": str(t.id),
                "merchant": t.merchant,
                "amount": t.amount,
                "date": t.date,
                "categoryId": t.category_id,
                "type": t.type,
            }
            for t in transactions
        ]
        return {"success": True, "anomalies": detect_spending_anomalies(tx_dicts)}

    if action == "query":
        if not query:
            raise ValidationError("Missing query parameter")
        return {"success": True, "queryResult": parse_natural_language_query(query)}

    raise ValidationError("Invalid action")
