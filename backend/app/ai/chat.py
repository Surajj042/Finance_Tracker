"""Feature 6b: AI Finance Assistant — Tool-Calling + Hybrid FTS/pgvector Chat.

Phase 2 upgrades:
- Exposes 7 read-only, strictly user-scoped SQL/hybrid-search tools (`tools.py`)
  via native function calling so questions on budgets, upcoming recurring bills,
  account balances, category comparisons, and top merchants answer from exact SQL.
- Passes bounded multi-turn history (last 6 messages in `session_id`) so follow-up
  questions ("and the month before?", "which merchant was biggest?") work (F-06).
- Fixes the `target == "any"` sign-inversion bug in `_agg_row_to_dict` (F-06).
- Pre-formats all figures into major units with user `Profile.currency` so the LLM
  NEVER divides minor units by 100 (F-02).
- Supports SSE streaming (`stream_chat`) alongside JSON (`chat`).
- Enforces `SYSTEM_INJECTION_GUARD`, `<untrusted_data>` tags, PII redaction, and
  server-side Privacy Mode (`privacy.py`).
"""

import json
import re
from collections.abc import AsyncIterator
from datetime import date, datetime, timedelta
from typing import Any
from uuid import UUID

from sqlalchemy import func, select, update
from sqlalchemy.ext.asyncio import AsyncSession

from app.ai import client, rag
from app.ai.categorizer import load_categories
from app.ai.client import AIResponseError, AIUnavailableError
from app.ai.privacy import (
    SYSTEM_INJECTION_GUARD,
    UserAiPrivacyContext,
    get_user_ai_context,
    wrap_untrusted,
)
from app.ai.router import ai_execution_scope
from app.ai.tools import CHAT_TOOLS_SPEC, execute_chat_tool
from app.core.errors import NotFoundError
from app.models import AiChatMessage, AiChatSession, Category, Profile, Transaction
from app.schemas.ai import ChatIntent
from app.utils.dates import BudgetCycleConfig, parse_budget_cycle_config
from app.utils.naive import utcnow

TOP_DEFAULT = 5
LIST_LIMIT = 20
HISTORY_TURN_LIMIT = 6


# ---------- session/message persistence ----------

async def get_or_create_session(
    session: AsyncSession, user_id: UUID, session_id: UUID | None
) -> AiChatSession:
    if session_id:
        chat_session = (
            await session.execute(
                select(AiChatSession).where(
                    AiChatSession.id == session_id, AiChatSession.user_id == user_id
                )
            )
        ).scalar_one_or_none()
        if not chat_session:
            raise NotFoundError("Chat session not found")
        return chat_session
    chat_session = AiChatSession(user_id=user_id, title="New chat")
    session.add(chat_session)
    await session.flush()
    return chat_session


async def list_sessions(session: AsyncSession, user_id: UUID, limit: int = 50) -> list[dict]:
    rows = (
        (
            await session.execute(
                select(AiChatSession.id, AiChatSession.title, AiChatSession.updated_at)
                .where(AiChatSession.user_id == user_id)
                .order_by(AiChatSession.updated_at.desc())
                .limit(limit)
            )
        ).all()
    )
    return [
        {
            "id": str(r[0]),
            "title": r[1],
            "updatedAt": r[2].isoformat() if r[2] else None,
        }
        for r in rows
    ]


async def get_session_messages(
    session: AsyncSession, user_id: UUID, session_id: UUID
) -> list[dict]:
    chat_session = (
        await session.execute(
            select(AiChatSession).where(
                AiChatSession.id == session_id, AiChatSession.user_id == user_id
            )
        )
    ).scalar_one_or_none()
    if not chat_session:
        raise NotFoundError("Chat session not found")
    rows = (
        (
            await session.execute(
                select(
                    AiChatMessage.id,
                    AiChatMessage.role,
                    AiChatMessage.content,
                    AiChatMessage.grounding,
                    AiChatMessage.created_at,
                )
                .where(AiChatMessage.session_id == session_id, AiChatMessage.user_id == user_id)
                .order_by(AiChatMessage.created_at.asc())
            )
        ).all()
    )
    return [
        {
            "id": str(r[0]),
            "role": r[1],
            "content": r[2],
            "grounding": r[3],
            "createdAt": r[4].isoformat() if r[4] else None,
        }
        for r in rows
    ]


async def _load_recent_history(
    session: AsyncSession, user_id: UUID, session_id: UUID, limit: int = HISTORY_TURN_LIMIT
) -> list[dict[str, str]]:
    rows = (
        await session.execute(
            select(AiChatMessage.role, AiChatMessage.content)
            .where(AiChatMessage.session_id == session_id, AiChatMessage.user_id == user_id)
            .order_by(AiChatMessage.created_at.desc())
            .limit(limit)
        )
    ).all()
    ordered = list(reversed(rows))
    return [
        {"role": r[0], "content": (r[1] or "")[:800]}
        for r in ordered
        if r[0] in ("user", "assistant") and r[1]
    ]


# ---------- fallback / legacy intent & SQL helpers ----------

_PERIODS = "this_month|last_month|last_30_days|last_90_days|this_year|last_year|all|none"


def resolve_date_range(
    intent: ChatIntent,
    budget_cycle: BudgetCycleConfig | None = None,
) -> tuple[date | None, date | None]:
    """Exact UTC date bounds from explicit dates or a period hint — pure Python."""
    today = date.today()
    start: date | None = None
    end: date | None = None

    if intent.start_date:
        try:
            start = date.fromisoformat(intent.start_date)
        except ValueError:
            start = None
    if intent.end_date:
        try:
            end = date.fromisoformat(intent.end_date)
        except ValueError:
            end = None
    if start or end:
        return start, end

    hint = intent.period_hint or "none"
    if hint in ("this_month", "last_month") and budget_cycle and budget_cycle.is_custom:
        from app.utils.dates import get_current_cycle, shift_cycle

        cur = get_current_cycle(budget_cycle, today)
        if hint == "this_month":
            return cur["start"], min(today, cur["end"])
        prev = shift_cycle(cur, -1, budget_cycle)
        return prev["start"], prev["end"]
    if hint == "this_month":
        return today.replace(day=1), today
    if hint == "last_month":
        first_of_current = today.replace(day=1)
        last_month_end = first_of_current - timedelta(days=1)
        return last_month_end.replace(day=1), last_month_end
    if hint == "last_30_days":
        return today - timedelta(days=30), today
    if hint == "last_90_days":
        return today - timedelta(days=90), today
    if hint == "this_year":
        return date(today.year, 1, 1), today
    if hint == "last_year":
        return date(today.year - 1, 1, 1), date(today.year - 1, 12, 31)
    return None, None


async def _extract_intent(
    question: str,
    category_names: list[str],
    *,
    privacy_ctx: UserAiPrivacyContext | None = None,
) -> ChatIntent:
    ctx = privacy_ctx or UserAiPrivacyContext()
    if client.is_ai_allowed(ctx):
        system_prompt = (
            "You parse questions about a user's financial history into structured filters. "
            f"{SYSTEM_INJECTION_GUARD}\n"
            f"Today is {date.today().isoformat()}.\n"
            "Return JSON with: query_type (aggregate | semantic | mixed | smalltalk), "
            "aggregation (sum | count | top | list | none), target (expense | income | "
            "transfer | any), category_name (exact category name or null), merchant "
            "(substring or null), start_date/end_date (YYYY-MM-DD only when explicit, else null), "
            f"period_hint ({_PERIODS.replace('|none', ', none')}), top_n (1-20 or null)."
        )
        user_prompt = (
            f"User categories: {category_names or ['(none)']}\n"
            f"{wrap_untrusted('question', question, redact=ctx.redact_pii, max_len=1000)}"
        )
        try:
            return await client.chat_structured(
                [
                    {"role": "system", "content": system_prompt},
                    {"role": "user", "content": user_prompt},
                ],
                ChatIntent,
                max_tokens=250,
                timeout=12.0,
            )
        except (AIUnavailableError, AIResponseError):
            pass
    return _heuristic_intent(question, category_names)


def _heuristic_intent(question: str, category_names: list[str] | None = None) -> ChatIntent:
    """Keyword fallback so chat works deterministically without AI."""
    q = question.lower()
    sum_kws = ("how much", "total", "sum", "spend on", "spent on", "spent", "earn", "income", "net")
    if any(kw in q for kw in sum_kws):
        query_type, aggregation = "aggregate", "sum"
    elif any(kw in q for kw in ("how many", "count", "number of")):
        query_type, aggregation = "aggregate", "count"
    elif any(kw in q for kw in ("top", "biggest", "largest", "most expensive")):
        query_type, aggregation = "aggregate", "top"
    else:
        query_type, aggregation = "semantic", "none"

    target = "expense"
    if "net" in q:
        target = "any"
    elif any(kw in q for kw in ("income", "earned", "salary", "revenue", "received")):
        target = "income"
    elif "transfer" in q:
        target = "transfer"

    period_hint = "none"
    if "last month" in q or "previous month" in q:
        period_hint = "last_month"
    elif "this month" in q:
        period_hint = "this_month"
    elif "last 30" in q:
        period_hint = "last_30_days"
    elif "last 90" in q:
        period_hint = "last_90_days"
    elif "this year" in q:
        period_hint = "this_year"
    elif "last year" in q:
        period_hint = "last_year"

    top_n = None
    for word in q.split():
        if word.isdigit() and "top" in q:
            top_n = max(1, min(int(word), 20))
            break

    matched_cat = None
    if category_names:
        for cname in category_names:
            if cname.lower() in q:
                matched_cat = cname
                break

    return ChatIntent(
        query_type=query_type,
        aggregation=aggregation,
        target=target,
        period_hint=period_hint,
        top_n=top_n,
        merchant=None,
        category_name=matched_cat,
    )


def _agg_row_to_dict(target: str, total: int, count: int) -> dict:
    """Fixed sign handling (audit F-06):
    - `expense`: expenses are stored negative in DB -> negate so spend is positive.
    - `income`: stored positive -> keep as-is.
    - `any` / `transfer`: signed sum already represents net cashflow (`income - expense`) -> keep sign!
    """
    value = -total if target == "expense" else total
    return {"total": value, "count": count}


async def run_sql_path(
    session: AsyncSession, user_id: UUID, intent: ChatIntent
) -> dict:
    """Exact aggregates via parameterized, user-scoped queries."""
    profile_prefs = (
        await session.execute(select(Profile.preferences).where(Profile.id == user_id))
    ).scalar_one_or_none()
    cycle_cfg = parse_budget_cycle_config(profile_prefs)
    start, end = resolve_date_range(intent, budget_cycle=cycle_cfg)
    conditions = [Transaction.user_id == user_id]
    if intent.target != "transfer":
        conditions.append(Transaction.transfer_group_id.is_(None))
    if intent.target == "any":
        conditions.append(Transaction.type.in_(["income", "expense"]))
    else:
        conditions.append(Transaction.type == intent.target)
    if start:
        conditions.append(Transaction.date >= datetime(start.year, start.month, start.day))
    if end:
        conditions.append(
            Transaction.date < datetime(end.year, end.month, end.day) + timedelta(days=1)
        )

    category_note = None
    if intent.category_name:
        category_ids = (
            (
                await session.execute(
                    select(Category.id).where(
                        Category.user_id == user_id,
                        func.lower(Category.name) == intent.category_name.strip().lower(),
                    )
                )
            ).scalars().all()
        )
        if category_ids:
            conditions.append(Transaction.category_id.in_(category_ids))
        else:
            category_note = f'No category named "{intent.category_name}" — summing all categories.'
    if intent.merchant:
        conditions.append(Transaction.merchant.ilike(f"%{intent.merchant.strip()}%"))

    result: dict = {
        "resolvedStart": start.isoformat() if start else None,
        "resolvedEnd": end.isoformat() if end else None,
        "categoryNote": category_note,
    }

    if intent.aggregation in ("sum", "count"):
        row = (
            await session.execute(
                select(func.sum(Transaction.amount), func.count()).where(*conditions)
            )
        ).one()
        result["aggregate"] = _agg_row_to_dict(
            intent.target, int(row[0] or 0), int(row[1] or 0)
        )
    elif intent.aggregation in ("top", "list"):
        limit = (intent.top_n or TOP_DEFAULT) if intent.aggregation == "top" else LIST_LIMIT
        rows = (
            (
                await session.execute(
                    select(
                        Transaction.id,
                        Transaction.merchant,
                        Transaction.amount,
                        Transaction.date,
                        Transaction.notes,
                        Transaction.type,
                    )
                    .where(*conditions)
                    .order_by(
                        func.abs(Transaction.amount).desc()
                        if intent.aggregation == "top"
                        else Transaction.date.desc()
                    )
                    .limit(limit)
                )
            ).all()
        )
        result["transactions"] = [
            {
                "id": str(r[0]),
                "merchant": r[1],
                "amount": r[2],
                "date": r[3].date().isoformat() if r[3] else None,
                "notes": r[4],
                "type": r[5],
            }
            for r in rows
        ]
    return result


async def run_semantic_path(
    session: AsyncSession,
    user_id: UUID,
    question: str,
    *,
    privacy_ctx: UserAiPrivacyContext | None = None,
) -> list[dict]:
    return await rag.hybrid_search_transactions(
        session, user_id, question, limit=8, privacy_ctx=privacy_ctx
    )


def _fmt(minor: float | int, currency: str = "") -> str:
    sign = "-" if minor < 0 else ""
    prefix = f"{currency} " if currency else ""
    return f"{sign}{prefix}{abs(minor) / 100:,.2f}"


def _format_facts_for_llm(
    sql: dict, semantic: list[dict], currency: str = "NPR", *, redact: bool = True
) -> dict:
    """Convert raw minor-unit SQL/semantic dicts into pre-formatted major-unit strings
    so the LLM NEVER performs division by 100."""
    formatted_sql: dict[str, Any] = {
        "resolvedStart": sql.get("resolvedStart"),
        "resolvedEnd": sql.get("resolvedEnd"),
        "categoryNote": sql.get("categoryNote"),
    }
    if agg := sql.get("aggregate"):
        formatted_sql["aggregate"] = {
            "totalFormatted": _fmt(agg["total"], currency),
            "count": agg["count"],
        }
    if txns := sql.get("transactions"):
        formatted_sql["transactions"] = [
            {
                "id": t.get("id"),
                "date": t.get("date"),
                "merchant": wrap_untrusted(
                    "merchant", t.get("merchant") or "Unknown", redact=redact, max_len=120
                ),
                "type": t.get("type"),
                "amountFormatted": _fmt(abs(int(t.get("amount") or 0)), currency),
            }
            for t in txns[:15]
        ]

    formatted_sem = [
        {
            "transactionId": s.get("transactionId"),
            "date": s.get("date"),
            "merchant": wrap_untrusted(
                "merchant", s.get("merchant") or "Unknown", redact=redact, max_len=120
            ),
            "category": s.get("categoryName") or "Uncategorized",
            "type": s.get("type"),
            "amountFormatted": _fmt(abs(int(s.get("amount") or 0)), currency),
        }
        for s in semantic[:8]
    ]
    return {"currency": currency, "sqlResult": formatted_sql, "matches": formatted_sem}


def _deterministic_answer(
    intent: ChatIntent, sql: dict, semantic: list[dict], currency: str = ""
) -> str:
    agg = sql.get("aggregate")
    window = (
        f"from {sql['resolvedStart']} to {sql['resolvedEnd']}"
        if sql.get("resolvedStart")
        else "across your history"
    )
    if agg is not None:
        label = intent.target if intent.target != "any" else "net cashflow"
        prefix = f"{sql['categoryNote']} " if sql.get("categoryNote") else ""
        return (
            f"{prefix}Your {label} {window}: {_fmt(agg['total'], currency)} across "
            f"{agg['count']} transaction{'s' if agg['count'] != 1 else ''}."
        ).strip()
    if sql.get("transactions"):
        lines = [f"Found {len(sql['transactions'])} transactions {window}:"]
        lines += [
            f"- {t['date']} {t['merchant'] or 'Unknown'}: {_fmt(abs(t['amount']), currency)} ({t['type']})"
            for t in sql["transactions"][:10]
        ]
        return "\n".join(lines)
    if semantic:
        lines = ["Closest matches from your history:"]
        lines += [
            f"- {h['date']} {h['merchant'] or 'Unknown'}: {_fmt(abs(h['amount']), currency)} "
            f"({h.get('categoryName') or 'Uncategorized'})"
            for h in semantic[:5]
        ]
        return "\n".join(lines)
    return "I couldn't find matching transactions for that question."


async def _synthesis(
    question: str,
    intent: ChatIntent,
    sql: dict,
    semantic: list[dict],
    *,
    currency: str = "NPR",
    privacy_ctx: UserAiPrivacyContext | None = None,
) -> str:
    ctx = privacy_ctx or UserAiPrivacyContext(currency=currency)
    facts = _format_facts_for_llm(sql, semantic, currency=currency, redact=ctx.redact_pii)
    if client.is_ai_allowed(ctx):
        system_prompt = (
            "You are FinSpace's personal-finance assistant. "
            f"{SYSTEM_INJECTION_GUARD}\n"
            "Answer the user's question using ONLY the pre-formatted COMPUTED FACTS JSON. "
            "Amounts are ALREADY formatted in major units with currency — quote them verbatim "
            "and NEVER compute, add, or divide numbers yourself. Keep under 120 words."
        )
        user_prompt = (
            f"{wrap_untrusted('question', question, redact=ctx.redact_pii, max_len=1000)}\n\n"
            f"COMPUTED FACTS (JSON):\n{rag.grounding_json(facts)}\n\n"
            "Respond with plain prose only."
        )
        try:
            return await client.chat_text(
                [
                    {"role": "system", "content": system_prompt},
                    {"role": "user", "content": user_prompt},
                ],
                temperature=0.3,
                max_tokens=400,
                timeout=20.0,
            )
        except (AIUnavailableError, AIResponseError):
            pass
    return _deterministic_answer(intent, sql, semantic, currency=currency)


_GREETINGS = frozenset({
    "hi",
    "hello",
    "hey",
    "yo",
    "sup",
    "good morning",
    "good afternoon",
    "good evening",
    "thanks",
    "thank you",
    "help",
})


_PAGE_HELP_TRIGGERS = (
    "this page",
    "this screen",
    "what is here",
    "what does this page",
    "about this screen",
    "where am i",
    "which page",
    "what page",
    "current page",
    "what about now",
    "and now",
)


async def _deterministic_domain_fallback(
    session: AsyncSession,
    user_id: UUID,
    question: str,
    category_names: list[str],
    *,
    currency: str,
    budget_cycle: BudgetCycleConfig | None,
    privacy_ctx: UserAiPrivacyContext,
    current_path: str | None = None,
    ai_failed_transient: bool = False,
) -> tuple[str, dict, list[dict], str]:
    """Deterministic fallback covering greetings, budgets, upcoming bills, balances, AND SQL/FTS."""
    q = question.lower()
    normalized = re.sub(r"[^\w\s]", "", q).strip()
    if normalized in _GREETINGS:
        msg = (
            "Hello! I can answer questions about your spending by category, top merchants, "
            "monthly budgets, savings goals, IOUs, NEPSE holdings, recurring bills, and account balances "
            "(for example: \"How much did I spend on food this month?\")."
        )
        return msg, {"smalltalk": True}, [], "smalltalk"

    page_ctx = resolve_page_context(current_path)
    if page_ctx and any(phrase in q for phrase in _PAGE_HELP_TRIGGERS):
        route, title, user_desc, _tool_hint = page_ctx
        return (
            f"You are on **{title}** (`{route}`). {user_desc}",
            {"pageContext": route},
            [],
            "page_help",
        )

    if any(kw in q for kw in ("savings goal", "my goals", "goal progress", "target amount", "goal")):
        g_out = await execute_chat_tool(
            session, user_id, "get_savings_goals", {},
            currency=currency, budget_cycle=budget_cycle, privacy_ctx=privacy_ctx,
        )
        goals = g_out.get("goals") or []
        if not goals:
            return "You don't have any savings goals configured yet.", {"goals": g_out}, [], "tool:goals"
        lines = [
            f"Savings goals ({g_out['count']} total · {g_out['activeTotalSaved']} / "
            f"{g_out['activeTotalTarget']} saved):"
        ] + [
            f"- {g['name']}: {g['saved']} / {g['target']} ({g['progressPct']} — {g['status']})"
            for g in goals[:8]
        ]
        return "\n".join(lines), {"goals": g_out}, [], "tool:goals"

    if any(kw in q for kw in ("iou", "who owes", "owe me", "do i owe", "lent", "borrowed")):
        i_out = await execute_chat_tool(
            session, user_id, "get_ious_summary", {},
            currency=currency, budget_cycle=budget_cycle, privacy_ctx=privacy_ctx,
        )
        ious = i_out.get("ious") or []
        if not ious:
            return "You have no open or partial IOUs.", {"ious": i_out}, [], "tool:ious"
        lines = [
            f"IOUs summary — owed to you: {i_out['totalOwedToYou']} · you owe: {i_out['totalYouOwe']}:"
        ] + [
            f"- {u['person']} ({u['direction']}): {u['remaining']} remaining ({u['status']})"
            for u in ious[:8]
        ]
        return "\n".join(lines), {"ious": i_out}, [], "tool:ious"

    if any(kw in q for kw in ("nepse", "portfolio", "stock", "stocks", "holding", "holdings", "share")):
        p_out = await execute_chat_tool(
            session, user_id, "get_investment_portfolio", {},
            currency=currency, budget_cycle=budget_cycle, privacy_ctx=privacy_ctx,
        )
        holdings = p_out.get("holdings") or []
        if not holdings:
            return (
                "You don't have any active NEPSE stock holdings recorded yet.",
                {"portfolio": p_out},
                [],
                "tool:investments",
            )
        lines = [f"Active NEPSE holdings (Total invested: {p_out['totalInvested']}):"] + [
            f"- {h['symbol']}: {h['quantity']} shares @ {h['avgBuyPrice']} (invested {h['totalInvested']})"
            for h in holdings[:10]
        ]
        return "\n".join(lines), {"portfolio": p_out}, [], "tool:investments"

    if any(kw in q for kw in ("budget", "over budget", "envelope", "limit")):
        b_out = await execute_chat_tool(
            session, user_id, "get_budget_status", {},
            currency=currency, budget_cycle=budget_cycle, privacy_ctx=privacy_ctx,
        )
        budgets = b_out.get("budgets") or []
        if not budgets:
            msg = "You don't have any monthly category budgets configured yet."
            return msg, {"budgets": b_out}, [], "tool:budgets"
        lines = ["Current budget status:"] + [
            f"- {b['category']}: {b['spent']} / {b['budget']} ({b['usedPct']} — {b['status'].replace('_', ' ')})"
            for b in budgets[:8]
        ]
        return "\n".join(lines), {"budgets": b_out}, [], "tool:budgets"

    if any(kw in q for kw in ("upcoming", "recurring", "subscription", "subscriptions", "due bill")):
        r_out = await execute_chat_tool(
            session, user_id, "get_upcoming_recurring", {"days_ahead": 30},
            currency=currency, budget_cycle=budget_cycle, privacy_ctx=privacy_ctx,
        )
        upcoming = r_out.get("upcoming") or []
        if not upcoming:
            msg = "No active recurring bills or subscriptions scheduled in the next 30 days."
            return msg, {"recurring": r_out}, [], "tool:recurring"
        lines = ["Upcoming recurring schedules (next 30 days):"] + [
            f"- {u['nextDate']} · {u['merchant']}: {u['amount']} ({u['frequency']})"
            for u in upcoming[:8]
        ]
        return "\n".join(lines), {"recurring": r_out}, [], "tool:recurring"

    if any(kw in q for kw in ("account balance", "balances", "net worth", "how much money do i have")):
        a_out = await execute_chat_tool(
            session, user_id, "get_account_balances", {},
            currency=currency, budget_cycle=budget_cycle, privacy_ctx=privacy_ctx,
        )
        accs = a_out.get("accounts") or []
        lines = [f"Total net balance across active accounts: {a_out['totalNetBalance']}"] + [
            f"- {a['account']} ({a['type']}): {a['balance']}" for a in accs[:8]
        ]
        return "\n".join(lines), {"accounts": a_out}, [], "tool:balances"

    _finance_kws = (
        "spend",
        "spent",
        "expense",
        "income",
        "earn",
        "category",
        "merchant",
        "transaction",
        "find",
        "search",
        "how much",
        "total",
        "top",
        "latest",
        "recent",
    )
    if ai_failed_transient and len(normalized.split()) <= 5 and not any(k in q for k in _finance_kws):
        return (
            "Your AI provider is temporarily rate-limited or unreachable right now. "
            "Try again in a moment, or ask a specific ledger question like "
            "'How much did I spend on food this month?'.",
            {"rateLimited": True},
            [],
            "unavailable",
        )

    intent = await _extract_intent(question, category_names, privacy_ctx=privacy_ctx)
    sql_result: dict = {}
    semantic: list[dict] = []
    if intent.query_type in ("aggregate", "mixed"):
        sql_result = await run_sql_path(session, user_id, intent)
        if intent.query_type == "mixed":
            semantic = await run_semantic_path(session, user_id, question, privacy_ctx=privacy_ctx)
    elif intent.query_type == "semantic":
        semantic = await run_semantic_path(session, user_id, question, privacy_ctx=privacy_ctx)

    answer = await _synthesis(
        question, intent, sql_result, semantic, currency=currency, privacy_ctx=privacy_ctx
    )
    sources = semantic[:5] or sql_result.get("transactions", [])[:5] or []
    return answer, {"intent": intent.model_dump(mode="json"), "sql": sql_result}, sources, intent.query_type


# ---------- primary tool-calling orchestration ----------

# (page_title, clean_user_facing_description, internal_llm_tool_hint)
PAGE_CONTEXT_MAP: dict[str, tuple[str, str, str]] = {
    "/dashboard": (
        "Overview Dashboard",
        "Shows your net worth, KPI cards, recent activity, spending pace, and customizable widgets.",
        "Combine get_account_balances, get_spending_summary, and get_budget_status for questions here.",
    ),
    "/dashboard/transactions": (
        "Transactions Ledger",
        "Lists expenses, income, transfers, quick-add parsing, receipt scanning, presets, and CSV import.",
        "Use search_transactions or get_spending_summary for questions about items shown here.",
    ),
    "/dashboard/budgets": (
        "Monthly Budgets & Recurring",
        "Tracks category spending envelopes, monthly limits, and scheduled recurring bills.",
        "Call get_budget_status or get_upcoming_recurring.",
    ),
    "/dashboard/goals": (
        "Savings Goals",
        "Tracks savings targets, saved progress, and target completion deadlines.",
        "Call get_savings_goals for live figures.",
    ),
    "/dashboard/ious": (
        "People & IOUs",
        "Tracks money lent to or borrowed from contacts, partial repayments, and settlements.",
        "Call get_ious_summary.",
    ),
    "/dashboard/investments": (
        "Investments & NEPSE Overview",
        "Displays Nepal Stock Exchange indices, market breadth, and portfolio performance.",
        "Call get_investment_portfolio.",
    ),
    "/dashboard/investments/portfolios": (
        "Stock Portfolios & Holdings",
        "Manages equity portfolios, Weighted Average Cost (WAC), and realized or unrealized gains.",
        "Call get_investment_portfolio.",
    ),
    "/dashboard/investments/watchlists": (
        "Stock Watchlists",
        "Monitors tracked NEPSE tickers and target price alerts.",
        "",
    ),
    "/dashboard/investments/ipo": (
        "IPO & Offerings Tracker",
        "Shows upcoming and open IPO, FPO, and right share issues in Nepal.",
        "",
    ),
    "/dashboard/reports": (
        "Financial Reports & Forecasting",
        "Shows monthly or quarterly PDF/Markdown reports, anomaly alerts, and spending forecasts.",
        "Use get_spending_summary and get_spending_by_category to explain period drivers.",
    ),
    "/dashboard/accounts": (
        "Accounts & Balances",
        "Manages bank accounts, digital wallets, credit cards, and cash balances.",
        "Call get_account_balances.",
    ),
    "/dashboard/presets": (
        "Transaction Presets",
        "Manages one-tap recurring entry shortcuts.",
        "",
    ),
    "/dashboard/assistant": (
        "AI Finance Assistant (Full Page)",
        "Dedicated workspace for asking questions over your transactions, budgets, goals, IOUs, and NEPSE.",
        "",
    ),
    "/settings": (
        "General Settings",
        "Workspace profile defaults, currency, theme, privacy controls, and backup links.",
        "",
    ),
    "/settings/ai": (
        "AI & Models Settings",
        "Configure Bring-Your-Own-Key credentials, per-task model routing, fallback order, "
        "monthly USD budget caps, PII redaction, and Local-Only mode.",
        "",
    ),
    "/settings/appearance": (
        "Appearance Settings",
        "Controls light/dark theme, accent color, layout density, and sidebar vs. top-bar placement.",
        "",
    ),
    "/settings/dashboard-preferences": (
        "Dashboard Preferences",
        "Configures default landing page, initial date range, account filter, and widget grid layout.",
        "",
    ),
    "/settings/financial-preferences": (
        "Financial Preferences",
        "Sets base currency (e.g. NPR, USD), number formatting, decimal precision, "
        "custom budget cycle start day, and fiscal year.",
        "",
    ),
    "/settings/categories": (
        "Categories Settings",
        "Create, rename, recolor, and organize expense, income, and transfer categories.",
        "",
    ),
    "/settings/connected-accounts": (
        "Connected Accounts Settings",
        "Manages sign-in providers and Plaid bank synchronization.",
        "",
    ),
    "/settings/notifications": (
        "Notification Settings",
        "Configures alerts for budgets, bills, large expenses, and quiet hours.",
        "",
    ),
    "/settings/privacy-security": (
        "Privacy & Security Settings",
        "Manages Private Mode balance masking (Shift+P), password updates, sessions, and deletion.",
        "",
    ),
    "/settings/data-export": (
        "Data & Export Settings",
        "Downloads RFC 4180 CSV statements or a complete JSON backup archive.",
        "",
    ),
    "/help": (
        "Help & Support",
        "Searchable knowledge base, step-by-step walkthroughs (including BYOK & Ollama setup), "
        "and concierge support.",
        "",
    ),
    "/dashboard/help": (
        "Help & Support",
        "Workspace knowledge base, BYOK & Ollama setup guides, and concierge support form.",
        "",
    ),
    "/profile": (
        "User Profile",
        "Manage personal details, avatar, and shortcut links to workspace settings.",
        "",
    ),
}

_PAGE_ROUTE_DIRECTORY = (
    "FinSpace navigation routes: /dashboard (Overview), /dashboard/transactions, "
    "/dashboard/budgets, /dashboard/goals, /dashboard/ious, /dashboard/investments, "
    "/dashboard/reports, /dashboard/accounts, /settings/ai (BYOK API keys & models), "
    "/settings/financial-preferences (currency & cycle), /settings/categories, "
    "/settings/privacy-security (Privacy Mode), /settings/data-export (CSV/JSON), /dashboard/help."
)


def resolve_page_context(current_path: str | None) -> tuple[str, str, str, str] | None:
    """Resolve an untrusted client pathname against the static server allowlist."""
    if not current_path or not isinstance(current_path, str):
        return None
    clean = current_path.split("?", 1)[0].split("#", 1)[0].strip().rstrip("/") or "/"
    if clean in PAGE_CONTEXT_MAP:
        title, user_desc, tool_hint = PAGE_CONTEXT_MAP[clean]
        return clean, title, user_desc, tool_hint
    if clean.startswith("/dashboard/investments/stocks/"):
        title, user_desc, tool_hint = PAGE_CONTEXT_MAP["/dashboard/investments"]
        return "/dashboard/investments", title, user_desc, tool_hint
    return None


def _tool_system_prompt(
    currency: str, category_names: list[str], current_path: str | None = None
) -> str:
    page_ctx = resolve_page_context(current_path)
    if page_ctx:
        route, title, user_desc, tool_hint = page_ctx
        hint_part = f" {tool_hint}" if tool_hint else ""
        page_line = (
            f"CURRENT PAGE: {title} (`{route}`). {user_desc}{hint_part} "
            "If the user says 'this page', 'here', or asks about the current screen, "
            "answer clearly in plain English (never expose internal tool names).\n"
        )
    else:
        page_line = ""
    return (
        "You are FinSpace's personal-finance assistant. "
        f"{SYSTEM_INJECTION_GUARD}\n"
        f"Today is {date.today().isoformat()}. The user's display currency is {currency}. "
        f"Available categories: {category_names or ['(none)']}.\n"
        f"{page_line}"
        f"{_PAGE_ROUTE_DIRECTORY}\n"
        "RULES:\n"
        "1. Always call the provided read-only tools to answer questions about spending, "
        "income, categories, merchants, budgets, savings goals, IOUs, NEPSE investments, "
        "recurring bills, account balances, or specific transactions.\n"
        "2. NEVER invent, estimate, add, subtract, or divide numbers yourself — quote the "
        "exact pre-formatted strings returned by the tools.\n"
        "3. Use conversation history to resolve follow-ups (e.g. 'and the month before?' -> "
        "call the matching tool with `two_months_ago` or shifted explicit dates).\n"
        "4. When answering how to find or configure a feature, cite the exact route path above.\n"
        "5. Never mention internal Python function or tool names to the user; explain in natural language.\n"
        "6. Keep answers concise (under 140 words), clear, and grounded."
    )


async def chat(
    session: AsyncSession,
    user_id: UUID,
    content: str,
    session_id: UUID | None,
    *,
    current_path: str | None = None,
) -> dict:
    prof_row = (
        await session.execute(
            select(Profile.currency, Profile.preferences).where(Profile.id == user_id)
        )
    ).first()
    prof_currency = prof_row[0] if prof_row else None
    prof_prefs = prof_row[1] if prof_row else None
    cycle_cfg = parse_budget_cycle_config(prof_prefs)
    privacy_ctx = await get_user_ai_context(session, user_id)
    currency = (prof_currency or privacy_ctx.currency or "NPR").strip().upper()

    categories = await load_categories(session, user_id)
    category_names = [c["name"] for c in categories]

    chat_session = await get_or_create_session(session, user_id, session_id)
    prior_messages = await _load_recent_history(session, user_id, chat_session.id)

    session.add(
        AiChatMessage(session_id=chat_session.id, user_id=user_id, role="user", content=content)
    )
    if chat_session.title == "New chat":
        await session.execute(
            update(AiChatSession)
            .where(AiChatSession.id == chat_session.id)
            .values(title=content[:60])
        )

    ai_ok = client.is_ai_allowed(privacy_ctx)
    ai_failed_transient = False
    answer = ""
    grounding: dict[str, Any] = {}
    sources: list[dict] = []
    query_type = "tool"

    if ai_ok:
        convo_messages: list[dict[str, Any]] = [
            {
                "role": "system",
                "content": _tool_system_prompt(currency, category_names, current_path),
            },
            *prior_messages,
            {
                "role": "user",
                "content": wrap_untrusted(
                    "user_question", content, redact=privacy_ctx.redact_pii, max_len=2000
                ),
            },
        ]

        async def _exec_tool(t_name: str, t_args: dict[str, Any]) -> dict[str, Any]:
            return await execute_chat_tool(
                session,
                user_id,
                t_name,
                t_args,
                currency=currency,
                budget_cycle=cycle_cfg,
                privacy_ctx=privacy_ctx,
            )

        try:
            with ai_execution_scope(user_id, "chat"):
                answer, tool_records = await client.chat_with_tools(
                    convo_messages, CHAT_TOOLS_SPEC, _exec_tool, timeout=25.0
                )
            citations: list[dict] = []
            for rec in tool_records:
                cits = rec["output"].get("_citations") or []
                citations.extend(cits)
            sources = citations[:5]
            grounding = {
                "mode": "tools",
                "toolsCalled": [
                    {
                        "tool": r["tool"],
                        "args": r["args"],
                        "output": {k: v for k, v in r["output"].items() if not k.startswith("_")},
                    }
                    for r in tool_records
                ],
            }
            query_type = (
                f"tool:{tool_records[0]['tool']}" if tool_records else "smalltalk"
            )
        except (AIUnavailableError, AIResponseError):
            ai_failed_transient = True
            answer = ""

    if not answer:
        answer, fb_grounding, sources, query_type = await _deterministic_domain_fallback(
            session,
            user_id,
            content,
            category_names,
            currency=currency,
            budget_cycle=cycle_cfg,
            privacy_ctx=privacy_ctx,
            current_path=current_path,
            ai_failed_transient=ai_failed_transient,
        )
        grounding = {"mode": "fallback", **fb_grounding}

    session.add(
        AiChatMessage(
            session_id=chat_session.id,
            user_id=user_id,
            role="assistant",
            content=answer,
            grounding=grounding,
        )
    )
    await session.execute(
        update(AiChatSession)
        .where(AiChatSession.id == chat_session.id)
        .values(updated_at=utcnow())
    )
    await session.commit()

    return {
        "sessionId": str(chat_session.id),
        "answer": answer,
        "sources": [
            {
                "transactionId": s.get("transactionId") or s.get("id"),
                "merchant": s.get("merchant"),
                "date": s.get("date"),
                "amount": s.get("amount"),
                "categoryName": s.get("categoryName"),
            }
            for s in sources
        ],
        "queryType": query_type,
        "aiAvailable": ai_ok,
    }


async def stream_chat_events(
    session: AsyncSession,
    user_id: UUID,
    content: str,
    session_id: UUID | None,
    *,
    current_path: str | None = None,
) -> AsyncIterator[str]:
    """Server-Sent Events (`text/event-stream`) generator for progressive chat rendering."""
    turn = await chat(session, user_id, content, session_id, current_path=current_path)
    answer = turn["answer"]
    # Emit compact word-boundary chunks for smooth progressive UI rendering
    words = answer.split(" ")
    chunk_size = 4
    for i in range(0, len(words), chunk_size):
        piece = " ".join(words[i : i + chunk_size])
        if i + chunk_size < len(words):
            piece += " "
        yield f"data: {json.dumps({'type': 'delta', 'delta': piece})}\n\n"
    yield f"data: {json.dumps({'type': 'done', **turn})}\n\n"
