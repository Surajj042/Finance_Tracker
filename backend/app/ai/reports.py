"""Feature 5: automated financial reports.

Exact metrics computed in SQL/Python (income, expenses, net savings, savings
rate, top categories, MoM changes, top merchants); the LLM turns those exact
numbers into an executive narrative. The metrics table in the saved markdown
is rendered deterministically from the computed numbers — a reader never has
to trust the LLM for a figure. Reports persist in ai_reports so viewing and
exporting never re-pays for generation.
"""

import statistics  # noqa: F401 — reserved for deeper stats in future revisions
from datetime import date, datetime, timedelta
from uuid import UUID

from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.ai import client
from app.ai.client import AIResponseError, AIUnavailableError
from app.core.errors import NotFoundError, ValidationError
from app.models import AiReport, Category, Profile, Transaction
from app.schemas.ai import FinancialReport
from app.utils.dates import (
    BudgetCycleConfig,
    get_current_cycle,
    parse_budget_cycle_config,
    shift_cycle,
)
from app.utils.money import calculate_savings_rate

TOP_N = 5


def resolve_period(
    period_type: str,
    start_date: str | None,
    end_date: str | None,
    budget_cycle: BudgetCycleConfig | None = None,
) -> tuple[date, date]:
    """Monthly/quarterly resolve to the LAST COMPLETE period (respecting custom
    budget cycle dates when configured); custom takes explicit YYYY-MM-DD dates."""
    today = date.today()
    if period_type == "monthly":
        if budget_cycle and budget_cycle.is_custom:
            prev_cycle = shift_cycle(
                get_current_cycle(budget_cycle, today), -1, budget_cycle
            )
            return prev_cycle["start"], prev_cycle["end"]
        first_of_current = today.replace(day=1)
        last_month_end = first_of_current - timedelta(days=1)
        return last_month_end.replace(day=1), last_month_end
    if period_type == "quarterly":
        # Step back from the current quarter's first day to the previous quarter.
        quarter = (today.month - 1) // 3
        current_q_start = date(today.year, quarter * 3 + 1, 1)
        prev_q_end = current_q_start - timedelta(days=1)
        prev_q_start_month = prev_q_end.month - 2
        prev_q_start_year = prev_q_end.year
        if prev_q_start_month < 1:
            prev_q_start_month += 12
            prev_q_start_year -= 1
        return date(prev_q_start_year, prev_q_start_month, 1), prev_q_end
    if period_type == "custom":
        if not start_date or not end_date:
            raise ValidationError("Custom reports need start_date and end_date")
        try:
            start = date.fromisoformat(start_date)
            end = date.fromisoformat(end_date)
        except ValueError as exc:
            raise ValidationError("Dates must be YYYY-MM-DD") from exc
        if start >= end:
            raise ValidationError("start_date must be before end_date")
        return start, end
    raise ValidationError("period_type must be monthly, quarterly, or custom")


def _previous_period(start: date, end: date) -> tuple[date, date]:
    span = (end - start).days + 1
    prev_end = start - timedelta(days=1)
    prev_start = prev_end - timedelta(days=span - 1)
    return prev_start, prev_end


async def _period_metrics(
    session: AsyncSession, user_id: UUID, start: date, end: date
) -> dict:
    """All numbers from SQL — sums, counts, rankings, MoM deltas. Naive-UTC
    datetimes per the project convention (timestamp columns are without TZ)."""
    start_dt = datetime(start.year, start.month, start.day)
    end_exclusive = datetime(end.year, end.month, end.day) + timedelta(days=1)

    async def sums(s: datetime, e_exclusive: datetime) -> dict:
        row = (
            await session.execute(
                select(
                    Transaction.type,
                    func.count(),
                    func.sum(Transaction.amount),
                )
                .where(
                    Transaction.user_id == user_id,
                    Transaction.type.in_(["income", "expense"]),
                    Transaction.date >= s,
                    Transaction.date < e_exclusive,
                )
                .group_by(Transaction.type)
            )
        ).all()
        out = {"income": 0, "expense": 0, "incomeCount": 0, "expenseCount": 0}
        for tx_type, count, total in row:
            # SUM(bigint) arrives as Decimal via asyncpg — coerce to int.
            if tx_type == "income":
                out["income"] = int(total)
                out["incomeCount"] = int(count)
            else:
                out["expense"] = int(-total)
                out["expenseCount"] = int(count)
        return out

    current = await sums(start_dt, end_exclusive)
    prev_start, prev_end = _previous_period(start, end)
    previous = await sums(
        datetime(prev_start.year, prev_start.month, prev_start.day),
        datetime(prev_end.year, prev_end.month, prev_end.day) + timedelta(days=1),
    )

    # Expense amounts are stored negative → ASCending sum ranks biggest spend first.
    top_categories = (
        (
            await session.execute(
                select(Category.name, func.sum(Transaction.amount))
                .join(Category, Category.id == Transaction.category_id)
                .where(
                    Transaction.user_id == user_id,
                    Transaction.type == "expense",
                    Transaction.date >= start_dt,
                    Transaction.date < end_exclusive,
                )
                .group_by(Category.name)
                .order_by(func.sum(Transaction.amount).asc())
                .limit(TOP_N)
            )
        ).all()
    )

    top_merchants = (
        (
            await session.execute(
                select(Transaction.merchant, func.sum(Transaction.amount), func.count())
                .where(
                    Transaction.user_id == user_id,
                    Transaction.type == "expense",
                    Transaction.date >= start_dt,
                    Transaction.date < end_exclusive,
                )
                .group_by(Transaction.merchant)
                .order_by(func.sum(Transaction.amount).asc())
                .limit(TOP_N)
            )
        ).all()
    )

    def mom(current_v: int, previous_v: int) -> float | None:
        if previous_v <= 0:
            return None
        return round((current_v - previous_v) / previous_v * 100, 1)

    return {
        "periodStart": start.isoformat(),
        "periodEnd": end.isoformat(),
        "totalIncome": current["income"],
        "totalExpenses": current["expense"],
        "netSavings": current["income"] - current["expense"],
        "savingsRate": calculate_savings_rate(current["income"], current["expense"]),
        "transactionCount": current["incomeCount"] + current["expenseCount"],
        "momIncomeChangePct": mom(current["income"], previous["income"]),
        "momExpenseChangePct": mom(current["expense"], previous["expense"]),
        "topCategories": [
            {"name": name, "amount": int(-total)} for name, total in top_categories if name
        ],
        "topMerchants": [
            {"name": name, "amount": int(-total), "count": int(count)}
            for name, total, count in top_merchants
            if name
        ],
    }


def _metrics_markdown(metrics: dict, currency: str) -> str:
    def money(minor: int) -> str:
        return f"{currency} {minor / 100:,.2f}"

    lines = [
        "## Exact Metrics",
        "",
        "| Metric | Value |",
        "| --- | --- |",
        f"| Period | {metrics['periodStart']} → {metrics['periodEnd']} |",
        f"| Total income | {money(metrics['totalIncome'])} |",
        f"| Total expenses | {money(metrics['totalExpenses'])} |",
        f"| Net savings | {money(metrics['netSavings'])} |",
        f"| Savings rate | {metrics['savingsRate']}% |",
        f"| Transactions | {metrics['transactionCount']} |",
        f"| Income MoM | {fmt_pct(metrics['momIncomeChangePct'])} |",
        f"| Expense MoM | {fmt_pct(metrics['momExpenseChangePct'])} |",
    ]
    if metrics["topCategories"]:
        lines.append("")
        lines.append("### Top categories")
        for c in metrics["topCategories"]:
            lines.append(f"- {c['name']}: {money(c['amount'])}")
    if metrics["topMerchants"]:
        lines.append("")
        lines.append("### Top merchants")
        for m in metrics["topMerchants"]:
            lines.append(f"- {m['name']}: {money(m['amount'])} ({m['count']} transactions)")
    return "\n".join(lines)


def fmt_pct(value: float | None) -> str:
    return "n/a" if value is None else f"{value:+.1f}%"


async def _ai_sections(metrics: dict, currency: str) -> FinancialReport | None:
    if not client.ai_enabled():
        return None
    prompt = (
        "You are a personal-finance report writer. Using ONLY the exact computed "
        "metrics below, produce an executive report. Do not compute, convert, or "
        "invent any number — reference the figures exactly as given. Amounts are "
        f"in minor units (divide by 100 for display, currency {currency}).\n\n"
        f"METRICS JSON:\n{metrics}\n\n"
        "Write: executive_summary (3-4 sentences), key_wins (2-4 bullets), "
        "spending_drivers (2-4 bullets), budget_adherence (1-2 sentences; say what "
        "the data supports — if no budget data exists, say so), and exactly 3 "
        "concrete personalized recommendations tied to the top categories/merchants."
    )
    try:
        return await client.chat_structured(
            [{"role": "user", "content": prompt}], FinancialReport, max_tokens=1200
        )
    except (AIUnavailableError, AIResponseError):
        return None


def _fallback_sections(metrics: dict, currency: str) -> FinancialReport:
    def money(minor: int) -> str:
        return f"{currency} {minor / 100:,.2f}"

    top = metrics["topCategories"][0]["name"] if metrics["topCategories"] else "spending"
    expense_mom = fmt_pct(metrics["momExpenseChangePct"])
    return FinancialReport(
        title=f"Financial Report · {metrics['periodStart']} → {metrics['periodEnd']}",
        executive_summary=(
            f"During {metrics['periodStart']} → {metrics['periodEnd']} you earned "
            f"{money(metrics['totalIncome'])} and spent {money(metrics['totalExpenses'])}, "
            f"netting {money(metrics['netSavings'])} (savings rate {metrics['savingsRate']}%). "
            f"Expense change vs the prior period: {expense_mom}."
        ),
        key_wins=(
            [f"Net savings of {money(metrics['netSavings'])}"]
            if metrics["netSavings"] >= 0
            else ["Connect AI (AI_API_KEY) for richer narrative insights"]
        ),
        spending_drivers=(
            [f"{c['name']}: {money(c['amount'])}" for c in metrics["topCategories"][:3]]
            or ["No categorized expenses in this period"]
        ),
        budget_adherence="Budget-level adherence analysis requires AI configuration.",
        recommendations=[
            f"Review {top} spending — it is your largest category this period.",
            "Set monthly budgets for your top 3 categories to track adherence.",
            "Automate a fixed transfer to savings on payday to protect your savings rate.",
        ],
    )


def compose_markdown(sections: FinancialReport, metrics: dict, currency: str) -> str:
    """Deterministic assembly — narrative sections + the exact metrics table."""
    def bullets(items: list[str]) -> str:
        return "\n".join(f"- {item}" for item in items)

    parts = [
        f"# {sections.title}",
        "",
        "## Executive Summary",
        sections.executive_summary,
        "",
        "## Key Wins",
        bullets(sections.key_wins) or "- —",
        "",
        "## Spending Drivers",
        bullets(sections.spending_drivers) or "- —",
        "",
        "## Budget Adherence",
        sections.budget_adherence or "—",
        "",
        "## Recommendations",
        "\n".join(f"{i}. {rec}" for i, rec in enumerate(sections.recommendations, start=1)),
        "",
        _metrics_markdown(metrics, currency),
        "",
        "_Metrics computed deterministically from your ledger; narrative generated "
        "with AI from those exact figures._",
    ]
    return "\n".join(parts)


async def generate_report(
    session: AsyncSession,
    user_id: UUID,
    period_type: str,
    start_date: str | None = None,
    end_date: str | None = None,
) -> dict:
    profile_prefs = (
        await session.execute(select(Profile.preferences).where(Profile.id == user_id))
    ).scalar_one_or_none()
    cycle_cfg = parse_budget_cycle_config(profile_prefs)
    start, end = resolve_period(period_type, start_date, end_date, budget_cycle=cycle_cfg)
    metrics = await _period_metrics(session, user_id, start, end)

    from app.core.config import get_settings

    currency = "NPR"  # profile-driven currency resolution lives with the frontend prefs
    sections = await _ai_sections(metrics, currency)
    ai_used = sections is not None
    if sections is None:
        sections = _fallback_sections(metrics, currency)
    content = compose_markdown(sections, metrics, currency)

    report = AiReport(
        user_id=user_id,
        title=sections.title,
        period_type=period_type,
        period_start=start,
        period_end=end,
        metrics=metrics,
        content=content,
        model=get_settings().ai_model if ai_used else None,
    )
    session.add(report)
    await session.commit()
    await session.refresh(report)
    return {
        "id": str(report.id),
        "title": report.title,
        "periodType": period_type,
        "periodStart": start.isoformat(),
        "periodEnd": end.isoformat(),
        "createdAt": report.created_at.isoformat() if report.created_at else None,
        "metrics": metrics,
        "content": content,
        "aiGenerated": ai_used,
    }


async def list_reports(session: AsyncSession, user_id: UUID, limit: int = 50) -> list[dict]:
    rows = (
        (
            await session.execute(
                select(
                    AiReport.id,
                    AiReport.title,
                    AiReport.period_type,
                    AiReport.period_start,
                    AiReport.period_end,
                    AiReport.created_at,
                )
                .where(AiReport.user_id == user_id)
                .order_by(AiReport.created_at.desc())
                .limit(limit)
            )
        ).all()
    )
    return [
        {
            "id": str(r[0]),
            "title": r[1],
            "periodType": r[2],
            "periodStart": r[3].isoformat(),
            "periodEnd": r[4].isoformat(),
            "createdAt": r[5].isoformat() if r[5] else None,
        }
        for r in rows
    ]


async def get_report(session: AsyncSession, user_id: UUID, report_id: UUID) -> AiReport:
    report = (
        await session.execute(
            select(AiReport).where(AiReport.id == report_id, AiReport.user_id == user_id)
        )
    ).scalar_one_or_none()
    if not report:
        raise NotFoundError("Report not found")
    return report


def report_to_pdf(title: str, markdown: str) -> bytes:
    """Plain-text PDF via fpdf2 — markdown markers stripped, sections kept.
    Core Helvetica is latin-1 only (transliterated below); every multi_cell
    resets x to the left margin explicitly (fpdf2 defaults advance it right,
    which would give the next full-width cell zero width)."""
    from fpdf import FPDF

    def cell(text: str, height: float, style: str = "") -> None:
        pdf.multi_cell(0, height, text, new_x="LMARGIN", new_y="NEXT")

    pdf = FPDF()
    pdf.add_page()
    pdf.set_font("Helvetica", "B", 16)
    cell(_strip_markdown(_latin1(title)), 10)
    pdf.ln(2)
    pdf.set_font("Helvetica", "", 10)
    for line in markdown.splitlines():
        line = _strip_markdown(_latin1(line))
        cell(line if line else "", 6)
    return bytes(pdf.output())


# Keys are latin-1-unrepresentable glyphs written as escapes to keep ruff's
# ambiguous-unicode check quiet; values are their ASCII transliterations.
_NON_LATIN1 = {
    "\u2192": "->",  # RIGHTWARDS ARROW
    "\u2190": "<-",  # LEFTWARDS ARROW
    "\u00b7": "-",   # MIDDLE DOT
    "\u2014": "--",  # EM DASH
    "\u2013": "-",   # EN DASH
    "\u00d7": "x",   # MULTIPLICATION SIGN
    "\u2265": ">=",  # GREATER-OR-EQUAL
    "\u2264": "<=",  # LESS-OR-EQUAL
    "\u2248": "~",   # ALMOST EQUAL
    "\u2022": "*",   # BULLET
    "\u2026": "...",  # ELLIPSIS
}


def _latin1(text: str) -> str:
    for glyph, replacement in _NON_LATIN1.items():
        text = text.replace(glyph, replacement)
    return text.encode("latin-1", "replace").decode("latin-1")


def _strip_markdown(line: str) -> str:
    for marker in ("## ", "### ", "# ", "- ", "* "):
        if line.startswith(marker):
            line = line[len(marker):]
    return line.replace("**", "").replace("|", "    ").strip()
