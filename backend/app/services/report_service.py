"""Reports service — 12-cycle trailing buckets (defaulting to calendar months),
backward net-worth reconstruction, category rankings, key metrics, and insights.
All accumulation in integer minor units."""

from datetime import datetime, timedelta
from uuid import UUID

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.database import read_parallel
from app.models import Account, Category, Profile, Transaction
from app.services.fx_service import FxTable, fx_rates_task
from app.services.iou_service import get_split_offsets_by_tx
from app.utils.dates import (
    get_previous_cycles,
    parse_budget_cycle_config,
    resolve_timezone,
    unpack_profile_row,
    user_today,
    utc_to_local_date,
)
from app.utils.jscompat import js_round
from app.utils.money import get_currency_minor_scale, signed_account_balance
from app.utils.naive import utcnow


async def get_report(user_id: UUID) -> dict:
    now = utcnow()
    # Fetch ~14 months so trailing 12 custom cycles (even startDay=31 + weekend shift)
    # never miss boundary transactions.
    report_start = datetime(now.year, now.month, now.day) - timedelta(days=410)

    def accounts_task():
        async def run(session: AsyncSession):
            return (
                (await session.execute(select(Account).where(Account.user_id == user_id)))
                .scalars()
                .all()
            )

        return run

    def transactions_task():
        async def run(session: AsyncSession):
            txs = (
                await session.execute(
                    select(
                        Transaction.id,
                        Transaction.account_id,
                        Transaction.amount,
                        Transaction.type,
                        Transaction.date,
                        Transaction.category_id,
                        Transaction.transfer_group_id,
                    )
                    .where(Transaction.user_id == user_id, Transaction.date >= report_start)
                    .order_by(Transaction.date.desc())
                )
            ).all()
            split_offsets = await get_split_offsets_by_tx(session, user_id)
            return (txs, split_offsets)

        return run

    def categories_task():
        async def run(session: AsyncSession):
            return (
                await session.execute(
                    select(Category.id, Category.name).where(Category.user_id == user_id)
                )
            ).all()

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

    results = await read_parallel(
        [accounts_task(), transactions_task(), categories_task(), profile_prefs_task()]
    )
    accounts, tx_payload, category_rows = results[0], results[1], results[2]
    transactions, split_offsets = (
        tx_payload if isinstance(tx_payload, tuple) else (tx_payload, {})
    )
    profile_row = results[3] if len(results) > 3 else None
    profile_prefs, raw_tz = unpack_profile_row(profile_row)
    base_cur = (
        profile_row[2]
        if (profile_row is not None and not isinstance(profile_row, dict) and len(profile_row) > 2)
        else None
    )
    base_cur = (base_cur or "NPR").strip().upper()
    tz_name, _ = resolve_timezone(raw_tz)
    cycle_cfg = parse_budget_cycle_config(profile_prefs)

    categories: dict[UUID, str] = dict(category_rows)
    acc_currency = {
        a.id: (getattr(a, "currency", None) or base_cur).strip().upper()
        for a in accounts
    }
    has_foreign_currency = any(c != base_cur for c in acc_currency.values())
    if has_foreign_currency:
        [fx_rows] = await read_parallel([fx_rates_task()])
        fx_table = FxTable(fx_rows)
    else:
        fx_table = FxTable()
    scale = get_currency_minor_scale(base_cur)

    # Current net worth in base minor units (spot FX rate for multi-currency accounts)
    current_net_worth_minor = 0
    for a in accounts:
        if a.is_archived:
            continue
        bal = signed_account_balance(a.type, a.balance)
        src_cur = acc_currency.get(a.id, base_cur)
        if src_cur != base_cur:
            conv = fx_table.convert_minor(bal, src_cur, base_cur, on_date=None)
            if conv is None:
                continue
            bal = conv
        current_net_worth_minor += bal

    today_d = user_today(tz_name, now)
    # Build 12 chronological cycle buckets ending at current cycle
    raw_cycles = get_previous_cycles(12, cycle_cfg, today_d)
    cycles: list[dict] = [
        {
            "start": c["start"],
            "end": c["end"],
            "startStr": c["startStr"],
            "endStr": c["endStr"],
            "year": c["anchorYear"],
            "monthName": c["shortLabel"],
            "periodLabel": (
                c["rangeLabel"]
                if cycle_cfg.is_custom
                else f"{c['shortLabel']} {c['anchorYear']}"
            ),
            "label": c["label"],
            "incomeMinor": 0,
            "expenseMinor": 0,
        }
        for c in raw_cycles
    ]

    window_start_date = cycles[0]["start"]

    for row in transactions:
        if row.type not in ("income", "expense") or row.transfer_group_id:
            continue
        tx_d = utc_to_local_date(row.date, tz_name)
        bucket = None
        for c in cycles:
            if c["start"] <= tx_d <= c["end"]:
                bucket = c
                break
        if not bucket:
            continue
        src_cur = acc_currency.get(getattr(row, "account_id", None), base_cur)
        offset_minor = split_offsets.get(getattr(row, "id", None), 0) if row.type == "expense" else 0
        raw_amt = row.amount if row.type == "income" else max(0, abs(row.amount) - offset_minor)
        if src_cur != base_cur:
            conv = fx_table.convert_minor(raw_amt, src_cur, base_cur, on_date=tx_d)
            if conv is None:
                continue
            amt = conv
        else:
            amt = raw_amt
        if row.type == "income":
            bucket["incomeMinor"] += amt
        elif row.type == "expense":
            bucket["expenseMinor"] += abs(amt)

    # Backward net-worth reconstruction (integer minor units throughout)
    running_minor = current_net_worth_minor
    for bucket in reversed(cycles):
        bucket["income"] = bucket["incomeMinor"] / scale
        bucket["expense"] = bucket["expenseMinor"] / scale
        bucket["netWorth"] = running_minor / scale
        cash_flow = bucket["incomeMinor"] - bucket["expenseMinor"]
        running_minor -= cash_flow
        bucket["savingsRate"] = (
            max(
                0,
                min(
                    100,
                    js_round(
                        ((bucket["incomeMinor"] - bucket["expenseMinor"])
                         / bucket["incomeMinor"]) * 1000
                    ) / 10,
                ),
            )
            if bucket["incomeMinor"] > 0
            else 0
        )

    # Category rankings over the trailing 12 cycles (future-dated excluded)
    category_totals: dict[str, int] = {}
    total_expense_minor = 0
    for row in transactions:
        if row.type != "expense" or row.transfer_group_id or not row.category_id:
            continue
        tx_d = utc_to_local_date(row.date, tz_name)
        if tx_d < window_start_date or tx_d > today_d:
            continue
        cat_name = categories.get(row.category_id)
        if not cat_name:
            continue
        src_cur = acc_currency.get(getattr(row, "account_id", None), base_cur)
        raw_amt = max(0, abs(row.amount) - split_offsets.get(getattr(row, "id", None), 0))
        if src_cur != base_cur:
            conv = fx_table.convert_minor(raw_amt, src_cur, base_cur, on_date=tx_d)
            if conv is None:
                continue
            amount = abs(conv)
        else:
            amount = raw_amt
        category_totals[cat_name] = category_totals.get(cat_name, 0) + amount
        total_expense_minor += amount

    category_rankings = sorted(
        (
            {
                "category": name,
                "amount": amount / scale,
                "percentage": (amount / total_expense_minor) * 100
                if total_expense_minor > 0
                else 0,
                "trend": "0%",
            }
            for name, amount in category_totals.items()
        ),
        key=lambda item: -item["amount"],
    )[:6]

    current = cycles[11]
    last = cycles[10] if len(cycles) > 10 else {
        "income": 0, "expense": 0, "netWorth": 0, "savingsRate": 0,
        "incomeMinor": 0, "expenseMinor": 0,
    }

    net_income_minor = current["incomeMinor"] - current["expenseMinor"]
    last_net_minor = last["incomeMinor"] - last["expenseMinor"]
    net_income = net_income_minor / scale
    net_income_trend = (
        ((net_income_minor - last_net_minor) / abs(last_net_minor)) * 100
        if last_net_minor != 0
        else 0
    )
    expense_trend = (
        ((current["expenseMinor"] - last["expenseMinor"]) / last["expenseMinor"]) * 100
        if last["expenseMinor"] != 0
        else 0
    )
    savings_rate_trend = current["savingsRate"] - last["savingsRate"]

    avg_minor = js_round(sum(m["expenseMinor"] for m in cycles) / 12)
    avg_spending = avg_minor / scale
    avg_spending_trend = (
        ((current["expenseMinor"] - avg_minor) / avg_minor) * 100 if avg_minor > 0 else 0
    )

    nw_change = round(current["netWorth"] - last["netWorth"], 2)
    nw_trend = (nw_change / abs(last["netWorth"])) * 100 if last["netWorth"] != 0 else 0

    key_metrics = {
        "netIncome": net_income,
        "netIncomeTrend": net_income_trend,
        "totalSpending": current["expense"],
        "expenseTrend": expense_trend,
        "savingsRate": current["savingsRate"],
        "savingsRateTrend": savings_rate_trend,
        "avgSpending": avg_spending,
        "avgSpendingTrend": avg_spending_trend,
        "nwChange": nw_change,
        "nwTrend": nw_trend,
    }

    unit = "cycle" if cycle_cfg.is_custom else "month"
    insights: list[dict] = []
    if expense_trend < 0:
        insights.append({
            "text": f"Your spending decreased {abs(expense_trend):.1f}% this {unit}.",
            "positive": True,
        })
    elif expense_trend > 0:
        insights.append({
            "text": f"Your spending increased {expense_trend:.1f}% this {unit}.",
            "positive": False,
        })
    if current["savingsRate"] > 20:
        insights.append({
            "text": f"You saved a healthy {current['savingsRate']:.1f}% of your income this {unit}.",
            "positive": True,
        })
    if avg_spending_trend > 10:
        insights.append({
            "text": (
                f"Your expenses are trending {avg_spending_trend:.1f}% higher than "
                f"your 12-{unit} average."
            ),
            "positive": False,
        })
    elif avg_spending_trend < -10:
        insights.append({
            "text": (
                f"Great job! Your expenses are {abs(avg_spending_trend):.1f}% below "
                f"your 12-{unit} average."
            ),
            "positive": True,
        })
    if not insights:
        insights.append({"text": "You're on track with your finances.", "positive": True})

    yearly_data = [
        {
            "month": m["monthName"],
            "year": m["year"],
            "period": m["periodLabel"],
            "income": m["income"],
            "expense": m["expense"],
            "netSavings": round(m["income"] - m["expense"], 2),
            "netWorth": m["netWorth"],
            "savingsRate": m["savingsRate"],
            **({"cycleStart": m["startStr"], "cycleEnd": m["endStr"]} if cycle_cfg.is_custom else {}),
        }
        for m in cycles
    ]

    return {
        "yearlyData": yearly_data,
        "categoryRankings": category_rankings,
        "insights": insights[:3],
        "keyMetrics": key_metrics,
        "isCustomCycle": cycle_cfg.is_custom,
        "cycleStartDay": cycle_cfg.cycle_start_day,
        "activeCycleLabel": current["label"],
    }
