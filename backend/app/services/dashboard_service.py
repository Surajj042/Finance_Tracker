"""Dashboard service — parity ports of dashboard-aggregates.ts, layout-actions.ts,
and the parallel fetch in dashboard/page.tsx, unified into one round trip.

Latency model (live-measured 2026-11-22, ~150-170ms RTT to Supabase Tokyo):
sequential queries multiply the network RTT, so every read here fans out over
the warm pool via core.database.read_parallel, and the combined payload is
TTL-cached (dashboard:{user_id}) with invalidation on every mutation that can
change it.
"""

import json
from datetime import UTC, datetime, timedelta
from uuid import UUID

from sqlalchemy import select, text
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.cache import app_cache
from app.core.database import SessionLocal, read_parallel
from app.models import (
    DashboardLayout,
    PortfolioHolding,
    Profile,
    SavingsGoal,
    Transaction,
)
from app.services import account_service, category_service, preset_service
from app.utils.dates import resolve_timezone, user_today
from app.utils.naive import utcnow

MonthlyFlow = dict  # {year, month (0-11), incomeCents, expenseCents}
DailyFlow = dict  # {date: YYYY-MM-DD, incomeCents, expenseCents}

DASHBOARD_TTL_SECONDS = 60


def _profile_tz_task(user_id: UUID):
    async def run(session: AsyncSession):
        return (
            await session.execute(select(Profile.timezone).where(Profile.id == user_id))
        ).scalar_one_or_none()

    return run


def _aggregate_tasks(user_id: UUID) -> list:
    """The 4 independent dashboard aggregate queries as read_parallel tasks.

    Exposed separately so get_dashboard_data can run them in the SAME fan-out
    as the entity reads (nested fan-outs would double the simultaneous
    connection count against the pooler's client cap)."""
    now = utcnow()
    # Columns are timestamp-without-tz — bind naive UTC values only.
    # Cover ~13 months (+1d margin for UTC+14h offsets) so client widgets can re-bucket across custom cycles.
    daily_start = datetime(now.year, now.month, now.day) - timedelta(days=401)

    tz_cte = (
        "WITH tz_ctx AS ("
        "SELECT COALESCE(NULLIF((SELECT timezone FROM profiles WHERE id = :uid), ''), 'UTC') AS tz"
        ") "
    )
    local_date = "(date AT TIME ZONE 'UTC') AT TIME ZONE tz_ctx.tz"
    local_t_date = "(t.date AT TIME ZONE 'UTC') AT TIME ZONE tz_ctx.tz"

    exclude = "type IN ('income', 'expense') AND transfer_group_id IS NULL"
    flow_select = (
        "COALESCE(SUM(CASE WHEN type = 'income' THEN ABS(amount) ELSE 0 END), 0)::bigint AS income, "
        "COALESCE(SUM(CASE WHEN type = 'expense' THEN ABS(amount) ELSE 0 END), 0)::bigint AS expense"
    )

    def monthly_task():
        async def run(session: AsyncSession):
            return (
                await session.execute(
                    text(
                        f"{tz_cte}"
                        f"SELECT EXTRACT(YEAR FROM {local_date})::int AS year, "
                        f"EXTRACT(MONTH FROM {local_date})::int - 1 AS month, "
                        f"account_id::text AS account_id, "
                        f"category_id::text AS category_id, "
                        f"{flow_select} "
                        f"FROM transactions, tz_ctx WHERE user_id = :uid AND {exclude} "
                        f"GROUP BY 1, 2, 3, 4 ORDER BY 1, 2"
                    ),
                    {"uid": str(user_id)},
                )
            ).all()

        return run

    def investment_task():
        async def run(session: AsyncSession):
            return (
                await session.execute(
                    text(
                        f"{tz_cte}"
                        f"SELECT EXTRACT(YEAR FROM {local_t_date})::int AS year, "
                        f"EXTRACT(MONTH FROM {local_t_date})::int - 1 AS month, "
                        "COALESCE(SUM(CASE WHEN t.type = 'income' THEN ABS(t.amount) "
                        "ELSE 0 END), 0)::bigint AS income, "
                        "COALESCE(SUM(CASE WHEN t.type = 'expense' THEN ABS(t.amount) "
                        "ELSE 0 END), 0)::bigint AS expense "
                        "FROM transactions t JOIN accounts a ON a.id = t.account_id, tz_ctx "
                        "WHERE t.user_id = :uid AND LOWER(a.type) IN ('investment', 'savings') "
                        "AND t.type IN ('income', 'expense') AND t.transfer_group_id IS NULL "
                        "GROUP BY 1, 2 ORDER BY 1, 2"
                    ),
                    {"uid": str(user_id)},
                )
            ).all()

        return run

    def daily_task():
        async def run(session: AsyncSession):
            return (
                await session.execute(
                    text(
                        f"{tz_cte}"
                        f"SELECT to_char({local_date}, 'YYYY-MM-DD') AS day, "
                        f"account_id::text AS account_id, "
                        f"category_id::text AS category_id, "
                        f"{flow_select} "
                        f"FROM transactions, tz_ctx WHERE user_id = :uid AND date >= :start AND {exclude} "
                        f"GROUP BY 1, 2, 3 ORDER BY 1"
                    ),
                    {"uid": str(user_id), "start": daily_start},
                )
            ).all()

        return run

    def earliest_task():
        async def run(session: AsyncSession):
            return (
                await session.execute(
                    text(
                        "SELECT account_id::text AS account_id, MIN(date) AS earliest "
                        "FROM transactions WHERE user_id = :uid GROUP BY account_id"
                    ),
                    {"uid": str(user_id)},
                )
            ).all()

        return run

    return [monthly_task(), investment_task(), daily_task(), earliest_task()]


def _compose_aggregates(
    monthly_rows,
    investment_rows,
    daily_rows,
    earliest,
    timezone: str | None = None,
) -> dict:
    def to_monthly(rows) -> list[MonthlyFlow]:
        return [
            {
                "year": int(r.year),
                "month": int(r.month),
                "incomeCents": int(r.income),
                "expenseCents": int(r.expense),
            }
            for r in rows
        ]

    tz_name, _ = resolve_timezone(timezone)
    daily_window_start = (
        user_today(tz_name, utcnow().replace(tzinfo=UTC)) - timedelta(days=400)
    ).strftime("%Y-%m-%d")

    monthly_totals: dict[tuple[int, int], tuple[int, int]] = {}
    monthly_breakdowns = []
    for r in monthly_rows:
        y, m = int(r.year), int(r.month)
        inc, exp = int(r.income), int(r.expense)
        cur_i, cur_e = monthly_totals.get((y, m), (0, 0))
        monthly_totals[(y, m)] = (cur_i + inc, cur_e + exp)
        monthly_breakdowns.append(
            {
                "year": y,
                "month": m,
                "accountId": r.account_id,
                "categoryId": r.category_id,
                "incomeCents": inc,
                "expenseCents": exp,
            }
        )

    daily_totals: dict[str, tuple[int, int]] = {}
    daily_breakdowns = []
    for r in daily_rows:
        day = r.day
        if day < daily_window_start:
            continue
        inc, exp = int(r.income), int(r.expense)
        cur_i, cur_e = daily_totals.get(day, (0, 0))
        daily_totals[day] = (cur_i + inc, cur_e + exp)
        daily_breakdowns.append(
            {
                "date": day,
                "accountId": r.account_id,
                "categoryId": r.category_id,
                "incomeCents": inc,
                "expenseCents": exp,
            }
        )

    if isinstance(earliest, list | tuple):
        dts = [r.earliest for r in earliest if getattr(r, "earliest", None) is not None]
        overall_earliest = min(dts) if dts else None
        account_earliest = {
            str(r.account_id): r.earliest.replace(tzinfo=UTC).isoformat()
            for r in earliest
            if getattr(r, "earliest", None) is not None and getattr(r, "account_id", None)
        }
    else:
        overall_earliest = earliest
        account_earliest = {}

    return {
        "monthlyFlows": [
            {"year": y, "month": m, "incomeCents": inc, "expenseCents": exp}
            for (y, m), (inc, exp) in sorted(monthly_totals.items())
        ],
        "investmentFlows": to_monthly(investment_rows),
        "dailyFlows": [
            {"date": day, "incomeCents": inc, "expenseCents": exp}
            for day, (inc, exp) in sorted(daily_totals.items())
        ],
        "monthlyBreakdowns": monthly_breakdowns,
        "dailyBreakdowns": daily_breakdowns,
        "accountEarliestDates": account_earliest,
        "dailyWindowStart": daily_window_start,
        "earliestTransactionDate": (
            overall_earliest.replace(tzinfo=UTC).isoformat() if overall_earliest else None
        ),
    }


async def get_dashboard_aggregates(user_id: UUID) -> dict:
    """Parity port of getDashboardAggregates — aggregate queries fanned out concurrently."""
    rows = await read_parallel([*_aggregate_tasks(user_id), _profile_tz_task(user_id)])
    monthly_rows, investment_rows, daily_rows, earliest = rows[:4]
    tz = rows[4] if len(rows) > 4 else None
    return _compose_aggregates(monthly_rows, investment_rows, daily_rows, earliest, timezone=tz)


# ---------- Combined dashboard payload (one round trip for the RSC page) ----------

def _dashboard_cache_key(user_id: UUID) -> str:
    return f"dashboard:{user_id}"


async def get_dashboard_data(
    user_id: UUID,
    email: str | None = None,
    metadata: dict | None = None,
    transaction_limit: int = 150,
) -> dict:
    """Everything dashboard/page.tsx fetched with 8 parallel queries — one
    endpoint whose reads all fan out concurrently, with a short TTL cache for
    repeat navigations. Invalidation: every ledger/account/category/goal/layout/
    holdings mutation drops `dashboard:{user_id}`."""
    cached = app_cache.get(_dashboard_cache_key(user_id))
    if cached is not None:
        return cached

    # 7 entity reads + 4 aggregate reads in ONE flat fan-out (11 concurrent
    # sessions peak — sized to stay inside the pooler's 15-client cap).
    results = await read_parallel(
        [
            lambda session: account_service.list_accounts(session, user_id),
            lambda session: category_service.list_categories(session, user_id),
            lambda session: _list_transactions(session, user_id, transaction_limit),
            lambda session: _list_goals(session, user_id),
            lambda session: _get_profile(session, user_id),
            lambda session: _get_layouts(session, user_id),
            lambda session: _list_holdings(session, user_id),
            lambda session: preset_service.list_presets(session, user_id),
            *_aggregate_tasks(user_id),
        ]
    )
    accounts, categories, transactions, goals, profile, layouts, holdings, presets = results[:8]
    layout, layout_tablet, layout_mobile = layouts
    aggregates = _compose_aggregates(
        *results[8:], timezone=getattr(profile, "timezone", None)
    )

    if not category_service.has_all_required_types(categories):
        # Brand-new user or missing a required category type (e.g. transfer):
        # seed on a transactional session (autocommit sessions never run writes).
        async with SessionLocal() as session:
            categories = await category_service.ensure_default_categories(
                session, user_id, email, metadata
            )
            accounts = await account_service.list_accounts(session, user_id)

    payload = {
        "accounts": accounts,
        "categories": categories,
        "transactions": transactions,
        "goals": goals,
        "profile": profile,
        "layout": layout,
        "layoutTablet": layout_tablet,
        "layoutMobile": layout_mobile,
        "holdings": holdings,
        "aggregates": aggregates,
        "presets": presets,
    }
    from app.schemas.planning import DashboardDataOut

    serialized = DashboardDataOut.model_validate(payload).model_dump(mode="json", by_alias=True)
    app_cache.set(_dashboard_cache_key(user_id), serialized, ttl_seconds=DASHBOARD_TTL_SECONDS)
    return serialized


# ---------- Internal one-query reads (each runs on its own pooled session) ----------

async def _list_transactions(session: AsyncSession, user_id: UUID, limit: int) -> list:
    return list(
        (
            await session.execute(
                select(Transaction)
                .where(Transaction.user_id == user_id)
                .order_by(Transaction.date.desc())
                .limit(limit)
            )
        )
        .scalars()
        .all()
    )


async def _list_goals(session: AsyncSession, user_id: UUID) -> list:
    return list(
        (await session.execute(select(SavingsGoal).where(SavingsGoal.user_id == user_id)))
        .scalars()
        .all()
    )


async def _get_profile(session: AsyncSession, user_id: UUID):
    return (
        await session.execute(select(Profile).where(Profile.id == user_id))
    ).scalar_one_or_none()


async def _list_holdings(session: AsyncSession, user_id: UUID) -> list:
    return list(
        (
            await session.execute(
                select(PortfolioHolding).where(PortfolioHolding.user_id == user_id)
            )
        )
        .scalars()
        .all()
    )


async def _get_layout(session: AsyncSession, user_id: UUID) -> dict | None:
    """Desktop/legacy layout view (kept for the aggregated payload's `layout`)."""
    return await get_layout(session, user_id)


async def _get_layouts(
    session: AsyncSession, user_id: UUID
) -> tuple[dict | None, dict | None, dict | None]:
    """(desktop, tablet, mobile) layouts for the aggregated dashboard payload."""
    rows = (
        (
            await session.execute(
                select(DashboardLayout).where(DashboardLayout.user_id == user_id)
            )
        )
        .scalars()
        .all()
    )
    if not rows:
        return None, None, None
    try:
        blob = json.loads(rows[0].layout)
    except (ValueError, TypeError):
        return None, None, None
    return _resolve_device_layouts(blob)


def _resolve_device_layouts(blob: object) -> tuple[dict | None, dict | None, dict | None]:
    """(desktop, tablet, mobile) from a stored layout blob."""
    if not isinstance(blob, dict):
        return None, None, None
    devices = blob.get("devices")
    if isinstance(devices, dict):
        desktop = devices.get("desktop")
        if desktop is None and ("widgets" in blob or "items" in blob):
            desktop = blob
        tablet = devices.get("tablet")
        mobile = devices.get("mobile")
        return desktop, tablet, mobile
    return blob, None, None


async def get_layout(session: AsyncSession, user_id: UUID, device: str | None = None) -> dict | None:
    """Device-aware layout read. device=None returns the legacy/desktop view."""
    rows = (
        (
            await session.execute(
                select(DashboardLayout).where(DashboardLayout.user_id == user_id)
            )
        )
        .scalars()
        .all()
    )
    if not rows:
        return None
    try:
        blob = json.loads(rows[0].layout)
    except (ValueError, TypeError):
        return None
    desktop, tablet, mobile = _resolve_device_layouts(blob)
    if device == "mobile":
        return mobile
    if device == "tablet":
        return tablet
    return desktop


async def save_layout(session: AsyncSession, user_id: UUID, layout: dict, device: str | None = None) -> None:
    """Persist a layout per device ('desktop' | 'tablet' | 'mobile')."""
    key = device if device in ("desktop", "tablet", "mobile") else "desktop"
    async with session.begin():
        existing = (
            (
                await session.execute(
                    select(DashboardLayout).where(DashboardLayout.user_id == user_id)
                )
            )
            .scalars()
            .all()
        )
        blob = None
        if existing:
            try:
                blob = json.loads(existing[0].layout)
            except (ValueError, TypeError):
                blob = None
        desktop, tablet, mobile = _resolve_device_layouts(blob)
        if key == "desktop":
            desktop = layout
        elif key == "tablet":
            tablet = layout
        else:
            mobile = layout

        store: dict = {"devices": {"desktop": desktop, "tablet": tablet, "mobile": mobile}}
        if isinstance(desktop, dict) and "widgets" in desktop:
            store["widgets"] = desktop.get("widgets", [])

        if existing:
            existing[0].layout = json.dumps(store)
            existing[0].updated_at = utcnow()
        else:
            session.add(DashboardLayout(user_id=user_id, layout=json.dumps(store)))
    app_cache.invalidate(_dashboard_cache_key(user_id))


async def reset_layout(session: AsyncSession, user_id: UUID) -> None:
    from sqlalchemy import delete as sa_delete

    async with session.begin():
        await session.execute(
            sa_delete(DashboardLayout).where(DashboardLayout.user_id == user_id)
        )
    app_cache.invalidate(_dashboard_cache_key(user_id))
