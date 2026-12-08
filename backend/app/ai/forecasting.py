"""Feature 4: monthly expense forecasting.

Phase 2 upgrades:
- Parallel SQL reads via `read_parallel` (~160ms vs ~640ms on Tokyo RTT).
- Zero unit mismatch: EVERY monetary value sent to `_narrative` is pre-formatted
  in major units with the user's real `Profile.currency` (audit F-02).
- Per-user TTL caching (`app_cache`, 5m TTL, invalidated on ledger/budget writes)
  so clicking/viewing Forecast doesn't re-pay LLM tokens on unchanged data (F-10).
- `system` role separation + `<untrusted_data>` wrapping + Privacy Mode enforcement.
"""

import calendar
import statistics
from datetime import datetime, timedelta
from uuid import UUID

from sqlalchemy import case, func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.ai import client
from app.ai.client import AIResponseError, AIUnavailableError, content_cache_key
from app.ai.privacy import (
    SYSTEM_INJECTION_GUARD,
    UserAiPrivacyContext,
    get_user_ai_context,
    has_ungrounded_financial_numbers,
    wrap_untrusted,
)
from app.ai.router import ai_execution_scope
from app.core.cache import app_cache
from app.core.database import read_parallel
from app.services.iou_service import split_offsets_subquery
from app.models import Budget, Category, Transaction
from app.utils.naive import utcnow

HISTORY_MONTHS = 12
WMA_WINDOW = 6
TREND_WEIGHT = 0.5
TOP_CATEGORIES = 5

_MONTH_SQL = func.date_trunc("month", Transaction.date)


def _month_key(value) -> str:
    return f"{value.year:04d}-{value.month:02d}"


def _next_month_key(now: datetime) -> str:
    year, month = (now.year + 1, 1) if now.month == 12 else (now.year, now.month + 1)
    return f"{year:04d}-{month:02d}"


def _fmt(minor: float | int, currency: str = "") -> str:
    prefix = f"{currency} " if currency else ""
    return f"{prefix}{minor / 100:,.0f}"


def _linear_trend(values: list[float]) -> float:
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
    """Next-month expense forecast from trailing monthly totals (minor units)."""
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
    current_key = _month_key(now)

    privacy_ctx = await get_user_ai_context(session, user_id)
    cache_key = (
        f"forecast:{user_id}:{current_key}:{now.day}:"
        f"{int(client.is_ai_allowed(privacy_ctx))}"
    )
    cached = app_cache.get(cache_key)
    if isinstance(cached, dict):
        return cached

    window_start = (month_start - timedelta(days=1)).replace(day=1)
    for _ in range(HISTORY_MONTHS - 1):
        window_start = (window_start - timedelta(days=1)).replace(day=1)

    split_subq = split_offsets_subquery(user_id)
    net_exp_neg = -func.greatest(
        0, func.abs(Transaction.amount) - func.coalesce(split_subq.c.split_minor, 0)
    )
    net_signed = case((Transaction.type == "expense", net_exp_neg), else_=Transaction.amount)

    q_flows = (
        select(_MONTH_SQL, Transaction.type, func.sum(net_signed))
        .outerjoin(split_subq, split_subq.c.tx_id == Transaction.id)
        .where(
            Transaction.user_id == user_id,
            Transaction.type.in_(["income", "expense"]),
            Transaction.transfer_group_id.is_(None),
            Transaction.date >= window_start,
        )
        .group_by(_MONTH_SQL, Transaction.type)
    )
    q_cats = (
        select(_MONTH_SQL, Transaction.category_id, Category.name, func.sum(net_exp_neg))
        .join(Category, Category.id == Transaction.category_id)
        .outerjoin(split_subq, split_subq.c.tx_id == Transaction.id)
        .where(
            Transaction.user_id == user_id,
            Transaction.type == "expense",
            Transaction.transfer_group_id.is_(None),
            Transaction.date >= window_start,
        )
        .group_by(_MONTH_SQL, Transaction.category_id, Category.name)
    )
    q_pace = (
        select(Transaction.category_id, func.sum(net_exp_neg))
        .outerjoin(split_subq, split_subq.c.tx_id == Transaction.id)
        .where(
            Transaction.user_id == user_id,
            Transaction.type == "expense",
            Transaction.transfer_group_id.is_(None),
            Transaction.date >= month_start,
        )
        .group_by(Transaction.category_id)
    )
    q_budgets = (
        select(Budget.category_id, Budget.amount, Category.name)
        .join(Category, Category.id == Budget.category_id)
        .where(Budget.user_id == user_id, Budget.period == "monthly")
    )

    if isinstance(session, AsyncSession):
        flow_rows, category_rows, pace_rows, budgets = await read_parallel(
            [
                lambda s: s.execute(q_flows),
                lambda s: s.execute(q_cats),
                lambda s: s.execute(q_pace),
                lambda s: s.execute(q_budgets),
            ]
        )
        flow_rows = flow_rows.all()
        category_rows = category_rows.all()
        pace_rows = pace_rows.all()
        budgets = budgets.all()
    else:
        flow_rows = (await session.execute(q_flows)).all()
        category_rows = (await session.execute(q_cats)).all()
        pace_rows = (await session.execute(q_pace)).all()
        budgets = (await session.execute(q_budgets)).all()

    flows: dict[str, dict[str, int]] = {}
    for month, tx_type, total in flow_rows:
        bucket = flows.setdefault(_month_key(month), {"income": 0, "expense": 0})
        bucket[tx_type] += int(-total if tx_type == "expense" else total)

    category_series: dict[tuple[UUID, str], dict[str, int]] = {}
    for month, category_id, name, total in category_rows:
        series = category_series.setdefault((category_id, name), {})
        series[_month_key(month)] = series.get(_month_key(month), 0) + int(-total)

    spent_by_category = {cid: int(-total) for cid, total in pace_rows if cid is not None}
    spent_so_far = sum(int(-total) for _cid, total in pace_rows)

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
                "forecast": round(recent_avg),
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

    ai_ok = client.is_ai_allowed(privacy_ctx)
    with ai_execution_scope(user_id, "insights"):
        narrative = await _narrative(
            history,
            forecast_amount,
            method,
            projected_total,
            spent_so_far,
            budget_alerts,
            per_category,
            privacy_ctx=privacy_ctx,
        )

    payload = {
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
        "aiAvailable": ai_ok,
    }
    app_cache.set(cache_key, payload, ttl_seconds=300.0)
    return payload


async def _narrative(
    history: list[dict],
    forecast_amount: float,
    method: str,
    projected_total: int,
    spent_so_far: int,
    budget_alerts: list[dict],
    per_category: list[dict],
    *,
    privacy_ctx: UserAiPrivacyContext | None = None,
) -> str:
    ctx = privacy_ctx or UserAiPrivacyContext()
    cur = ctx.currency

    def category_line(item: dict) -> str:
        cname = wrap_untrusted("category", item["name"], redact=ctx.redact_pii, max_len=80)
        return f"{cname}: forecast {_fmt(item['forecast'], cur)} (trend {item['trend']})"

    # Every single figure is formatted in major units with explicit currency — ZERO LLM math.
    formatted_history = [(h["month"], _fmt(h["expense"], cur)) for h in history]
    facts = "\n".join(
        [
            f"Currency: {cur}",
            f"Monthly expense history (major units): {formatted_history}",
            f"Next-month expense forecast: {_fmt(forecast_amount, cur)} (method {method})",
            (
                f"This month so far: {_fmt(spent_so_far, cur)}; "
                f"full-month pace projection: {_fmt(projected_total, cur)}"
            ),
            "Category trends: " + ("; ".join(category_line(c) for c in per_category) or "none"),
            "Budget alerts: "
            + (
                "; ".join(
                    f"{wrap_untrusted('budget', a['name'], redact=ctx.redact_pii, max_len=80)} "
                    f"projected {_fmt(a['projectedSpend'], cur)} vs budget {_fmt(a['budgetAmount'], cur)}"
                    for a in budget_alerts
                )
                or "none"
            ),
        ]
    )
    if client.is_ai_allowed(ctx) and method != "insufficient-history":
        system_prompt = (
            "Write a 2-3 sentence actionable expense-forecast summary for the user's "
            f"finance dashboard. {SYSTEM_INJECTION_GUARD}\n"
            "Use ONLY the pre-formatted figures provided — NEVER compute, divide, or "
            "invent numbers. Mention category trends and any budget on pace to be exceeded. "
            "Respond with plain prose only."
        )
        ck = content_cache_key("forecast_narrative_v2", {"cur": cur, "facts": facts})
        try:
            generated = await client.chat_text(
                [
                    {"role": "system", "content": system_prompt},
                    {"role": "user", "content": facts},
                ],
                temperature=0.35,
                max_tokens=250,
                timeout=15.0,
                cache_key=ck,
                cache_ttl=900.0,
            )
            if not has_ungrounded_financial_numbers(generated, facts):
                return generated
        except (AIUnavailableError, AIResponseError):
            pass

    if method == "insufficient-history":
        parts = [
            "Not enough expense history to forecast yet — keep logging "
            "transactions and the projection will appear here."
        ]
    else:
        parts = [
            f"Next month is forecast at {_fmt(forecast_amount, cur)} based on your "
            f"{method.replace('-', ' ')} history."
        ]
    if per_category:
        top = per_category[0]
        parts.append(f"{top['name']} is your largest category (trending {top['trend']}).")
    if budget_alerts:
        parts.append(
            f"On current pace you may exceed {budget_alerts[0]['name']}'s budget by "
            f"{_fmt(budget_alerts[0]['overBy'], cur)}."
        )
    return " ".join(parts)
