"""Reports service — parity port of the computation in reports/page.tsx:
12-month trailing buckets, backward net-worth reconstruction, category rankings,
key metrics, and insights. All accumulation in integer minor units."""

from datetime import datetime
from uuid import UUID

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.database import read_parallel
from app.models import Account, Category, Transaction
from app.utils.jscompat import js_round
from app.utils.naive import utcnow

_MONTH_NAMES = [
    "Jan", "Feb", "Mar", "Apr", "May", "Jun",
    "Jul", "Aug", "Sep", "Oct", "Nov", "Dec",
]


async def get_report(user_id: UUID) -> dict:
    now = utcnow()
    # 12-month window start (11 months back from the current month's 1st).
    start_year, start_month = now.year, now.month - 11
    if start_month < 1:
        start_year -= 1
        start_month += 12
    report_start = datetime(start_year, start_month, 1)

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
            return (
                await session.execute(
                    select(
                        Transaction.id,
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

        return run

    def categories_task():
        async def run(session: AsyncSession):
            return (
                await session.execute(
                    select(Category.id, Category.name).where(Category.user_id == user_id)
                )
            ).all()

        return run

    accounts, transactions, category_rows = await read_parallel(
        [accounts_task(), transactions_task(), categories_task()]
    )
    categories: dict[UUID, str] = dict(category_rows)

    # Current net worth in minor units (exclude archived accounts)
    current_net_worth_minor = sum(a.balance for a in accounts if not a.is_archived)

    # Month buckets for the trailing 12 months
    months: list[dict] = []
    for i in range(11, -1, -1):
        year, month = now.year, now.month - i
        while month < 1:
            month += 12
            year -= 1
        months.append(
            {
                "year": year,
                "month0": month - 1,
                "monthName": _MONTH_NAMES[month - 1],
                "incomeMinor": 0,
                "expenseMinor": 0,
            }
        )
    bucket_by_key = {(m["year"], m["month0"]): m for m in months}

    for row in transactions:
        if row.type == "transfer" or row.transfer_group_id:
            continue
        bucket = bucket_by_key.get((row.date.year, row.date.month - 1))
        if not bucket:
            continue
        if row.type == "income":
            bucket["incomeMinor"] += row.amount
        elif row.type == "expense":
            bucket["expenseMinor"] += abs(row.amount)

    # Backward net-worth reconstruction (integer minor units throughout)
    running_minor = current_net_worth_minor
    for bucket in reversed(months):
        bucket["income"] = bucket["incomeMinor"] / 100
        bucket["expense"] = bucket["expenseMinor"] / 100
        bucket["netWorth"] = running_minor / 100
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

    # Category rankings over the trailing 12 months (future-dated excluded)
    category_totals: dict[str, int] = {}
    total_expense_minor = 0
    for row in transactions:
        if row.type != "expense" or not row.category_id:
            continue
        if row.date < report_start or row.date > now:
            continue
        cat_name = categories.get(row.category_id)
        if not cat_name:
            continue
        amount = abs(row.amount)
        category_totals[cat_name] = category_totals.get(cat_name, 0) + amount
        total_expense_minor += amount

    category_rankings = sorted(
        (
            {
                "category": name,
                "amount": amount / 100,
                "percentage": (amount / total_expense_minor) * 100
                if total_expense_minor > 0
                else 0,
                "trend": "0%",
            }
            for name, amount in category_totals.items()
        ),
        key=lambda item: -item["amount"],
    )[:6]

    current = months[11]
    last = months[10] if len(months) > 10 else {
        "income": 0, "expense": 0, "netWorth": 0, "savingsRate": 0,
        "incomeMinor": 0, "expenseMinor": 0,
    }

    net_income_minor = current["incomeMinor"] - current["expenseMinor"]
    last_net_minor = last["incomeMinor"] - last["expenseMinor"]
    net_income = net_income_minor / 100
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

    avg_minor = js_round(sum(m["expenseMinor"] for m in months) / 12)
    avg_spending = avg_minor / 100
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

    insights: list[dict] = []
    if expense_trend < 0:
        insights.append({
            "text": f"Your spending decreased {abs(expense_trend):.1f}% this month.",
            "positive": True,
        })
    elif expense_trend > 0:
        insights.append({
            "text": f"Your spending increased {expense_trend:.1f}% this month.",
            "positive": False,
        })
    if current["savingsRate"] > 20:
        insights.append({
            "text": f"You saved a healthy {current['savingsRate']:.1f}% of your income this month.",
            "positive": True,
        })
    if avg_spending_trend > 10:
        insights.append({
            "text": (
                f"Your expenses are trending {avg_spending_trend:.1f}% higher than "
                "your 12-month average."
            ),
            "positive": False,
        })
    elif avg_spending_trend < -10:
        insights.append({
            "text": (
                f"Great job! Your expenses are {abs(avg_spending_trend):.1f}% below "
                "your 12-month average."
            ),
            "positive": True,
        })
    if not insights:
        insights.append({"text": "You're on track with your finances.", "positive": True})

    yearly_data = [
        {
            "month": m["monthName"],
            "year": m["year"],
            "period": f"{m['monthName']} {m['year']}",
            "income": m["income"],
            "expense": m["expense"],
            "netSavings": round(m["income"] - m["expense"], 2),
            "netWorth": m["netWorth"],
            "savingsRate": m["savingsRate"],
        }
        for m in months
    ]

    return {
        "yearlyData": yearly_data,
        "categoryRankings": category_rankings,
        "insights": insights[:3],
        "keyMetrics": key_metrics,
    }
