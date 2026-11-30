"""Feature 2: automatic transaction categorization.

Cheapest-first pipeline, always scoped to the authenticated user:
1. Feedback cache (ai_category_corrections) — merchants the user corrected.
2. Merchant history — the dominant category the user already assigns to that
   merchant (free, and self-improving as they use the app).
3. LLM structured output constrained to the user's real category names.
4. Deterministic keyword rules (shared table from ai_service) as fallback.

The LLM only classifies; it can never invent a category — the choice is
resolved against the user's categories in Python before anything is stored.
"""

import asyncio
from uuid import UUID

from sqlalchemy import func, select, update
from sqlalchemy.dialects.postgresql import insert as pg_insert
from sqlalchemy.ext.asyncio import AsyncSession

from app.ai import client
from app.ai.client import AIResponseError, AIUnavailableError
from app.core.cache import app_cache
from app.core.database import SessionLocal
from app.core.errors import NotFoundError, ValidationError
from app.models import AiCategoryCorrection, Category, Transaction
from app.schemas.ai import LLMCategoryChoice
from app.services.ai_service import _RULES
from app.utils.naive import utcnow

MAX_BULK = 100
_LLM_CONCURRENCY = 5

# Normalized-merchant SQL expression shared by the history lookups.
_NORM_MERCHANT = func.lower(func.trim(func.coalesce(Transaction.merchant, "")))


def _norm(merchant: str | None) -> str:
    return (merchant or "").strip().lower()


async def load_categories(session: AsyncSession, user_id: UUID) -> list[dict]:
    rows = (
        await session.execute(
            select(Category.id, Category.name, Category.type).where(
                Category.user_id == user_id
            )
        )
    ).all()
    return [{"id": r[0], "name": r[1], "type": r[2]} for r in rows]


async def get_correction(session: AsyncSession, user_id: UUID, norm: str) -> UUID | None:
    return (
        await session.execute(
            select(AiCategoryCorrection.category_id).where(
                AiCategoryCorrection.user_id == user_id,
                AiCategoryCorrection.merchant == norm,
            )
        )
    ).scalar_one_or_none()


async def get_merchant_history(
    session: AsyncSession, user_id: UUID, norm: str
) -> UUID | None:
    """Dominant category among the user's own past transactions for a merchant."""
    return (
        await session.execute(
            select(Transaction.category_id)
            .where(
                Transaction.user_id == user_id,
                Transaction.category_id.isnot(None),
                Transaction.type.in_(["income", "expense"]),
                _NORM_MERCHANT == norm,
            )
            .group_by(Transaction.category_id)
            .order_by(func.count().desc())
            .limit(1)
        )
    ).scalar_one_or_none()


async def get_history_map(
    session: AsyncSession, user_id: UUID, merchants: set[str]
) -> dict[str, UUID]:
    """merchant → dominant past category, one grouped query (bulk path)."""
    rows = (
        await session.execute(
            select(_NORM_MERCHANT, Transaction.category_id, func.count().label("n"))
            .where(
                Transaction.user_id == user_id,
                Transaction.category_id.isnot(None),
                Transaction.type.in_(["income", "expense"]),
                Transaction.merchant.isnot(None),
                _NORM_MERCHANT.in_(merchants),
            )
            .group_by(_NORM_MERCHANT, Transaction.category_id)
            .order_by(func.count().desc())
        )
    ).all()
    history: dict[str, UUID] = {}
    for merchant_norm, category_id, _n in rows:
        history.setdefault(merchant_norm, category_id)
    return history


def _match_category(categories: list[dict], category_id: UUID | None) -> dict | None:
    return next((c for c in categories if c["id"] == category_id), None)


def _result(category: dict | None, confidence: float, reasoning: str, source: str) -> dict:
    return {
        "categoryId": str(category["id"]) if category else None,
        "categoryName": category["name"] if category else None,
        "confidence": round(confidence, 2),
        "reasoning": reasoning,
        "source": source,
    }


def _rules_fallback(
    merchant: str, description: str | None, categories: list[dict], txn_type: str
) -> dict:
    lower = f"{merchant} {description or ''}".lower()
    for keywords, cat_name in _RULES:
        if any(kw in lower for kw in keywords):
            match = next(
                (c for c in categories if c["name"].lower() == cat_name.lower()), None
            )
            if match:
                return _result(match, 0.85, f'Matched merchant keywords "{merchant}"', "rules")
    default = next((c for c in categories if c["type"] == txn_type), None)
    return _result(default, 0.3, "No confident match — default fallback", "none")


async def _llm_choice(
    merchant: str,
    description: str | None,
    amount: int | None,
    txn_type: str,
    categories: list[dict],
) -> dict | None:
    if not client.ai_enabled() or not categories:
        return None
    names = [c["name"] for c in categories if c["type"] == txn_type] or [
        c["name"] for c in categories
    ]
    amount_major = f"{amount / 100:.2f}" if amount is not None else "unknown"
    prompt = (
        "You are a financial transaction categorization engine. Classify the "
        "transaction into exactly ONE of these category names (or null if none "
        f"plausibly fits):\n{names}\n\n"
        f"Merchant: {merchant!r}\n"
        f"Description: {description or 'none'!r}\n"
        f"Amount: {amount_major}\n"
        f"Type: {txn_type}\n\n"
        'Respond with JSON: {"category_name": "<exact name or null>", '
        '"confidence": <0-1>, "reasoning": "<one short sentence>"}'
    )
    try:
        choice = await client.chat_structured(
            [{"role": "user", "content": prompt}], LLMCategoryChoice, max_tokens=150
        )
    except (AIUnavailableError, AIResponseError):
        return None
    match = next(
        (
            c
            for c in categories
            if c["name"].lower() == (choice.category_name or "").strip().lower()
        ),
        None,
    )
    if not match:
        return None
    return _result(match, choice.confidence, choice.reasoning or "AI classified", "ai")


async def categorize_transaction(
    session: AsyncSession,
    user_id: UUID,
    *,
    merchant: str,
    description: str | None = None,
    amount: int | None = None,
    txn_type: str = "expense",
    categories: list[dict] | None = None,
    correction: UUID | None = None,
    history: UUID | None = None,
) -> dict:
    """Full pipeline for one transaction. Context maps (categories / correction
    / history) may be pre-fetched by bulk callers to avoid N+1 queries."""
    norm = _norm(merchant)
    if not norm:
        return _result(None, 0, "No merchant to classify", "none")

    if categories is None:
        categories = await load_categories(session, user_id)
    if correction is None:
        correction = await get_correction(session, user_id, norm)
    if correction is not None:
        return _result(
            _match_category(categories, correction),
            0.95,
            "You previously chose this category for this merchant",
            "cache",
        )
    if history is None:
        history = await get_merchant_history(session, user_id, norm)
    if history is not None:
        return _result(
            _match_category(categories, history),
            0.9,
            "Matches how you've categorized this merchant before",
            "history",
        )

    ai_result = await _llm_choice(merchant, description, amount, txn_type, categories)
    if ai_result:
        return ai_result
    return _rules_fallback(merchant, description, categories, txn_type)


async def record_correction(
    session: AsyncSession, user_id: UUID, merchant: str, category_id: UUID
) -> None:
    """Upsert the merchant→category correction (learns from manual choices)."""
    norm = _norm(merchant)
    if not norm:
        raise ValidationError("Merchant name is required")
    owned = (
        await session.execute(
            select(Category.id).where(Category.id == category_id, Category.user_id == user_id)
        )
    ).scalar_one_or_none()
    if not owned:
        raise NotFoundError("Category not found or access denied")

    stmt = pg_insert(AiCategoryCorrection).values(
        user_id=user_id, merchant=norm, category_id=category_id
    )
    stmt = stmt.on_conflict_do_update(
        index_elements=["user_id", "merchant"],
        set_={"category_id": stmt.excluded.category_id, "created_at": utcnow()},
    )
    await session.execute(stmt)


async def bulk_categorize_uncategorized(
    session: AsyncSession, user_id: UUID, limit: int = MAX_BULK
) -> dict:
    """Auto-categorize the user's uncategorized (non-transfer) transactions."""
    txns = (
        (
            await session.execute(
                select(Transaction)
                .where(
                    Transaction.user_id == user_id,
                    Transaction.category_id.is_(None),
                    Transaction.type.in_(["income", "expense"]),
                )
                .order_by(Transaction.date.desc())
                .limit(limit)
            )
        )
        .scalars()
        .all()
    )
    if not txns:
        return {"updated": 0, "skipped": 0, "remaining": 0}

    categories = await load_categories(session, user_id)
    merchants = {_norm(t.merchant) for t in txns if t.merchant}
    merchants.discard("")

    corrections: dict[str, UUID] = {}
    if merchants:
        corrections = {
            r[0]: r[1]
            for r in (
                await session.execute(
                    select(
                        AiCategoryCorrection.merchant,
                        AiCategoryCorrection.category_id,
                    ).where(
                        AiCategoryCorrection.user_id == user_id,
                        AiCategoryCorrection.merchant.in_(merchants),
                    )
                )
            ).all()
        }
    history = await get_history_map(session, user_id, merchants) if merchants else {}

    sem = asyncio.Semaphore(_LLM_CONCURRENCY)

    async def one(txn: Transaction) -> dict:
        norm = _norm(txn.merchant)
        if not norm:
            return _result(None, 0, "No merchant to classify", "none")
        if norm in corrections:
            return _result(
                _match_category(categories, corrections[norm]),
                0.95,
                "You previously chose this category for this merchant",
                "cache",
            )
        if norm in history:
            return _result(
                _match_category(categories, history[norm]),
                0.9,
                "Matches how you've categorized this merchant before",
                "history",
            )
        async with sem:
            merchant = txn.merchant or ""
            return await _llm_choice(
                merchant, txn.notes, abs(txn.amount), txn.type, categories
            ) or _rules_fallback(merchant, txn.notes, categories, txn.type)

    results = await asyncio.gather(*(one(t) for t in txns))

    updated = 0
    for txn, result in zip(txns, results, strict=True):
        if result["categoryId"]:
            await session.execute(
                update(Transaction)
                .where(Transaction.id == txn.id, Transaction.user_id == user_id)
                .values(category_id=UUID(result["categoryId"]), updated_at=utcnow())
            )
            updated += 1
    await session.commit()
    if updated > 0:
        app_cache.invalidate(f"dashboard:{user_id}")
    return {
        "updated": updated,
        "skipped": len(txns) - updated,
        "remaining": len(txns) - updated,
    }


async def background_after_save(
    transaction_id: UUID, user_id: UUID, merchant: str | None, category_id: UUID | None
) -> None:
    """Post-response hook on transaction create/update: learn the user's manual
    category choice, or fill a missing category via the pipeline. Opens its own
    session (the request session is closed by then) and never raises."""
    if not merchant or not merchant.strip():
        return
    async with SessionLocal() as session:
        try:
            if category_id:
                await record_correction(session, user_id, merchant, category_id)
            else:
                result = await categorize_transaction(session, user_id, merchant=merchant)
                if result["categoryId"]:
                    await session.execute(
                        update(Transaction)
                        .where(
                            Transaction.id == transaction_id,
                            Transaction.user_id == user_id,
                        )
                        .values(category_id=UUID(result["categoryId"]), updated_at=utcnow())
                    )
            await session.commit()
        except Exception:
            await session.rollback()
