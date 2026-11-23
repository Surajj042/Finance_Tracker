"""Feature 4: monthly expense forecasting.

Pure-Python quantitative engine over exact SQL aggregates — no LLM math:
- 12 months of monthly income/expense totals (SQL GROUP BY month).
- Next-month expense forecast: least-squares linear trend blended with a
  weighted moving average when ≥6 months of data; plain WMA for 3-5 months;
  simple average below that. Forecasts clamp at ≥0.
- Current-month pace: spent_so_far / days_elapsed * days_in_month.
- Budget pace: this month's spend per budgeted category vs the budget amount.
The LLM only writes the narrative around these computed numbers, with a
deterministic template as fallback when AI is not configured.

All amounts are integer minor units end-to-end (rules.md §3).
"""

import calendar
import statistics
from datetime import datetime, timedelta
from uuid import UUID

from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.ai import client
from app.ai.client import AIResponseError, AIUnavailableError
from app.models import Budget, Category, Transaction
from app.utils.naive import utcnow

HISTORY_MONTHS = 12
WMA_WINDOW = 6
TREND_WEIGHT = 0.5  # blend: half linear trend, half WMA when enough history
TOP_CATEGORIES = 5

# Deterministic month bucketing in SQL keeps timezone drift out.
_MONTH_SQL = func.date_trunc("month", Transaction.date)


def _month_key(value) -> str:
    """date_trunc result (datetime) or anything with year/month → 'YYYY-MM'."""
    return f"{value.year:04d}-{value.month:02d}"


def _next_month_key(now: datetime) -> str:
    year, month = (now.year + 1, 1) if now.month == 12 else (now.year, now.month + 1)
    return f"{year:04d}-{month:02d}"


def _fmt(minor: float | int) -> str:
    return f"{minor / 100:,.0f}"


def _linear_trend(values: list[float]) -> float:
    """Least-squares projection of the next point (index len(values))."""
    n = len(values)
    xs = list(range(n))
    mean_x = statistics.fmean(xs)
    mean_y = statistics.fmean(values)
    cov = sum((x - mean_x) * (y - mean_y) for x, y in zip(xs, values, strict=True))
    var = sum((x - mean_x) ** 2 for x in xs)
    if var == 0:
        return mean_y
    return mean_y + (cov / var) * (n - mean_x)


def _wma(values: list[float]) -> float:
    window = values[-WMA_WINDOW:]
    weights = list(range(1, len(window) + 1))
    return sum(w * v for w, v in zip(weights, window, strict=True)) / sum(weights)


def forecast_next_month(monthly_expenses: list[float]) -> tuple[float, str]:
    """Next-month expense forecast from trailing monthly totals (minor units).
    Months with no spending are skipped entirely — they mean "no data", not 0."""
    data = [v for v in monthly_expenses if v > 0]
    if not data:
        return 0.0, "insufficient-history"
    if len(data) >= 6:
        blended = TREND_WEIGHT * _linear_trend(data) + (1 - TREND_WEIGHT) * _wma(data)
        return max(0.0, blended), "trend+weighted-avg"
    if len(data) >= 3:
        return max(0.0, _wma(data)), "weighted-avg"
    return max(0.0, statistics.fmean(data)), "simple-avg"


def _trend_label(series: dict[str, int]) -> str:
    """'up' | 'down' | 'flat' from the last 3 months vs the prior 3."""
    keys = sorted(series.keys())
    recent = [series[k] for k in keys[-3:]]
    prior = [series[k] for k in keys[-6:-3]]
    if not recent or not prior or statistics.fmean(prior) == 0:
        return "flat"
    change = (statistics.fmean(recent) - statistics.fmean(prior)) / statistics.fmean(prior)
    if change > 0.15:
        return "up"
    if change < -0.15:
        return "down"
    return "flat"


async def get_forecast(session: AsyncSession, user_id: UUID) -> dict:
    now = utcnow()
    month_start = now.replace(day=1, hour=0, minute=0, second=0, microsecond=0)
    window_start = (month_start - timedelta(days=1)).replace(day=1)
    for _ in range(HISTORY_MONTHS - 1):
        window_start = (window_start - timedelta(days=1)).replace(day=1)

    # ---- exact SQL aggregates (one query each, all user-scoped) ----
    flow_rows = (
        await session.execute(
            select(_MONTH_SQL, Transaction.type, func.sum(Transaction.amount))
            .where(
                Transaction.user_id == user_id,
                Transaction.type.in_(["income", "expense"]),
                Transaction.date >= window_start,
            )
            .group_by(_MONTH_SQL, Transaction.type)
        )
    ).all()
    flows: dict[str, dict[str, int]] = {}
    for month, tx_type, total in flow_rows:
        bucket = flows.setdefault(_month_key(month), {"income": 0, "expense": 0})
        # SUM(bigint) arrives as Decimal via asyncpg — coerce to int.
        bucket[tx_type] += int(-total if tx_type == "expense" else total)

    category_rows = (
        await session.execute(
            select(_MONTH_SQL, Transaction.category_id, Category.name, func.sum(Transaction.amount))
            .join(Category, Category.id == Transaction.category_id)
            .where(
                Transaction.user_id == user_id,
                Transaction.type == "expense",
                Transaction.date >= window_start,
            )
            .group_by(_MONTH_SQL, Transaction.category_id, Category.name)
        )
    ).all()
    category_series: dict[tuple[UUID, str], dict[str, int]] = {}
    for month, category_id, name, total in category_rows:
        series = category_series.setdefault((category_id, name), {})
        series[_month_key(month)] = series.get(_month_key(month), 0) + int(-total)

    pace_rows = (
        await session.execute(
            select(Transaction.category_id, func.sum(Transaction.amount))
            .where(
                Transaction.user_id == user_id,
                Transaction.type == "expense",
                Transaction.date >= month_start,
            )
            .group_by(Transaction.category_id)
        )
    ).all()
    spent_by_category = {cid: int(-total) for cid, total in pace_rows if cid is not None}
    spent_so_far = sum(spent_by_category.values())

    budgets = (
        await session.execute(
            select(Budget.category_id, Budget.amount, Category.name)
            .join(Category, Category.id == Budget.category_id)
            .where(Budget.user_id == user_id, Budget.period == "monthly")
        )
    ).all()

    # ---- quantitative forecast ----
    current_key = _month_key(now)
    ordered_keys = sorted(flows.keys())
    history = [
        {"month": key, "income": flows[key]["income"], "expense": flows[key]["expense"]}
        for key in ordered_keys
    ]
    forecast_amount, method = forecast_next_month(
        [flows[key]["expense"] for key in ordered_keys if key != current_key]
    )

    days_in_month = calendar.monthrange(now.year, now.month)[1]
    days_elapsed = now.day
    projected_total = round(spent_so_far / days_elapsed * days_in_month) if days_elapsed else 0

    per_category = []
    top_pairs = sorted(
        category_series.items(), key=lambda kv: -sum(kv[1].values())
    )[:TOP_CATEGORIES]
    for (category_id, name), series in top_pairs:
        keys = sorted(series.keys())
        recent_avg = statistics.fmean([series[k] for k in keys[-3:]]) if keys else 0
        per_category.append(
            {
                "categoryId": str(category_id),
                "name": name,
                "forecast": round(recent_avg),  # conservative: recent 3-month average
                "trend": _trend_label(series),
                "spentThisMonth": spent_by_category.get(category_id, 0),
            }
        )

    budget_alerts = []
    for category_id, amount, name in budgets:
        projected_cat = (
            round(spent_by_category.get(category_id, 0) / days_elapsed * days_in_month)
            if days_elapsed
            else 0
        )
        if projected_cat > amount:
            budget_alerts.append(
                {
                    "categoryId": str(category_id),
                    "name": name,
                    "budgetAmount": amount,
                    "projectedSpend": projected_cat,
                    "overBy": projected_cat - amount,
                }
            )

    # ---- AI narrative (LLM reads computed numbers only) ----
    narrative = await _narrative(
        history, forecast_amount, method, projected_total, spent_so_far, budget_alerts, per_category
    )

    return {
        "history": history,
        "forecast": {
            "month": _next_month_key(now),
            "amount": round(forecast_amount),
            "method": method,
            "perCategory": per_category,
        },
        "pace": {
            "month": current_key,
            "spentSoFar": spent_so_far,
            "projectedTotal": projected_total,
            "daysElapsed": days_elapsed,
            "daysInMonth": days_in_month,
            "budgetAlerts": budget_alerts,
        },
        "narrative": narrative,
        "aiAvailable": bool(client.ai_enabled()),
    }


async def _narrative(
    history: list[dict],
    forecast_amount: float,
    method: str,
    projected_total: int,
    spent_so_far: int,
    budget_alerts: list[dict],
    per_category: list[dict],
) -> str:
    def category_line(item: dict) -> str:
        return f"{item['name']}: forecast {_fmt(item['forecast'])} (trend {item['trend']})"

    facts = "\n".join(
        [
            f"Monthly expense history (minor units): {[(h['month'], h['expense']) for h in history]}",
            f"Next-month expense forecast: {_fmt(forecast_amount)} (method {method})",
            f"This month so far: {_fmt(spent_so_far)}; full-month pace projection: {_fmt(projected_total)}",
            "Category trends: " + ("; ".join(category_line(c) for c in per_category) or "none"),
            "Budget alerts: "
            + (
                "; ".join(
                    f"{a['name']} projected {_fmt(a['projectedSpend'])} vs budget {_fmt(a['budgetAmount'])}"
                    for a in budget_alerts
                )
                or "none"
            ),
        ]
    )
    if client.ai_enabled():
        prompt = (
            "Write a 2-3 sentence actionable expense-forecast summary for the user's "
            "finance dashboard. Use ONLY the computed facts below — never invent or "
            "recompute numbers. Mention which categories trend up/down and whether "
            "any budget is on pace to be exceeded.\n\n"
            f"{facts}\n\nRespond with plain prose only."
        )
        try:
            return await client.chat_text(
                [{"role": "user", "content": prompt}], temperature=0.4, max_tokens=250
            )
        except (AIUnavailableError, AIResponseError):
            pass
    # Deterministic fallback template.
    if method == "insufficient-history":
        parts = [
            "Not enough expense history to forecast yet — keep logging "
            "transactions and the projection will appear here."
        ]
    else:
        parts = [
            f"Next month is forecast at {_fmt(forecast_amount)} based on your "
            f"{method.replace('-', ' ')} history."
        ]
    if per_category:
        top = per_category[0]
        parts.append(f"{top['name']} is your largest category (trending {top['trend']}).")
    if budget_alerts:
        parts.append(
            f"On current pace you may exceed {budget_alerts[0]['name']}'s budget by "
            f"{_fmt(budget_alerts[0]['overBy'])}."
        )
    return " ".join(parts)
