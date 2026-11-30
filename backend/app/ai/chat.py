"""Feature 6: ask questions about financial history — hybrid SQL + RAG chat.

Pipeline (critical for finance accuracy):
1. Intent & filter extraction — LLM structured output (ChatIntent); relative
   periods resolve to exact UTC bounds in Python, never via LLM arithmetic.
2. Deterministic SQL path — parameterized aggregates (sum/count/top/list)
   computed by PostgreSQL, strictly user-scoped.
3. Semantic vector path — pgvector cosine search over transaction_embeddings,
   strictly user-scoped (app/ai/rag.py).
4. Grounded synthesis — the LLM answers using ONLY the exact SQL results and
   retrieved transactions. Without an AI key, a deterministic answer builder
   produces the same facts (the app never depends on the LLM for numbers).
Every turn persists to ai_chat_sessions / ai_chat_messages with the grounding
evidence kept alongside the answer.
"""

import calendar  # noqa: F401 — month helpers reserved for weekly breakdowns
from datetime import date, datetime, timedelta
from uuid import UUID

from sqlalchemy import func, select, update
from sqlalchemy.ext.asyncio import AsyncSession

from app.ai import client, rag
from app.ai.categorizer import load_categories
from app.ai.client import AIResponseError, AIUnavailableError
from app.core.errors import NotFoundError
from app.models import AiChatMessage, AiChatSession, Category, Profile, Transaction
from app.schemas.ai import ChatIntent
from app.utils.dates import BudgetCycleConfig, parse_budget_cycle_config
from app.utils.naive import utcnow

TOP_DEFAULT = 5
LIST_LIMIT = 20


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


# ---------- step 1: intent extraction ----------

_PERIODS = (
    "this_month|last_month|last_30_days|last_90_days|this_year|last_year|all|none"
)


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
    return None, None  # all / none → no date filter


async def _extract_intent(
    question: str, category_names: list[str]
) -> ChatIntent:
    if client.ai_enabled():
        prompt = (
            "You parse questions about a user's financial history into structured "
            f"filters. Today is {date.today().isoformat()}.\n"
            f"The user's categories: {category_names or ['(none)']}\n\n"
            "Return JSON with: query_type (aggregate | semantic | mixed | smalltalk), "
            "aggregation (sum | count | top | list | none), target (expense | income | "
            "transfer | any), category_name (an exact category name or null), merchant "
            "(substring or null), start_date/end_date (YYYY-MM-DD only when the question "
            "states explicit dates, else null), period_hint ("
            f"{_PERIODS.replace('|none', ', none')}) for relative phrases like 'last "
            "month', top_n (1-20 or null for top-N questions).\n\n"
            f"Question: {question!r}"
        )
        try:
            return await client.chat_structured(
                [{"role": "user", "content": prompt}], ChatIntent, max_tokens=250
            )
        except (AIUnavailableError, AIResponseError):
            pass
    return _heuristic_intent(question)


def _heuristic_intent(question: str) -> ChatIntent:
    """Keyword fallback so the chat still works deterministically without AI."""
    q = question.lower()
    if any(kw in q for kw in ("how much", "total", "sum", "spend on", "spent on", "earn", "income")):
        query_type, aggregation = "aggregate", "sum"
    elif any(kw in q for kw in ("how many", "count", "number of")):
        query_type, aggregation = "aggregate", "count"
    elif any(kw in q for kw in ("top", "biggest", "largest", "most expensive")):
        query_type, aggregation = "aggregate", "top"
    else:
        query_type, aggregation = "semantic", "none"

    target = "expense"
    if any(kw in q for kw in ("income", "earned", "salary", "revenue", "received")):
        target = "income"
    if "transfer" in q:
        target = "transfer"

    period_hint = "none"
    if "last month" in q:
        period_hint = "last_month"
    elif "this month" in q:
        period_hint = "this_month"
    elif "this year" in q:
        period_hint = "this_year"
    elif "last year" in q:
        period_hint = "last_year"

    top_n = None
    for word in q.split():
        if word.isdigit() and "top" in q:
            top_n = min(int(word), 20)
            break

    return ChatIntent(
        query_type=query_type,
        aggregation=aggregation,
        target=target,
        period_hint=period_hint,
        top_n=top_n,
        merchant=None,
        category_name=None,
    )


# ---------- step 2: deterministic SQL path ----------

def _agg_row_to_dict(income: bool, total: int, count: int) -> dict:
    value = total if income else -total  # expenses stored negative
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

    result: dict = {"resolvedStart": start.isoformat() if start else None,
                    "resolvedEnd": end.isoformat() if end else None,
                    "categoryNote": category_note}

    if intent.aggregation in ("sum", "count"):
        row = (
            await session.execute(
                select(func.sum(Transaction.amount), func.count()).where(*conditions)
            )
        ).one()
        # SUM(bigint) comes back as Decimal through asyncpg — coerce to int
        # (the minor-units mandate) or JSONB grounding persistence fails.
        result["aggregate"] = _agg_row_to_dict(
            intent.target == "income", int(row[0] or 0), int(row[1] or 0)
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


# ---------- step 3+4: semantic path + grounded synthesis ----------

async def run_semantic_path(
    session: AsyncSession, user_id: UUID, question: str
) -> list[dict]:
    if not client.ai_enabled():
        return []
    try:
        query_vector = (await client.embed_texts([question]))[0]
    except (AIUnavailableError, AIResponseError):
        return []
    return await rag.search_similar(session, user_id, query_vector)


def _fmt(minor: float | int) -> str:
    return f"{minor / 100:,.2f}"


def _deterministic_answer(intent: ChatIntent, sql: dict, semantic: list[dict]) -> str:
    agg = sql.get("aggregate")
    window = (
        f"from {sql['resolvedStart']} to {sql['resolvedEnd']}"
        if sql.get("resolvedStart")
        else "across your whole history"
    )
    if agg:
        label = intent.target if intent.target != "any" else "net activity"
        prefix = sql.get("categoryNote") or ""
        return (
            f"{prefix}Your {label} {window}: {_fmt(agg['total'])} across "
            f"{agg['count']} transaction{'s' if agg['count'] != 1 else ''}."
        ).strip()
    if sql.get("transactions"):
        lines = [f"Found {len(sql['transactions'])} transactions {window}:"]
        lines += [
            f"- {t['date']} {t['merchant'] or 'Unknown'}: {_fmt(abs(t['amount']))} ({t['type']})"
            for t in sql["transactions"][:10]
        ]
        return "\n".join(lines)
    if semantic:
        lines = ["Closest matches from your history:"]
        lines += [
            f"- {h['date']} {h['merchant'] or 'Unknown'}: {_fmt(abs(h['amount']))} "
            f"({h['categoryName'] or 'Uncategorized'})"
            for h in semantic[:5]
        ]
        return "\n".join(lines)
    return "I couldn't find matching transactions for that question."


async def _synthesis(
    question: str, intent: ChatIntent, sql: dict, semantic: list[dict]
) -> str:
    facts = {"sqlResult": sql, "semanticMatches": semantic}
    if client.ai_enabled():
        prompt = (
            "You are a personal-finance assistant. Answer the user's question using "
            "ONLY the computed facts below — cite specific dates, merchants, and "
            "amounts from them. Amounts are integer minor units (divide by 100 for "
            "display). NEVER compute new aggregates yourself; if a number is not in "
            "the facts, say you don't have it. Keep the answer under 120 words.\n\n"
            f"USER QUESTION: {question!r}\n\n"
            f"COMPUTED FACTS (JSON):\n{rag.grounding_json(facts)}\n\n"
            "Respond with plain prose only."
        )
        try:
            return await client.chat_text(
                [{"role": "user", "content": prompt}], temperature=0.3, max_tokens=400
            )
        except (AIUnavailableError, AIResponseError):
            pass
    return _deterministic_answer(intent, sql, semantic)


# ---------- orchestration ----------

async def chat(session: AsyncSession, user_id: UUID, content: str, session_id: UUID | None) -> dict:
    categories = await load_categories(session, user_id)
    category_names = [c["name"] for c in categories]

    chat_session = await get_or_create_session(session, user_id, session_id)
    session.add(
        AiChatMessage(session_id=chat_session.id, user_id=user_id, role="user", content=content)
    )
    if chat_session.title == "New chat":
        await session.execute(
            update(AiChatSession)
            .where(AiChatSession.id == chat_session.id)
            .values(title=content[:60])
        )

    intent = await _extract_intent(content, category_names)
    sql_result: dict = {}
    semantic: list[dict] = []

    if intent.query_type in ("aggregate", "mixed"):
        sql_result = await run_sql_path(session, user_id, intent)
        if intent.query_type == "mixed":
            semantic = await run_semantic_path(session, user_id, content)
    elif intent.query_type == "semantic":
        semantic = await run_semantic_path(session, user_id, content)
    # smalltalk → no data paths; the synthesis answers conversationally

    answer = await _synthesis(content, intent, sql_result, semantic)
    grounding = {"intent": intent.model_dump(mode="json"), "sql": sql_result, "semantic": semantic[:5]}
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

    sources = semantic[:5] or sql_result.get("transactions", [])[:5] or []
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
        "queryType": intent.query_type,
        "aiAvailable": bool(client.ai_enabled()),
    }
