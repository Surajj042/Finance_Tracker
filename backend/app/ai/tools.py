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
from app.models import (
    Account,
    Budget,
    Category,
    Iou,
    IouPayment,
    Person,
    Portfolio,
    PortfolioHolding,
    RecurringTransaction,
    SavingsGoal,
    Transaction,
)
from app.utils.dates import BudgetCycleConfig, get_current_cycle, shift_cycle
from app.utils.money import calculate_savings_rate, get_currency_minor_scale, signed_account_balance
from app.utils.naive import utcnow
from app.services.fx_service import load_fx_table
from app.services.iou_service import get_split_offsets_by_tx, split_offsets_subquery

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
    {
        "type": "function",
        "function": {
            "name": "get_savings_goals",
            "description": (
                "List the user's savings goals, target amounts, saved amounts, "
                "progress percentages, and deadlines."
            ),
            "parameters": {"type": "object", "properties": {}},
        },
    },
    {
        "type": "function",
        "function": {
            "name": "get_ious_summary",
            "description": (
                "Summarize money lent to or borrowed from people (IOUs), including total owed to "
                "you, total you owe, and remaining open/partial balances."
            ),
            "parameters": {
                "type": "object",
                "properties": {
                    "status": {
                        "type": ["string", "null"],
                        "enum": ["open", "partial", "settled", "forgiven", "all"],
                    },
                },
            },
        },
    },
    {
        "type": "function",
        "function": {
            "name": "get_investment_portfolio",
            "description": (
                "List the user's NEPSE stock portfolios and active holdings with share quantities, "
                "average buy prices, and total invested capital."
            ),
            "parameters": {"type": "object", "properties": {}},
        },
    },
]


def _money(minor: int, currency: str) -> str:
    sign = "-" if minor < 0 else ""
    scale = get_currency_minor_scale(currency)
    decimals = 3 if scale == 1000 else 2
    return f"{sign}{currency} {abs(minor) / scale:,.{decimals}f}"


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
        conds = [Transaction.user_id == user_id, Transaction.transfer_group_id.is_(None)]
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
                select(
                    Transaction.id,
                    Transaction.type,
                    Transaction.amount,
                    Transaction.date,
                    Account.currency,
                )
                .join(Account, Account.id == Transaction.account_id)
                .where(*conds)
            )
        ).all()
        base_c = currency.strip().upper()
        needs_fx = any((r[4] or base_c).strip().upper() != base_c for r in rows)
        fx_table = await load_fx_table(session) if needs_fx else None
        split_offsets = (
            await get_split_offsets_by_tx(session, user_id)
            if any(r[1] == "expense" for r in rows)
            else {}
        )
        inc = exp = count = 0
        for tx_id, t_type, amt_val, tx_dt, acc_cur in rows:
            count += 1
            raw_amt = int(amt_val or 0)
            abs_base = (
                max(0, abs(raw_amt) - split_offsets.get(tx_id, 0))
                if t_type == "expense"
                else abs(raw_amt)
            )
            src_cur = (acc_cur or base_c).strip().upper()
            if fx_table is not None and src_cur != base_c:
                conv = fx_table.convert_minor(
                    abs_base, src_cur, base_c, on_date=tx_dt.date() if tx_dt else None
                )
                if conv is None:
                    continue
                abs_amt = conv
            else:
                abs_amt = abs_base
            if t_type == "income":
                inc += abs_amt
            elif t_type == "expense":
                exp += abs_amt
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
        conds = [
            Transaction.user_id == user_id,
            Transaction.type == tx_type,
            Transaction.transfer_group_id.is_(None),
        ]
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
        raw_rows = (
            await session.execute(
                select(
                    Transaction.id,
                    Category.name,
                    Transaction.amount,
                    Transaction.date,
                    Account.currency,
                )
                .join(Account, Account.id == Transaction.account_id)
                .join(Category, Category.id == Transaction.category_id, isouter=True)
                .where(*conds)
            )
        ).all()
        base_c = currency.strip().upper()
        needs_fx = any((r[4] or base_c).strip().upper() != base_c for r in raw_rows)
        fx_table = await load_fx_table(session) if needs_fx else None
        split_offsets = (
            await get_split_offsets_by_tx(session, user_id)
            if tx_type == "expense" and raw_rows
            else {}
        )
        cat_agg: dict[str, list[int]] = {}
        for tx_id, cname, amt_val, tx_dt, acc_cur in raw_rows:
            key = cname or "Uncategorized"
            raw_amt = abs(int(amt_val or 0))
            if tx_type == "expense":
                raw_amt = max(0, raw_amt - split_offsets.get(tx_id, 0))
            src_cur = (acc_cur or base_c).strip().upper()
            if fx_table is not None and src_cur != base_c:
                conv = fx_table.convert_minor(
                    raw_amt, src_cur, base_c, on_date=tx_dt.date() if tx_dt else None
                )
                if conv is None:
                    continue
                conv_amt = conv
            else:
                conv_amt = raw_amt
            bucket = cat_agg.setdefault(key, [0, 0])
            bucket[0] += conv_amt
            bucket[1] += 1
        all_rows = sorted(
            ((cname, vals[0], vals[1]) for cname, vals in cat_agg.items()),
            key=lambda x: x[1],
            reverse=(tx_type == "expense" or True),
        )
        items = []
        grand = sum(r[1] for r in all_rows) or 1
        for cname, amt, cnt in all_rows[:limit]:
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
        conds = [
            Transaction.user_id == user_id,
            Transaction.type == "expense",
            Transaction.transfer_group_id.is_(None),
        ]
        if start:
            conds.append(Transaction.date >= datetime(start.year, start.month, start.day))
        if end:
            conds.append(
                Transaction.date < datetime(end.year, end.month, end.day) + timedelta(days=1)
            )
        split_subq = split_offsets_subquery(user_id)
        net_exp_abs = func.greatest(
            0, func.abs(Transaction.amount) - func.coalesce(split_subq.c.split_minor, 0)
        )
        rows = (
            await session.execute(
                select(Transaction.merchant, func.sum(net_exp_abs), func.count())
                .outerjoin(split_subq, split_subq.c.tx_id == Transaction.id)
                .where(*conds)
                .group_by(Transaction.merchant)
                .order_by(func.sum(net_exp_abs).desc())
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
        split_subq = split_offsets_subquery(user_id)
        net_exp_abs = func.greatest(
            0, func.abs(Transaction.amount) - func.coalesce(split_subq.c.split_minor, 0)
        )
        spend_rows = (
            await session.execute(
                select(Transaction.category_id, func.sum(net_exp_abs))
                .outerjoin(split_subq, split_subq.c.tx_id == Transaction.id)
                .where(
                    Transaction.user_id == user_id,
                    Transaction.type == "expense",
                    Transaction.transfer_group_id.is_(None),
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
                select(Account.name, Account.type, Account.balance, Account.currency).where(
                    Account.user_id == user_id, Account.is_archived.is_(False)
                )
            )
        ).all()
        base_c = currency.strip().upper()
        needs_fx = any((r[3] or base_c).strip().upper() != base_c for r in rows)
        fx_table = await load_fx_table(session) if needs_fx else None
        total = 0
        accounts_out = []
        for acc_name, acc_type, raw_bal, acc_cur in rows:
            signed_bal = signed_account_balance(acc_type, int(raw_bal or 0))
            eff_cur = (acc_cur or base_c).strip().upper()
            converted_bal = signed_bal
            if fx_table is not None and eff_cur != base_c:
                conv = fx_table.convert_minor(signed_bal, eff_cur, base_c, on_date=None)
                if conv is not None:
                    converted_bal = conv
                    total += conv
            else:
                total += signed_bal
            entry = {
                "account": wrap_untrusted("account", acc_name, redact=redact, max_len=100),
                "type": acc_type,
                "currency": eff_cur,
                "balance": _money(signed_bal, eff_cur),
            }
            if eff_cur != base_c:
                entry["convertedBalance"] = _money(converted_bal, base_c)
            accounts_out.append(entry)
        return {
            "totalNetBalance": _money(total, base_c),
            "accounts": accounts_out,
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
        conds = [Transaction.user_id == user_id, Transaction.transfer_group_id.is_(None)]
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
        order_cols = (
            (
                func.abs(Transaction.amount).desc(),
                Transaction.date.desc(),
                Transaction.created_at.desc(),
                Transaction.id.desc(),
            )
            if sort_by == "highest_amount"
            else (
                Transaction.date.desc(),
                Transaction.created_at.desc(),
                Transaction.id.desc(),
            )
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
                .order_by(*order_cols)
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

    if name == "get_savings_goals":
        rows = (
            await session.execute(
                select(
                    SavingsGoal.name,
                    SavingsGoal.target_amount,
                    SavingsGoal.current_amount,
                    SavingsGoal.deadline,
                    SavingsGoal.status,
                )
                .where(SavingsGoal.user_id == user_id)
                .order_by(SavingsGoal.created_at.desc())
                .limit(20)
            )
        ).all()
        goals_out = []
        total_target = 0
        total_saved = 0
        for g_name, target_amt, curr_amt, deadline, status in rows:
            t_val = int(target_amt or 0)
            c_val = int(curr_amt or 0)
            if status == "active":
                total_target += t_val
                total_saved += c_val
            rem = max(0, t_val - c_val)
            pct = round((c_val / t_val) * 100, 1) if t_val > 0 else 0.0
            goals_out.append(
                {
                    "name": wrap_untrusted("goal", g_name, redact=redact, max_len=100),
                    "target": _money(t_val, currency),
                    "saved": _money(c_val, currency),
                    "remaining": _money(rem, currency),
                    "progressPct": f"{pct}%",
                    "status": status,
                    "deadline": deadline.date().isoformat() if deadline else None,
                }
            )
        return {
            "count": len(goals_out),
            "activeTotalTarget": _money(total_target, currency),
            "activeTotalSaved": _money(total_saved, currency),
            "goals": goals_out,
        }

    if name == "get_ious_summary":
        status_arg = args.get("status")
        conds = [Iou.user_id == user_id]
        if status_arg in ("open", "partial", "settled", "forgiven"):
            conds.append(Iou.status == status_arg)
        elif status_arg != "all":
            conds.append(Iou.status.in_(["open", "partial"]))

        rows = (
            await session.execute(
                select(
                    Iou.id,
                    Person.name,
                    Iou.direction,
                    Iou.principal_minor,
                    Iou.currency,
                    Iou.due_date,
                    Iou.status,
                )
                .join(Person, Person.id == Iou.person_id)
                .where(*conds)
                .order_by(Iou.date.desc())
                .limit(25)
            )
        ).all()
        paid_rows = (
            await session.execute(
                select(
                    IouPayment.iou_id,
                    func.coalesce(func.sum(IouPayment.amount_minor), 0),
                )
                .where(IouPayment.user_id == user_id)
                .group_by(IouPayment.iou_id)
            )
        ).all()
        paid_map = {r[0]: int(r[1] or 0) for r in paid_rows}

        base_c = currency.strip().upper()
        needs_fx = any((r[4] or base_c).strip().upper() != base_c for r in rows)
        fx_table = await load_fx_table(session) if needs_fx else None

        owed_to_you = 0
        you_owe = 0
        by_cur_raw: dict[str, dict[str, int]] = {}
        unconverted: set[str] = set()
        items_out = []
        for iou_id, p_name, direction, principal, iou_cur, due_dt, status in rows:
            rem = max(0, int(principal or 0) - paid_map.get(iou_id, 0))
            eff_cur = (iou_cur or base_c).strip().upper()
            if status in ("open", "partial"):
                bucket = by_cur_raw.setdefault(eff_cur, {"lent": 0, "borrowed": 0})
                if direction == "lent":
                    bucket["lent"] += rem
                else:
                    bucket["borrowed"] += rem

                conv_rem: int | None = rem
                if fx_table is not None and eff_cur != base_c:
                    conv_rem = fx_table.convert_minor(rem, eff_cur, base_c, on_date=None)
                if conv_rem is None:
                    unconverted.add(eff_cur)
                elif direction == "lent":
                    owed_to_you += conv_rem
                else:
                    you_owe += conv_rem
            items_out.append(
                {
                    "person": wrap_untrusted("person", p_name, redact=redact, max_len=80),
                    "direction": direction,
                    "currency": eff_cur,
                    "remaining": _money(rem, eff_cur),
                    "principal": _money(int(principal or 0), eff_cur),
                    "status": status,
                    "dueDate": due_dt.isoformat() if due_dt else None,
                }
            )
        return {
            "count": len(items_out),
            "totalOwedToYou": _money(owed_to_you, base_c),
            "totalYouOwe": _money(you_owe, base_c),
            "byCurrency": [
                {
                    "currency": cur,
                    "owedToYou": _money(vals["lent"], cur),
                    "youOwe": _money(vals["borrowed"], cur),
                }
                for cur, vals in sorted(by_cur_raw.items())
            ],
            "unconvertedCurrencies": sorted(unconverted),
            "ious": items_out,
        }

    if name == "get_investment_portfolio":
        portfolios = (
            await session.execute(
                select(Portfolio.id, Portfolio.name).where(Portfolio.user_id == user_id)
            )
        ).all()
        all_holdings_rows = (
            await session.execute(
                select(
                    PortfolioHolding.symbol,
                    PortfolioHolding.company_name,
                    PortfolioHolding.sector,
                    PortfolioHolding.quantity,
                    PortfolioHolding.avg_buy_price,
                    PortfolioHolding.total_invested,
                )
                .where(
                    PortfolioHolding.user_id == user_id,
                    PortfolioHolding.quantity > 0,
                )
                .order_by(PortfolioHolding.total_invested.desc())
            )
        ).all()
        base_cur = (currency or "NPR").strip().upper()
        # NEPSE holdings are stored in NPR paisa; convert at spot FX when profile != NPR.
        fx_table = (
            await load_fx_table(session) if base_cur != "NPR" and all_holdings_rows else None
        )
        raw_total_npr = sum(int(r[5] or 0) for r in all_holdings_rows)
        if fx_table is not None:
            conv_total = fx_table.convert_minor(raw_total_npr, "NPR", base_cur, on_date=None)
            display_total_cur = base_cur if conv_total is not None else "NPR"
            display_total = conv_total if conv_total is not None else raw_total_npr
        else:
            display_total_cur = base_cur
            display_total = raw_total_npr

        holdings_out = []
        for r in all_holdings_rows[:15]:
            raw_avg = int(r[4] or 0)
            raw_inv = int(r[5] or 0)
            if fx_table is not None:
                c_avg = fx_table.convert_minor(raw_avg, "NPR", base_cur, on_date=None)
                c_inv = fx_table.convert_minor(raw_inv, "NPR", base_cur, on_date=None)
                if c_avg is not None and c_inv is not None:
                    avg_str = _money(c_avg, base_cur)
                    inv_str = _money(c_inv, base_cur)
                else:
                    avg_str = _money(raw_avg, "NPR")
                    inv_str = _money(raw_inv, "NPR")
            else:
                avg_str = _money(raw_avg, base_cur)
                inv_str = _money(raw_inv, base_cur)
            holdings_out.append(
                {
                    "symbol": r[0],
                    "companyName": wrap_untrusted(
                        "company", r[1], redact=redact, max_len=100
                    ),
                    "sector": r[2],
                    "quantity": int(r[3] or 0),
                    "avgBuyPrice": avg_str,
                    "totalInvested": inv_str,
                }
            )
        return {
            "portfolioCount": len(portfolios),
            "portfolios": [
                wrap_untrusted("portfolio", p[1], redact=redact, max_len=80) for p in portfolios
            ],
            "totalInvested": _money(display_total, display_total_cur),
            "holdings": holdings_out,
        }

    return {"error": f"Unknown tool: {name}"}
