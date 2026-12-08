"""Feature 5: automated financial reports.

Phase 2 upgrades:
- Resolves the user's actual `Profile.currency` instead of hardcoding `"NPR"` (F-02).
- Passes pre-formatted major-unit currency strings (`"USD 5,000.00"`) into
  `_ai_sections` so the LLM NEVER divides minor units by 100 (F-02).
- Parallelizes the 4 SQL aggregate queries via `read_parallel`.
- `system` role separation, `<untrusted_data>` wrapping, PII redaction, and
  server-side Privacy Mode enforcement (`privacy.py`).
"""

from datetime import date, datetime, timedelta
from uuid import UUID

from sqlalchemy import case, func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.ai import client
from app.ai.client import AIResponseError, AIUnavailableError
from app.ai.privacy import (
    SYSTEM_INJECTION_GUARD,
    UserAiPrivacyContext,
    get_user_ai_context,
    has_ungrounded_financial_numbers,
    wrap_untrusted,
)
from app.ai.router import ai_execution_scope, get_last_routed_model
from app.core.database import read_parallel
from app.core.errors import NotFoundError, ValidationError
from app.models import AiReport, Budget, Category, Profile, Transaction
from app.schemas.ai import FinancialReport
from app.services.iou_service import split_offsets_subquery
from app.utils.dates import (
    BudgetCycleConfig,
    get_current_cycle,
    parse_budget_cycle_config,
    shift_cycle,
)
from pathlib import Path

from app.utils.money import calculate_savings_rate, get_currency_minor_scale

TOP_N = 5


def resolve_period(
    period_type: str,
    start_date: str | None,
    end_date: str | None,
    budget_cycle: BudgetCycleConfig | None = None,
) -> tuple[date, date]:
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
    """All numbers computed deterministically in SQL (parallel fan-out)."""
    start_dt = datetime(start.year, start.month, start.day)
    end_exclusive = datetime(end.year, end.month, end.day) + timedelta(days=1)
    prev_start, prev_end = _previous_period(start, end)
    prev_start_dt = datetime(prev_start.year, prev_start.month, prev_start.day)
    prev_end_excl = datetime(prev_end.year, prev_end.month, prev_end.day) + timedelta(days=1)

    split_subq = split_offsets_subquery(user_id)
    net_exp_neg = -func.greatest(
        0, func.abs(Transaction.amount) - func.coalesce(split_subq.c.split_minor, 0)
    )
    net_signed = case((Transaction.type == "expense", net_exp_neg), else_=Transaction.amount)

    def _sums_query(s: datetime, e_excl: datetime):
        return (
            select(Transaction.type, func.count(), func.sum(net_signed))
            .outerjoin(split_subq, split_subq.c.tx_id == Transaction.id)
            .where(
                Transaction.user_id == user_id,
                Transaction.type.in_(["income", "expense"]),
                Transaction.transfer_group_id.is_(None),
                Transaction.date >= s,
                Transaction.date < e_excl,
            )
            .group_by(Transaction.type)
        )

    q_cur = _sums_query(start_dt, end_exclusive)
    q_prev = _sums_query(prev_start_dt, prev_end_excl)
    q_cats = (
        select(Category.name, func.sum(net_exp_neg))
        .join(Category, Category.id == Transaction.category_id)
        .outerjoin(split_subq, split_subq.c.tx_id == Transaction.id)
        .where(
            Transaction.user_id == user_id,
            Transaction.type == "expense",
            Transaction.transfer_group_id.is_(None),
            Transaction.date >= start_dt,
            Transaction.date < end_exclusive,
        )
        .group_by(Category.name)
        .order_by(func.sum(net_exp_neg).asc())
    )
    q_merch = (
        select(Transaction.merchant, func.sum(net_exp_neg), func.count())
        .outerjoin(split_subq, split_subq.c.tx_id == Transaction.id)
        .where(
            Transaction.user_id == user_id,
            Transaction.type == "expense",
            Transaction.transfer_group_id.is_(None),
            Transaction.date >= start_dt,
            Transaction.date < end_exclusive,
        )
        .group_by(Transaction.merchant)
        .order_by(func.sum(net_exp_neg).asc())
        .limit(TOP_N)
    )
    q_budgets = (
        select(Category.name, Budget.amount, Budget.period)
        .join(Category, Category.id == Budget.category_id)
        .where(Budget.user_id == user_id)
    )

    if isinstance(session, AsyncSession):
        r_cur, r_prev, r_cats, r_merch, r_budgets = await read_parallel(
            [
                lambda s: s.execute(q_cur),
                lambda s: s.execute(q_prev),
                lambda s: s.execute(q_cats),
                lambda s: s.execute(q_merch),
                lambda s: s.execute(q_budgets),
            ]
        )
        cur_rows, prev_rows = r_cur.all(), r_prev.all()
        all_categories, top_merchants = r_cats.all(), r_merch.all()
        budget_rows = r_budgets.all()
    else:
        cur_rows = (await session.execute(q_cur)).all()
        prev_rows = (await session.execute(q_prev)).all()
        all_categories = (await session.execute(q_cats)).all()
        top_merchants = (await session.execute(q_merch)).all()
        budget_rows = (await session.execute(q_budgets)).all()
    top_categories = all_categories[:TOP_N]

    def _unpack_sums(rows) -> dict:
        out = {"income": 0, "expense": 0, "incomeCount": 0, "expenseCount": 0}
        for tx_type, count, total in rows:
            if tx_type == "income":
                out["income"] = int(total or 0)
                out["incomeCount"] = int(count or 0)
            else:
                out["expense"] = int(-(total or 0))
                out["expenseCount"] = int(count or 0)
        return out

    current = _unpack_sums(cur_rows)
    previous = _unpack_sums(prev_rows)

    def mom(current_v: int, previous_v: int) -> float | None:
        if previous_v <= 0:
            return None
        return round((current_v - previous_v) / previous_v * 100, 1)

    span_days = (end - start).days + 1
    cat_spend = {name: int(-total) for name, total in all_categories if name}

    def _scale_budget_for_span(b_amt: int, b_period: str | None) -> int:
        import calendar

        if b_period == "weekly":
            return round(int(b_amt) * span_days / 7)
        if 25 <= span_days <= 35:
            return int(b_amt)
        end_dim = calendar.monthrange(end.year, end.month)[1]
        if start.day == 1 and end.day == end_dim:
            whole_months = (end.year - start.year) * 12 + (end.month - start.month) + 1
            return int(b_amt) * whole_months
        if 84 <= span_days <= 94:
            return int(b_amt) * 3
        return max(1, round(int(b_amt) * (span_days / 30.0)))

    budgets_summary = [
        {
            "name": b_name,
            "budgetAmount": _scale_budget_for_span(int(b_amt), b_period),
            "spentAmount": cat_spend.get(b_name, 0),
        }
        for b_name, b_amt, b_period in budget_rows
        if b_name
    ]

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
        "budgets": budgets_summary,
    }


def _money(minor: int, currency: str) -> str:
    sign = "-" if minor < 0 else ""
    scale = get_currency_minor_scale(currency)
    decimals = 3 if scale == 1000 else 2
    return f"{sign}{currency} {abs(minor) / scale:,.{decimals}f}"


def fmt_pct(value: float | None) -> str:
    return "n/a" if value is None else f"{value:+.1f}%"


def _format_metrics_for_llm(
    metrics: dict, currency: str, *, redact: bool = True
) -> dict:
    """Pre-format every monetary figure into major-unit display strings so the LLM
    NEVER divides by 100 or guesses currency symbols."""
    return {
        "currency": currency,
        "period": f"{metrics['periodStart']} to {metrics['periodEnd']}",
        "totalIncome": _money(metrics["totalIncome"], currency),
        "totalExpenses": _money(metrics["totalExpenses"], currency),
        "netSavings": _money(metrics["netSavings"], currency),
        "savingsRatePct": f"{metrics['savingsRate']}%",
        "transactionCount": metrics["transactionCount"],
        "momIncomeChange": fmt_pct(metrics["momIncomeChangePct"]),
        "momExpenseChange": fmt_pct(metrics["momExpenseChangePct"]),
        "topCategories": [
            {
                "category": wrap_untrusted("category", c["name"], redact=redact, max_len=80),
                "spent": _money(c["amount"], currency),
            }
            for c in metrics.get("topCategories", [])
        ],
        "topMerchants": [
            {
                "merchant": wrap_untrusted("merchant", m["name"], redact=redact, max_len=120),
                "spent": _money(m["amount"], currency),
                "transactions": m["count"],
            }
            for m in metrics.get("topMerchants", [])
        ],
        "monthlyBudgets": [
            {
                "category": wrap_untrusted("budget", b["name"], redact=redact, max_len=80),
                "monthlyLimit": _money(b["budgetAmount"], currency),
                "periodSpend": _money(b["spentAmount"], currency),
            }
            for b in metrics.get("budgets", [])
        ],
    }


def _metrics_markdown(metrics: dict, currency: str) -> str:
    lines = [
        "## Exact Metrics",
        "",
        "| Metric | Value |",
        "| --- | --- |",
        f"| Period | {metrics['periodStart']} → {metrics['periodEnd']} |",
        f"| Total income | {_money(metrics['totalIncome'], currency)} |",
        f"| Total expenses | {_money(metrics['totalExpenses'], currency)} |",
        f"| Net savings | {_money(metrics['netSavings'], currency)} |",
        f"| Savings rate | {metrics['savingsRate']}% |",
        f"| Transactions | {metrics['transactionCount']} |",
        f"| Income MoM | {fmt_pct(metrics['momIncomeChangePct'])} |",
        f"| Expense MoM | {fmt_pct(metrics['momExpenseChangePct'])} |",
    ]
    if metrics["topCategories"]:
        lines.append("")
        lines.append("### Top categories")
        for c in metrics["topCategories"]:
            lines.append(f"- {c['name']}: {_money(c['amount'], currency)}")
    if metrics["topMerchants"]:
        lines.append("")
        lines.append("### Top merchants")
        for m in metrics["topMerchants"]:
            lines.append(f"- {m['name']}: {_money(m['amount'], currency)} ({m['count']} transactions)")
    return "\n".join(lines)


async def _ai_sections(
    metrics: dict,
    currency: str,
    *,
    privacy_ctx: UserAiPrivacyContext | None = None,
) -> FinancialReport | None:
    ctx = privacy_ctx or UserAiPrivacyContext(currency=currency)
    if not client.is_ai_allowed(ctx):
        return None
    formatted = _format_metrics_for_llm(metrics, currency, redact=ctx.redact_pii)
    system_prompt = (
        "You are an executive personal-finance report writer. "
        f"{SYSTEM_INJECTION_GUARD}\n"
        "Using ONLY the pre-formatted metrics JSON provided, produce an executive report. "
        "Every monetary figure is ALREADY formatted in major units with its currency code — "
        "quote figures verbatim and NEVER compute, divide, or invent any number."
    )
    user_prompt = (
        f"PRE-FORMATTED METRICS:\n{formatted}\n\n"
        "Write: title, executive_summary (3-4 sentences), key_wins (2-4 bullets), "
        "spending_drivers (2-4 bullets), budget_adherence (1-2 sentences based on "
        "monthlyBudgets; if empty, state that no monthly budgets are configured), and "
        "3 concrete personalized recommendations tied to the top categories/merchants."
    )
    try:
        sections = await client.chat_structured(
            [
                {"role": "system", "content": system_prompt},
                {"role": "user", "content": user_prompt},
            ],
            FinancialReport,
            max_tokens=1200,
            timeout=30.0,
        )
    except (AIUnavailableError, AIResponseError):
        return None
    if sections is None:
        return None
    combined = "\n".join(
        [
            sections.title,
            sections.executive_summary,
            *sections.key_wins,
            *sections.spending_drivers,
            sections.budget_adherence,
            *sections.recommendations,
        ]
    )
    if has_ungrounded_financial_numbers(combined, str(formatted)):
        return None
    return sections


def _fallback_sections(metrics: dict, currency: str) -> FinancialReport:
    top = metrics["topCategories"][0]["name"] if metrics["topCategories"] else "spending"
    expense_mom = fmt_pct(metrics["momExpenseChangePct"])
    budgets = metrics.get("budgets") or []
    if budgets:
        over = [b for b in budgets if b["spentAmount"] > b["budgetAmount"]]
        adherence = (
            f"{len(over)} of {len(budgets)} monthly budgets exceeded during this period."
            if over
            else f"All {len(budgets)} configured monthly budgets stayed within their limits."
        )
    else:
        adherence = "No monthly category budgets are configured yet."

    return FinancialReport(
        title=f"Financial Report · {metrics['periodStart']} → {metrics['periodEnd']}",
        executive_summary=(
            f"During {metrics['periodStart']} → {metrics['periodEnd']} you earned "
            f"{_money(metrics['totalIncome'], currency)} and spent {_money(metrics['totalExpenses'], currency)}, "
            f"netting {_money(metrics['netSavings'], currency)} (savings rate {metrics['savingsRate']}%). "
            f"Expense change vs the prior period: {expense_mom}."
        ),
        key_wins=(
            [f"Net savings of {_money(metrics['netSavings'], currency)}"]
            if metrics["netSavings"] >= 0
            else ["Expenses exceeded income this period — review top spending drivers below"]
        ),
        spending_drivers=(
            [f"{c['name']}: {_money(c['amount'], currency)}" for c in metrics["topCategories"][:3]]
            or ["No categorized expenses in this period"]
        ),
        budget_adherence=adherence,
        recommendations=[
            f"Review {top} spending — it is your largest category this period.",
            "Set monthly budgets for your top 3 categories to track adherence.",
            "Automate a fixed transfer to savings on payday to protect your savings rate.",
        ],
    )


def compose_markdown(sections: FinancialReport, metrics: dict, currency: str) -> str:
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
    from app.core.config import get_settings

    row = (
        await session.execute(
            select(Profile.currency, Profile.preferences).where(Profile.id == user_id)
        )
    ).first()
    prof_currency = row[0] if row else None
    profile_prefs = row[1] if row else None

    privacy_ctx = await get_user_ai_context(session, user_id)
    currency = (prof_currency or privacy_ctx.currency or "NPR").strip().upper()
    cycle_cfg = parse_budget_cycle_config(profile_prefs)
    start, end = resolve_period(period_type, start_date, end_date, budget_cycle=cycle_cfg)
    metrics = await _period_metrics(session, user_id, start, end)

    with ai_execution_scope(user_id, "insights"):
        sections = await _ai_sections(metrics, currency, privacy_ctx=privacy_ctx)
        routed_model = get_last_routed_model()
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
        model=(routed_model or get_settings().ai_model) if ai_used else None,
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


def _find_unicode_fonts() -> tuple[Path, Path | None] | None:
    candidates = (
        (
            Path("/usr/share/fonts/TTF/DejaVuSans.ttf"),
            Path("/usr/share/fonts/TTF/DejaVuSans-Bold.ttf"),
        ),
        (
            Path("/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf"),
            Path("/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf"),
        ),
    )
    for regular, bold in candidates:
        if regular.is_file():
            return regular, bold if bold.is_file() else None
    return None


def report_to_pdf(title: str, markdown: str) -> bytes:
    from fpdf import FPDF

    def cell(text: str, height: float) -> None:
        pdf.multi_cell(0, height, text, new_x="LMARGIN", new_y="NEXT")

    pdf = FPDF()
    pdf.add_page()
    fonts = _find_unicode_fonts()
    if fonts is not None:
        regular, bold = fonts
        pdf.add_font("DejaVu", "", str(regular))
        pdf.add_font("DejaVu", "B", str(bold or regular))
        font_family = "DejaVu"
        sanitize = _strip_markdown
    else:
        font_family = "Helvetica"
        sanitize = lambda s: _strip_markdown(_latin1(s))

    pdf.set_font(font_family, "B", 16)
    cell(sanitize(title), 10)
    pdf.ln(2)
    pdf.set_font(font_family, "", 10)
    for line in markdown.splitlines():
        line = sanitize(line)
        cell(line if line else "", 6)
    return bytes(pdf.output())


_NON_LATIN1 = {
    "\u2192": "->",
    "\u2190": "<-",
    "\u00b7": "-",
    "\u2014": "--",
    "\u2013": "-",
    "\u00d7": "x",
    "\u2265": ">=",
    "\u2264": "<=",
    "\u2248": "~",
    "\u2022": "*",
    "\u2026": "...",
    "\u20b9": "Rs.",
    "\u20a8": "Rs.",
    "\u20ac": "EUR ",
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
