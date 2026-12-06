"""Read-only, strictly user-scoped ledger query tools for AI Chat Q&A.

Every tool:
1. Enforces `user_id` ownership in parameterized SQLAlchemy / SQL queries.
2. Computes all totals, counts, percentages, and budget variances in SQL/Python.
3. Returns pre-formatted major-unit currency strings (`"NPR 4,500.00"`) so the
   LLM never performs arithmetic, alongside `_citations` for UI source chips.
"""

from datetime import date, datetime, timedelta
from typing import Any
from uuid import UUID

from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.ai import rag
from app.ai.privacy import UserAiPrivacyContext, wrap_untrusted
from app.models import Account, Budget, Category, RecurringTransaction, Transaction
from app.utils.dates import BudgetCycleConfig, get_current_cycle, shift_cycle
from app.utils.money import calculate_savings_rate
from app.utils.naive import utcnow

CHAT_TOOLS_SPEC: list[dict[str, Any]] = [
    {
        "type": "function",
        "function": {
            "name": "get_spending_summary",
            "description": (
                "Compute exact total income, total expenses, net cashflow, savings rate, "
                "and transaction count for a date period, optionally filtered by category or merchant."
            ),
            "parameters": {
                "type": "object",
                "properties": {
                    "period_hint": {
                        "type": "string",
                        "enum": [
                            "this_month",
                            "last_month",
                            "two_months_ago",
                            "last_30_days",
                            "last_90_days",
                            "this_year",
                            "last_year",
                            "all",
                        ],
                    },
                    "start_date": {"type": ["string", "null"], "description": "YYYY-MM-DD"},
                    "end_date": {"type": ["string", "null"], "description": "YYYY-MM-DD"},
                    "target": {
                        "type": "string",
                        "enum": ["expense", "income", "any"],
                    },
                    "category_name": {"type": ["string", "null"]},
                    "merchant": {"type": ["string", "null"]},
                },
            },
        },
    },
    {
        "type": "function",
        "function": {
            "name": "get_spending_by_category",
            "description": "Break down expenses or income by category for a period, sorted largest first.",
            "parameters": {
                "type": "object",
                "properties": {
                    "period_hint": {
                        "type": "string",
                        "enum": [
                            "this_month",
                            "last_month",
                            "two_months_ago",
                            "last_30_days",
                            "last_90_days",
                            "this_year",
                            "last_year",
                            "all",
                        ],
                    },
                    "start_date": {"type": ["string", "null"]},
                    "end_date": {"type": ["string", "null"]},
                    "tx_type": {"type": "string", "enum": ["expense", "income"]},
                    "limit": {"type": "integer"},
                },
            },
        },
    },
    {
        "type": "function",
        "function": {
            "name": "get_top_merchants",
            "description": "Return top merchants by total spend and transaction count for a period.",
            "parameters": {
                "type": "object",
                "properties": {
                    "period_hint": {
                        "type": "string",
                        "enum": [
                            "this_month",
                            "last_month",
                            "two_months_ago",
                            "last_30_days",
                            "last_90_days",
                            "this_year",
                            "last_year",
                            "all",
                        ],
                    },
                    "start_date": {"type": ["string", "null"]},
                    "end_date": {"type": ["string", "null"]},
                    "limit": {"type": "integer"},
                },
            },
        },
    },
    {
        "type": "function",
        "function": {
            "name": "get_budget_status",
            "description": "Check current-cycle spending against configured monthly category budgets.",
            "parameters": {"type": "object", "properties": {}},
        },
    },
    {
        "type": "function",
        "function": {
            "name": "get_upcoming_recurring",
            "description": "List active recurring bills, subscriptions, and scheduled income.",
            "parameters": {
                "type": "object",
                "properties": {
                    "days_ahead": {"type": "integer", "description": "Window in days (default 30)"},
                },
            },
        },
    },
    {
        "type": "function",
        "function": {
            "name": "get_account_balances",
            "description": "List active financial accounts and total net balance.",
            "parameters": {"type": "object", "properties": {}},
        },
    },
    {
        "type": "function",
        "function": {
            "name": "search_transactions",
            "description": (
                "Search individual transactions by keyword, merchant, concept, or top-N amount "
                "using hybrid full-text + semantic search."
            ),
            "parameters": {
                "type": "object",
                "properties": {
                    "query": {"type": ["string", "null"], "description": "Keyword or concept to find"},
                    "period_hint": {
                        "type": "string",
                        "enum": [
                            "this_month",
                            "last_month",
                            "two_months_ago",
                            "last_30_days",
                            "last_90_days",
                            "this_year",
                            "last_year",
                            "all",
                        ],
                    },
                    "start_date": {"type": ["string", "null"]},
                    "end_date": {"type": ["string", "null"]},
                    "tx_type": {"type": "string", "enum": ["expense", "income", "any"]},
                    "sort_by": {"type": "string", "enum": ["relevance", "highest_amount", "recent"]},
                    "limit": {"type": "integer"},
                },
            },
        },
    },
]


def _money(minor: int, currency: str) -> str:
    sign = "-" if minor < 0 else ""
    return f"{sign}{currency} {abs(minor) / 100:,.2f}"


def resolve_bounds(
    *,
    period_hint: str | None = None,
    start_date: str | None = None,
    end_date: str | None = None,
    budget_cycle: BudgetCycleConfig | None = None,
) -> tuple[date | None, date | None]:
    today = date.today()
    s: date | None = None
    e: date | None = None
    if start_date:
        try:
            s = date.fromisoformat(str(start_date)[:10])
        except ValueError:
            s = None
    if end_date:
        try:
            e = date.fromisoformat(str(end_date)[:10])
        except ValueError:
            e = None
    if s or e:
        return s, e

    hint = (period_hint or "all").strip().lower()
    if hint in ("this_month", "last_month", "two_months_ago") and budget_cycle and budget_cycle.is_custom:
        cur = get_current_cycle(budget_cycle, today)
        if hint == "this_month":
            return cur["start"], min(today, cur["end"])
        steps = -1 if hint == "last_month" else -2
        shifted = shift_cycle(cur, steps, budget_cycle)
        return shifted["start"], shifted["end"]

    if hint == "this_month":
        return today.replace(day=1), today
    if hint == "last_month":
        last_end = today.replace(day=1) - timedelta(days=1)
        return last_end.replace(day=1), last_end
    if hint == "two_months_ago":
        last_end = today.replace(day=1) - timedelta(days=1)
        two_end = last_end.replace(day=1) - timedelta(days=1)
        return two_end.replace(day=1), two_end
    if hint == "last_30_days":
        return today - timedelta(days=30), today
    if hint == "last_90_days":
        return today - timedelta(days=90), today
    if hint == "this_year":
        return date(today.year, 1, 1), today
    if hint == "last_year":
        return date(today.year - 1, 1, 1), date(today.year - 1, 12, 31)
    return None, None


async def execute_chat_tool(
    session: AsyncSession,
    user_id: UUID,
    name: str,
    args: dict[str, Any],
    *,
    currency: str,
    budget_cycle: BudgetCycleConfig | None,
    privacy_ctx: UserAiPrivacyContext,
) -> dict[str, Any]:
    redact = privacy_ctx.redact_pii

    if name == "get_spending_summary":
        start, end = resolve_bounds(
            period_hint=args.get("period_hint"),
            start_date=args.get("start_date"),
            end_date=args.get("end_date"),
            budget_cycle=budget_cycle,
        )
        target = args.get("target") or "any"
        conds = [Transaction.user_id == user_id]
        if target in ("income", "expense"):
            conds.append(Transaction.type == target)
        else:
            conds.append(Transaction.type.in_(["income", "expense"]))
        if start:
            conds.append(Transaction.date >= datetime(start.year, start.month, start.day))
        if end:
            conds.append(
                Transaction.date < datetime(end.year, end.month, end.day) + timedelta(days=1)
            )
        cat_note = None
        if cat_name := (args.get("category_name") or "").strip():
            cids = (
                await session.execute(
                    select(Category.id).where(
                        Category.user_id == user_id,
                        func.lower(Category.name) == cat_name.lower(),
                    )
                )
            ).scalars().all()
            if cids:
                conds.append(Transaction.category_id.in_(cids))
            else:
                cat_note = f'No category named "{cat_name}" found; summed across all categories.'
        if merch := (args.get("merchant") or "").strip():
            conds.append(Transaction.merchant.ilike(f"%{merch}%"))

        rows = (
            await session.execute(
                select(Transaction.type, func.count(), func.sum(Transaction.amount))
                .where(*conds)
                .group_by(Transaction.type)
            )
        ).all()
        inc = exp = count = 0
        for t_type, cnt, tot in rows:
            count += int(cnt or 0)
            if t_type == "income":
                inc += int(tot or 0)
            elif t_type == "expense":
                exp += int(-(tot or 0))
        net = inc - exp
        return {
            "periodStart": start.isoformat() if start else "all_time",
            "periodEnd": end.isoformat() if end else "today",
            "totalIncome": _money(inc, currency),
            "totalExpenses": _money(exp, currency),
            "netCashflow": _money(net, currency),
            "savingsRatePct": f"{calculate_savings_rate(inc, exp)}%",
            "transactionCount": count,
            "note": cat_note,
        }

    if name == "get_spending_by_category":
        start, end = resolve_bounds(
            period_hint=args.get("period_hint"),
            start_date=args.get("start_date"),
            end_date=args.get("end_date"),
            budget_cycle=budget_cycle,
        )
        tx_type = args.get("tx_type") if args.get("tx_type") in ("income", "expense") else "expense"
        limit = max(1, min(int(args.get("limit") or 8), 20))
        conds = [Transaction.user_id == user_id, Transaction.type == tx_type]
        if start:
            conds.append(Transaction.date >= datetime(start.year, start.month, start.day))
        if end:
            conds.append(
                Transaction.date < datetime(end.year, end.month, end.day) + timedelta(days=1)
            )
        order_expr = (
            func.sum(Transaction.amount).desc()
            if tx_type == "income"
            else func.sum(Transaction.amount).asc()
        )
        rows = (
            await session.execute(
                select(Category.name, func.sum(Transaction.amount), func.count())
                .join(Category, Category.id == Transaction.category_id, isouter=True)
                .where(*conds)
                .group_by(Category.name)
                .order_by(order_expr)
                .limit(limit)
            )
        ).all()
        items = []
        grand = sum(abs(int(r[1] or 0)) for r in rows) or 1
        for cname, total, cnt in rows:
            amt = abs(int(total or 0))
            items.append(
                {
                    "category": wrap_untrusted(
                        "category", cname or "Uncategorized", redact=redact, max_len=80
                    ),
                    "amount": _money(amt, currency),
                    "sharePct": f"{round(amt / grand * 100, 1)}%",
                    "count": int(cnt or 0),
                }
            )
        return {
            "periodStart": start.isoformat() if start else "all_time",
            "periodEnd": end.isoformat() if end else "today",
            "type": tx_type,
            "categories": items,
        }

    if name == "get_top_merchants":
        start, end = resolve_bounds(
            period_hint=args.get("period_hint"),
            start_date=args.get("start_date"),
            end_date=args.get("end_date"),
            budget_cycle=budget_cycle,
        )
        limit = max(1, min(int(args.get("limit") or 5), 15))
        conds = [Transaction.user_id == user_id, Transaction.type == "expense"]
        if start:
            conds.append(Transaction.date >= datetime(start.year, start.month, start.day))
        if end:
            conds.append(
                Transaction.date < datetime(end.year, end.month, end.day) + timedelta(days=1)
            )
        rows = (
            await session.execute(
                select(Transaction.merchant, func.sum(Transaction.amount), func.count())
                .where(*conds)
                .group_by(Transaction.merchant)
                .order_by(func.sum(Transaction.amount).asc())
                .limit(limit)
            )
        ).all()
        return {
            "periodStart": start.isoformat() if start else "all_time",
            "periodEnd": end.isoformat() if end else "today",
            "merchants": [
                {
                    "merchant": wrap_untrusted(
                        "merchant", m_name or "Unknown", redact=redact, max_len=120
                    ),
                    "totalSpent": _money(abs(int(tot or 0)), currency),
                    "transactions": int(cnt or 0),
                }
                for m_name, tot, cnt in rows
            ],
        }

    if name == "get_budget_status":
        start, end = resolve_bounds(period_hint="this_month", budget_cycle=budget_cycle)
        s_dt = datetime(start.year, start.month, start.day) if start else utcnow().replace(day=1)
        e_excl = (
            datetime(end.year, end.month, end.day) + timedelta(days=1)
            if end
            else utcnow() + timedelta(days=1)
        )
        budgets = (
            await session.execute(
                select(Budget.category_id, Budget.amount, Category.name)
                .join(Category, Category.id == Budget.category_id)
                .where(Budget.user_id == user_id, Budget.period == "monthly")
            )
        ).all()
        if not budgets:
            return {"budgets": [], "message": "No monthly category budgets configured."}
        spend_rows = (
            await session.execute(
                select(Transaction.category_id, func.sum(Transaction.amount))
                .where(
                    Transaction.user_id == user_id,
                    Transaction.type == "expense",
                    Transaction.date >= s_dt,
                    Transaction.date < e_excl,
                )
                .group_by(Transaction.category_id)
            )
        ).all()
        spent_map = {cid: abs(int(tot or 0)) for cid, tot in spend_rows if cid}
        items = []
        for cid, b_amt, cname in budgets:
            spent = spent_map.get(cid, 0)
            rem = int(b_amt) - spent
            pct = round(spent / b_amt * 100, 1) if b_amt > 0 else 0.0
            status = "exceeded" if rem < 0 else ("warning" if pct >= 80 else "on_track")
            items.append(
                {
                    "category": wrap_untrusted("category", cname, redact=redact, max_len=80),
                    "budget": _money(int(b_amt), currency),
                    "spent": _money(spent, currency),
                    "remaining": _money(rem, currency),
                    "usedPct": f"{pct}%",
                    "status": status,
                }
            )
        return {
            "cycleStart": start.isoformat() if start else None,
            "cycleEnd": end.isoformat() if end else None,
            "budgets": items,
        }

    if name == "get_upcoming_recurring":
        days = max(1, min(int(args.get("days_ahead") or 30), 365))
        horizon = utcnow() + timedelta(days=days)
        rows = (
            await session.execute(
                select(
                    RecurringTransaction.merchant,
                    RecurringTransaction.amount,
                    RecurringTransaction.type,
                    RecurringTransaction.frequency,
                    RecurringTransaction.next_date,
                )
                .where(
                    RecurringTransaction.user_id == user_id,
                    RecurringTransaction.status == "active",
                    RecurringTransaction.next_date <= horizon,
                )
                .order_by(RecurringTransaction.next_date.asc())
                .limit(20)
            )
        ).all()
        return {
            "windowDays": days,
            "upcoming": [
                {
                    "merchant": wrap_untrusted(
                        "merchant", r[0] or "Recurring", redact=redact, max_len=120
                    ),
                    "amount": _money(abs(int(r[1] or 0)), currency),
                    "type": r[2],
                    "frequency": r[3],
                    "nextDate": r[4].date().isoformat() if r[4] else None,
                }
                for r in rows
            ],
        }

    if name == "get_account_balances":
        rows = (
            await session.execute(
                select(Account.name, Account.type, Account.balance).where(
                    Account.user_id == user_id, Account.is_archived.is_(False)
                )
            )
        ).all()
        total = sum(int(r[2] or 0) for r in rows)
        return {
            "totalNetBalance": _money(total, currency),
            "accounts": [
                {
                    "account": wrap_untrusted("account", r[0], redact=redact, max_len=100),
                    "type": r[1],
                    "balance": _money(int(r[2] or 0), currency),
                }
                for r in rows
            ],
        }

    if name == "search_transactions":
        start, end = resolve_bounds(
            period_hint=args.get("period_hint"),
            start_date=args.get("start_date"),
            end_date=args.get("end_date"),
            budget_cycle=budget_cycle,
        )
        limit = max(1, min(int(args.get("limit") or 8), 20))
        tx_type = args.get("tx_type") if args.get("tx_type") in ("income", "expense") else None
        sort_by = args.get("sort_by") or "relevance"
        query_text = (args.get("query") or "").strip()

        if query_text and sort_by == "relevance":
            hits = await rag.hybrid_search_transactions(
                session,
                user_id,
                query_text,
                limit=limit,
                start_date=start,
                end_date=end,
                tx_type=tx_type,
                privacy_ctx=privacy_ctx,
            )
            return {
                "matches": [
                    {
                        "transactionId": h["transactionId"],
                        "date": h.get("date"),
                        "merchant": wrap_untrusted(
                            "merchant", h.get("merchant") or "Unknown", redact=redact, max_len=120
                        ),
                        "category": h.get("categoryName") or "Uncategorized",
                        "type": h.get("type"),
                        "amount": _money(abs(int(h.get("amount") or 0)), currency),
                    }
                    for h in hits
                ],
                "_citations": hits[:5],
            }

        # Top-N by amount or recent list
        conds = [Transaction.user_id == user_id]
        if tx_type:
            conds.append(Transaction.type == tx_type)
        else:
            conds.append(Transaction.type.in_(["income", "expense"]))
        if start:
            conds.append(Transaction.date >= datetime(start.year, start.month, start.day))
        if end:
            conds.append(
                Transaction.date < datetime(end.year, end.month, end.day) + timedelta(days=1)
            )
        if query_text:
            conds.append(Transaction.merchant.ilike(f"%{query_text}%"))
        order_col = (
            func.abs(Transaction.amount).desc()
            if sort_by == "highest_amount"
            else Transaction.date.desc()
        )
        rows = (
            await session.execute(
                select(
                    Transaction.id,
                    Transaction.merchant,
                    Transaction.amount,
                    Transaction.date,
                    Transaction.type,
                    Category.name,
                )
                .join(Category, Category.id == Transaction.category_id, isouter=True)
                .where(*conds)
                .order_by(order_col)
                .limit(limit)
            )
        ).all()
        raw_citations = [
            {
                "transactionId": str(r[0]),
                "merchant": r[1],
                "amount": r[2],
                "date": r[3].date().isoformat() if r[3] else None,
                "type": r[4],
                "categoryName": r[5],
            }
            for r in rows
        ]
        return {
            "matches": [
                {
                    "transactionId": c["transactionId"],
                    "date": c["date"],
                    "merchant": wrap_untrusted(
                        "merchant", c["merchant"] or "Unknown", redact=redact, max_len=120
                    ),
                    "category": c["categoryName"] or "Uncategorized",
                    "type": c["type"],
                    "amount": _money(abs(int(c["amount"] or 0)), currency),
                }
                for c in raw_citations
            ],
            "_citations": raw_citations[:5],
        }

    return {"error": f"Unknown tool: {name}"}
