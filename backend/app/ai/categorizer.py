"""Feature 2: automatic transaction categorization (Rules-before-LLM pipeline).

Strict cheapest-first, deterministic-first pipeline scoped to the authenticated user:
1. Learned user overrides (`ai_category_corrections`, exact + POS-normalized key) -> `cache`
2. User merchant history (dominant past category for this merchant) -> `history`
3. Unified merchant & keyword dictionary -> `rules`
4. Fuzzy match (`SequenceMatcher >= 0.86` against user corrections, history & dictionary) -> `fuzzy`
5. LLM structured output (`LLMCategoryChoice` / batched `BatchCategoryChoices`) -> `ai`
6. Safe fallback -> `categoryId=None, source="none"` (NEVER corrupts transactions
   with an arbitrary first category).
"""

import difflib
import re
from uuid import UUID

from sqlalchemy import func, select, update
from sqlalchemy.dialects.postgresql import insert as pg_insert
from sqlalchemy.ext.asyncio import AsyncSession

from app.ai import client
from app.ai.client import AIResponseError, AIUnavailableError, content_cache_key
from app.ai.privacy import (
    SYSTEM_INJECTION_GUARD,
    UserAiPrivacyContext,
    get_user_ai_context,
    wrap_untrusted,
)
from app.ai.router import ai_execution_scope
from app.core.cache import app_cache
from app.core.database import SessionLocal
from app.core.errors import NotFoundError, ValidationError
from app.models import AiCategoryCorrection, Category, Transaction
from app.schemas.ai import BatchCategoryChoices, LLMCategoryChoice
from app.utils.naive import utcnow

MAX_BULK = 100
_BATCH_LLM_SIZE = 25
_FUZZY_THRESHOLD = 0.86
_MIN_AI_CONFIDENCE = 0.5

# Normalized-merchant SQL expression shared by the history lookups.
_NORM_MERCHANT = func.lower(func.trim(func.coalesce(Transaction.merchant, "")))

# Strip POS prefixes, card terminal tags, reference numbers, and trailing store IDs.
_POS_PREFIX_RE = re.compile(
    r"^(?:(?:pos|purchase|debit|card|qr|fonepay|esewa|khalti|txn|payment|pay)\b[\s:\-*#]*)+",
    re.IGNORECASE,
)
_NOISE_TOKENS_RE = re.compile(r"(?:#\S+|\b\d{3,}\b|[^\w\s&'-])", re.UNICODE)
_MULTISPACE_RE = re.compile(r"\s+")

# Unified merchant & keyword rules (merged from legacy ai_service._RULES + quick-add parser).
MERCHANT_KEYWORD_RULES: list[tuple[list[str], list[str], str]] = [
    (
        [
            "grocery", "groceries", "supermarket", "mart", "bhatbhateni", "bigmart",
            "salesberry", "walmart", "trader joe", "costco", "whole foods", "aldi",
            "kroger", "vegetable", "vegetables", "fruit", "meat", "milk", "bakery",
        ],
        ["Groceries & Food", "Groceries", "Food & Drink", "Food"],
        "expense",
    ),
    (
        [
            "restaurant", "cafe", "coffee", "espresso", "latte", "tea", "chai",
            "starbucks", "himalayan java", "mcdonald", "kfc", "burger", "pizza",
            "momo", "lunch", "dinner", "breakfast", "brunch", "bar", "kitchen",
            "diner", "bhoj", "foodmandu", "doordash", "ubereats",
        ],
        ["Dining & Drinks", "Dining", "Food & Drink", "Restaurants", "Food"],
        "expense",
    ),
    (
        [
            "fuel", "petrol", "diesel", "gas", "uber", "lyft", "pathao", "indrive",
            "taxi", "cab", "bus", "parking", "toll", "subway", "transit", "metro",
            "flight", "buddha air", "yeti airlines", "shree airlines", "train",
        ],
        ["Transportation", "Transport", "Travel"],
        "expense",
    ),
    (
        ["rent", "mortgage", "apartment", "housing", "lease", "landlord", "hoa"],
        ["Housing & Rent", "Housing", "Rent"],
        "expense",
    ),
    (
        [
            "electricity", "electric", "water", "internet", "wifi", "worldlink",
            "vianet", "classictech", "subisu", "dishhome", "nea", "khanepani",
            "utility", "utilities", "telecom", "ntc", "ncell", "recharge", "topup",
        ],
        ["Utilities & Bills", "Utilities", "Bills"],
        "expense",
    ),
    (
        [
            "netflix", "spotify", "youtube", "cinema", "qfx", "steam", "game",
            "movie", "theatre", "concert", "hulu", "disney", "prime video",
        ],
        ["Entertainment", "Subscriptions"],
        "expense",
    ),
    (
        [
            "hospital", "pharmacy", "medicine", "meds", "clinic", "dental",
            "dentist", "doctor", "lab", "gym", "fitness", "wellness",
        ],
        ["Health & Wellness", "Health", "Healthcare", "Medical"],
        "expense",
    ),
    (
        [
            "amazon", "daraz", "ebay", "flipkart", "target", "ikea", "cloth",
            "apparel", "shoes", "electronics", "apple store",
        ],
        ["Shopping", "Retail"],
        "expense",
    ),
    (
        ["salary", "payroll", "wages", "employer", "stipend", "paycheck", "remittance"],
        ["Salary & Wages", "Salary", "Income"],
        "income",
    ),
    (
        ["dividend", "nepse", "interest", "capital gain", "t-bill", "debenture"],
        ["Investments & Dividends", "Investments", "Dividends"],
        "income",
    ),
    (
        ["freelance", "upwork", "fiverr", "contract", "consulting", "client"],
        ["Freelance & Extra", "Freelance", "Other Income"],
        "income",
    ),
]


def _norm(merchant: str | None) -> str:
    return (merchant or "").strip().lower()


def normalize_merchant_key(merchant: str | None) -> str:
    """Clean POS clutter (`UBER *TRIP #84921` -> `uber`) while keeping raw fallback."""
    raw = _norm(merchant)
    if not raw:
        return ""
    cleaned = _POS_PREFIX_RE.sub("", raw)
    cleaned = _NOISE_TOKENS_RE.sub(" ", cleaned)
    cleaned = _MULTISPACE_RE.sub(" ", cleaned).strip()
    return cleaned or raw


async def load_categories(session: AsyncSession, user_id: UUID) -> list[dict]:
    rows = (
        await session.execute(
            select(Category.id, Category.name, Category.type).where(
                Category.user_id == user_id
            )
        )
    ).all()
    return [{"id": r[0], "name": r[1], "type": r[2]} for r in rows]


async def get_corrections_map(session: AsyncSession, user_id: UUID) -> dict[str, UUID]:
    """Load all learned user merchant->category overrides (typically tens of rows)."""
    rows = (
        await session.execute(
            select(AiCategoryCorrection.merchant, AiCategoryCorrection.category_id).where(
                AiCategoryCorrection.user_id == user_id
            )
        )
    ).all()
    out: dict[str, UUID] = {}
    for merchant_str, category_id in rows:
        out[merchant_str] = category_id
        clean_k = normalize_merchant_key(merchant_str)
        if clean_k:
            out.setdefault(clean_k, category_id)
    return out


async def get_correction(session: AsyncSession, user_id: UUID, norm: str) -> UUID | None:
    clean_k = normalize_merchant_key(norm)
    keys = list({k for k in (norm, clean_k) if k})
    if not keys:
        return None
    rows = (
        await session.execute(
            select(AiCategoryCorrection.merchant, AiCategoryCorrection.category_id).where(
                AiCategoryCorrection.user_id == user_id,
                AiCategoryCorrection.merchant.in_(keys),
            )
        )
    ).all()
    by_key = {r[0]: r[1] for r in rows}
    return by_key.get(norm) or by_key.get(clean_k)


async def get_history_map(
    session: AsyncSession, user_id: UUID, merchants: set[str] | None = None
) -> dict[str, UUID]:
    """merchant -> dominant past category across user's categorized ledger."""
    conditions = [
        Transaction.user_id == user_id,
        Transaction.category_id.isnot(None),
        Transaction.type.in_(["income", "expense"]),
        Transaction.transfer_group_id.is_(None),
        Transaction.merchant.isnot(None),
    ]
    if merchants is not None:
        if not merchants:
            return {}
        conditions.append(_NORM_MERCHANT.in_(merchants))

    rows = (
        await session.execute(
            select(_NORM_MERCHANT, Transaction.category_id, func.count().label("n"))
            .where(*conditions)
            .group_by(_NORM_MERCHANT, Transaction.category_id)
            .order_by(func.count().desc())
        )
    ).all()
    history: dict[str, UUID] = {}
    for merchant_norm, category_id, _n in rows:
        if not merchant_norm:
            continue
        history.setdefault(merchant_norm, category_id)
        clean_k = normalize_merchant_key(merchant_norm)
        if clean_k:
            history.setdefault(clean_k, category_id)
    return history


async def get_merchant_history(
    session: AsyncSession, user_id: UUID, norm: str
) -> UUID | None:
    """Dominant category among the user's own past transactions for a merchant."""
    exact = (
        await session.execute(
            select(Transaction.category_id)
            .where(
                Transaction.user_id == user_id,
                Transaction.category_id.isnot(None),
                Transaction.type.in_(["income", "expense"]),
                Transaction.transfer_group_id.is_(None),
                _NORM_MERCHANT == norm,
            )
            .group_by(Transaction.category_id)
            .order_by(func.count().desc())
            .limit(1)
        )
    ).scalar_one_or_none()
    return exact


def _match_category(categories: list[dict], category_id: UUID | str | None) -> dict | None:
    if category_id is None:
        return None
    target = str(category_id)
    return next((c for c in categories if str(c["id"]) == target), None)


def _result(category: dict | None, confidence: float, reasoning: str, source: str) -> dict:
    return {
        "categoryId": str(category["id"]) if category else None,
        "categoryName": category["name"] if category else None,
        "confidence": round(confidence, 2) if category else 0.0,
        "reasoning": reasoning,
        "source": source if category else "none",
    }


def _rules_match(
    merchant: str, description: str | None, categories: list[dict], txn_type: str
) -> dict | None:
    """Deterministic keyword dictionary check. Returns None if no rule matches."""
    haystack = f" {normalize_merchant_key(merchant)} {_norm(merchant)} {_norm(description)} "
    typed_cats = [c for c in categories if c["type"] == txn_type] or categories

    for keywords, candidate_names, rule_type in MERCHANT_KEYWORD_RULES:
        if txn_type in ("income", "expense") and rule_type != txn_type:
            # Allow cross-type match only if the user has no categories of that rule_type
            pass
        matched_kw = next(
            (
                kw
                for kw in keywords
                if (f" {kw} " in haystack or kw in haystack.strip())
            ),
            None,
        )
        if not matched_kw:
            continue
        for candidate in candidate_names:
            match = next(
                (c for c in typed_cats if c["name"].lower() == candidate.lower()),
                None,
            ) or next(
                (c for c in categories if c["name"].lower() == candidate.lower()),
                None,
            )
            if match:
                return _result(
                    match, 0.85, f'Matched merchant keyword "{matched_kw}"', "rules"
                )

    # Also match direct user category name appearing inside merchant/description
    for cat in typed_cats:
        cname = cat["name"].strip().lower()
        if len(cname) >= 4 and cname in haystack:
            return _result(cat, 0.84, f'Matched category name "{cat["name"]}"', "rules")

    return None


def _rules_fallback(
    merchant: str, description: str | None, categories: list[dict], txn_type: str
) -> dict:
    """Safe terminal fallback: returns `categoryId=None` when nothing matches."""
    matched = _rules_match(merchant, description, categories, txn_type)
    if matched:
        return matched
    return _result(None, 0.0, "No confident category match found", "none")


def _fuzzy_match(
    merchant: str,
    categories: list[dict],
    txn_type: str,
    known_merchant_to_cat: dict[str, UUID],
) -> dict | None:
    """Fuzzy match (`SequenceMatcher >= 0.86`) against user's known merchants & rule tokens."""
    clean = normalize_merchant_key(merchant)
    if len(clean) < 3:
        return None

    best_ratio = 0.0
    best_cat: dict | None = None
    best_label = ""

    for known_key, cat_id in known_merchant_to_cat.items():
        if not known_key or len(known_key) < 3:
            continue
        ratio = difflib.SequenceMatcher(None, clean, known_key).ratio()
        if ratio >= _FUZZY_THRESHOLD and ratio > best_ratio:
            cat = _match_category(categories, cat_id)
            if cat:
                best_ratio = ratio
                best_cat = cat
                best_label = known_key

    if best_cat is not None:
        return _result(
            best_cat,
            round(min(0.89, best_ratio), 2),
            f'Fuzzy-matched similar merchant "{best_label}"',
            "fuzzy",
        )

    typed_cats = [c for c in categories if c["type"] == txn_type] or categories
    tokens = [tok for tok in clean.split() if len(tok) >= 4]
    for keywords, candidate_names, _rule_type in MERCHANT_KEYWORD_RULES:
        for kw in keywords:
            if len(kw) < 4:
                continue
            for candidate_str in (clean, *tokens):
                ratio = difflib.SequenceMatcher(None, candidate_str, kw).ratio()
                if ratio >= _FUZZY_THRESHOLD and ratio > best_ratio:
                    for cname in candidate_names:
                        cat = next(
                            (c for c in typed_cats if c["name"].lower() == cname.lower()),
                            None,
                        )
                        if cat:
                            best_ratio = ratio
                            best_cat = cat
                            best_label = kw
                            break

    if best_cat is not None:
        return _result(
            best_cat,
            round(min(0.84, best_ratio), 2),
            f'Fuzzy-matched keyword "{best_label}"',
            "fuzzy",
        )
    return None


async def _llm_choice(
    merchant: str,
    description: str | None,
    amount: int | None,
    txn_type: str,
    categories: list[dict],
    *,
    privacy_ctx: UserAiPrivacyContext | None = None,
) -> dict | None:
    if not client.is_ai_allowed(privacy_ctx) or not categories:
        return None
    redact = privacy_ctx.redact_pii if privacy_ctx else True
    names = [c["name"] for c in categories if c["type"] == txn_type] or [
        c["name"] for c in categories
    ]
    amount_major = f"{abs(amount) / 100:.2f}" if amount is not None else "unknown"
    system_prompt = (
        "You are a financial transaction categorization engine. "
        f"{SYSTEM_INJECTION_GUARD}\n"
        "Classify the transaction into ONE exact category name from the allowed list, "
        "or null if none plausibly fits."
    )
    user_prompt = (
        f"Allowed categories ({txn_type}): {names}\n"
        f"{wrap_untrusted('merchant', merchant, redact=redact, max_len=255)}\n"
        f"{wrap_untrusted('description', description or '', redact=redact, max_len=500)}\n"
        f"Amount (major units): {amount_major}\n"
        f"Type: {txn_type}\n"
    )
    ck = content_cache_key(
        "categorize_v2",
        {"m": normalize_merchant_key(merchant), "d": _norm(description), "t": txn_type, "cats": names},
    )
    try:
        choice = await client.chat_structured(
            [
                {"role": "system", "content": system_prompt},
                {"role": "user", "content": user_prompt},
            ],
            LLMCategoryChoice,
            max_tokens=150,
            timeout=10.0,
            cache_key=ck,
            cache_ttl=1800.0,
        )
    except (AIUnavailableError, AIResponseError):
        return None

    if choice.confidence < _MIN_AI_CONFIDENCE or not choice.category_name:
        return None

    typed_cats = [c for c in categories if c["type"] == txn_type] or categories
    target_name = choice.category_name.strip().lower()
    match = next(
        (c for c in typed_cats if c["name"].lower() == target_name), None
    ) or next(
        (c for c in categories if c["name"].lower() == target_name), None
    )
    if not match:
        return None
    return _result(match, choice.confidence, choice.reasoning or "AI classified", "ai")


async def _llm_batch_choices(
    items: list[dict],
    categories: list[dict],
    *,
    privacy_ctx: UserAiPrivacyContext | None = None,
) -> dict[int, dict]:
    """Classify up to `_BATCH_LLM_SIZE` unique unknown transactions in ONE LLM call."""
    if not items or not client.is_ai_allowed(privacy_ctx) or not categories:
        return {}
    redact = privacy_ctx.redact_pii if privacy_ctx else True
    expense_names = [c["name"] for c in categories if c["type"] == "expense"]
    income_names = [c["name"] for c in categories if c["type"] == "income"]

    lines = []
    for idx, item in enumerate(items):
        amt_str = f"{abs(item['amount']) / 100:.2f}" if item.get("amount") is not None else "unknown"
        lines.append(
            f"{idx}. type={item['type']} amount={amt_str} "
            f"{wrap_untrusted('merchant', item['merchant'], redact=redact, max_len=160)} "
            f"{wrap_untrusted('notes', item.get('description') or '', redact=redact, max_len=200)}"
        )

    system_prompt = (
        "You classify batches of personal finance transactions into exact user category names. "
        f"{SYSTEM_INJECTION_GUARD}\n"
        "Use expense categories for type=expense and income categories for type=income. "
        "Set category_name to null when uncertain."
    )
    user_prompt = (
        f"Expense categories: {expense_names}\n"
        f"Income categories: {income_names}\n\n"
        "Transactions:\n" + "\n".join(lines)
    )
    try:
        batch_out = await client.chat_structured(
            [
                {"role": "system", "content": system_prompt},
                {"role": "user", "content": user_prompt},
            ],
            BatchCategoryChoices,
            max_tokens=1200,
            timeout=20.0,
        )
    except (AIUnavailableError, AIResponseError):
        return {}

    resolved: dict[int, dict] = {}
    for entry in batch_out.items:
        if not (0 <= entry.index < len(items)):
            continue
        if entry.confidence < _MIN_AI_CONFIDENCE or not entry.category_name:
            continue
        tx_type = items[entry.index]["type"]
        typed_cats = [c for c in categories if c["type"] == tx_type] or categories
        cname = entry.category_name.strip().lower()
        match = next((c for c in typed_cats if c["name"].lower() == cname), None) or next(
            (c for c in categories if c["name"].lower() == cname), None
        )
        if match:
            resolved[entry.index] = _result(
                match, entry.confidence, entry.reasoning or "AI classified", "ai"
            )
    return resolved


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
    known_map: dict[str, UUID] | None = None,
    privacy_ctx: UserAiPrivacyContext | None = None,
) -> dict:
    """Rules-before-LLM pipeline:
    correction cache -> merchant history -> dictionary rules -> fuzzy match -> LLM -> none."""
    norm = _norm(merchant)
    clean_k = normalize_merchant_key(merchant)
    if not norm:
        return _result(None, 0.0, "No merchant to classify", "none")

    if categories is None:
        categories = await load_categories(session, user_id)

    # 1. Learned user corrections
    if correction is None:
        correction = await get_correction(session, user_id, norm)
    if correction is not None:
        matched_cat = _match_category(categories, correction)
        if matched_cat:
            return _result(
                matched_cat,
                0.95,
                "You previously chose this category for this merchant",
                "cache",
            )

    # 2. User merchant history (exact + cleaned POS key)
    if history is None and known_map is None:
        history = await get_merchant_history(session, user_id, norm)
    if history is not None:
        matched_cat = _match_category(categories, history)
        if matched_cat:
            return _result(
                matched_cat,
                0.90,
                "Matches how you've categorized this merchant before",
                "history",
            )

    if known_map is None:
        corrections_all = await get_corrections_map(session, user_id)
        history_all = await get_history_map(session, user_id)
        known_map = {**history_all, **corrections_all}

    if clean_k in known_map:
        matched_cat = _match_category(categories, known_map[clean_k])
        if matched_cat:
            return _result(
                matched_cat,
                0.90,
                "Matches normalized merchant from your history",
                "history",
            )

    # 3. Deterministic merchant & keyword dictionary (BEFORE any LLM call)
    rule_hit = _rules_match(merchant, description, categories, txn_type)
    if rule_hit:
        return rule_hit

    # 4. Fuzzy match against user's learned/historical merchants & rule keywords
    fuzzy_hit = _fuzzy_match(merchant, categories, txn_type, known_map)
    if fuzzy_hit:
        return fuzzy_hit

    # 5. LLM structured output as last resort
    if privacy_ctx is None:
        privacy_ctx = await get_user_ai_context(session, user_id)
    with ai_execution_scope(user_id, "categorization"):
        ai_result = await _llm_choice(
            merchant, description, amount, txn_type, categories, privacy_ctx=privacy_ctx
        )
    if ai_result:
        return ai_result

    # 6. Safe non-corrupting fallback (never overwrites with an arbitrary category)
    return _result(None, 0.0, "No confident category match found", "none")


async def record_correction(
    session: AsyncSession, user_id: UUID, merchant: str, category_id: UUID
) -> None:
    """Upsert the merchant->category correction (learns from manual choices)."""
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

    keys_to_save = {norm}
    clean_k = normalize_merchant_key(merchant)
    if clean_k and len(clean_k) >= 3:
        keys_to_save.add(clean_k)

    for key in keys_to_save:
        stmt = pg_insert(AiCategoryCorrection).values(
            user_id=user_id, merchant=key, category_id=category_id
        )
        stmt = stmt.on_conflict_do_update(
            index_elements=["user_id", "merchant"],
            set_={"category_id": stmt.excluded.category_id, "created_at": utcnow()},
        )
        await session.execute(stmt)


async def bulk_categorize_uncategorized(
    session: AsyncSession, user_id: UUID, limit: int = MAX_BULK
) -> dict:
    """Auto-categorize uncategorized transactions using deduplicated rules + batched LLM."""
    txns = (
        (
            await session.execute(
                select(Transaction)
                .where(
                    Transaction.user_id == user_id,
                    Transaction.category_id.is_(None),
                    Transaction.type.in_(["income", "expense"]),
                    Transaction.transfer_group_id.is_(None),
                )
                .order_by(Transaction.date.desc(), Transaction.created_at.desc(), Transaction.id.desc())
                .limit(limit)
            )
        )
        .scalars()
        .all()
    )
    if not txns:
        return {"updated": 0, "skipped": 0, "remaining": 0}

    total_uncategorized = int(
        (
            await session.execute(
                select(func.count(Transaction.id)).where(
                    Transaction.user_id == user_id,
                    Transaction.category_id.is_(None),
                    Transaction.type.in_(["income", "expense"]),
                    Transaction.transfer_group_id.is_(None),
                )
            )
        ).scalar_one()
        or len(txns)
    )

    categories = await load_categories(session, user_id)
    corrections = await get_corrections_map(session, user_id)
    history = await get_history_map(session, user_id)
    known_map = {**history, **corrections}
    privacy_ctx = await get_user_ai_context(session, user_id)

    resolved_by_txn_id: dict[UUID, dict] = {}
    # Deduplicate unknown merchants by `(txn.type, clean_merchant_key)` before LLM batching
    unknown_groups: dict[tuple[str, str], list[Transaction]] = {}

    for txn in txns:
        norm = _norm(txn.merchant)
        clean_k = normalize_merchant_key(txn.merchant)
        if not norm:
            resolved_by_txn_id[txn.id] = _result(None, 0.0, "No merchant", "none")
            continue

        corr_id = corrections.get(norm) or corrections.get(clean_k)
        if corr_id and (cat := _match_category(categories, corr_id)):
            resolved_by_txn_id[txn.id] = _result(cat, 0.95, "Learned override", "cache")
            continue

        hist_id = history.get(norm) or history.get(clean_k)
        if hist_id and (cat := _match_category(categories, hist_id)):
            resolved_by_txn_id[txn.id] = _result(cat, 0.90, "Merchant history", "history")
            continue

        rule_hit = _rules_match(txn.merchant or "", txn.notes, categories, txn.type)
        if rule_hit:
            resolved_by_txn_id[txn.id] = rule_hit
            continue

        fuzzy_hit = _fuzzy_match(txn.merchant or "", categories, txn.type, known_map)
        if fuzzy_hit:
            resolved_by_txn_id[txn.id] = fuzzy_hit
            continue

        unknown_groups.setdefault((txn.type, clean_k or norm), []).append(txn)

    # Batch remaining unique unknown merchants into chunks of <= 25 per LLM call
    if unknown_groups and client.is_ai_allowed(privacy_ctx):
        group_keys = list(unknown_groups.keys())
        with ai_execution_scope(user_id, "categorization"):
            for start_idx in range(0, len(group_keys), _BATCH_LLM_SIZE):
                chunk_keys = group_keys[start_idx : start_idx + _BATCH_LLM_SIZE]
                batch_payload = [
                    {
                        "type": unknown_groups[gk][0].type,
                        "merchant": unknown_groups[gk][0].merchant or "",
                        "description": unknown_groups[gk][0].notes,
                        "amount": abs(unknown_groups[gk][0].amount),
                    }
                    for gk in chunk_keys
                ]
                batch_hits = await _llm_batch_choices(
                    batch_payload, categories, privacy_ctx=privacy_ctx
                )
                for local_i, gk in enumerate(chunk_keys):
                    hit = batch_hits.get(local_i)
                    if hit and hit["categoryId"]:
                        for txn in unknown_groups[gk]:
                            resolved_by_txn_id[txn.id] = hit

    updated_ids: list[UUID] = []
    for txn in txns:
        res = resolved_by_txn_id.get(txn.id)
        if res and res.get("categoryId"):
            await session.execute(
                update(Transaction)
                .where(Transaction.id == txn.id, Transaction.user_id == user_id)
                .values(category_id=UUID(res["categoryId"]), updated_at=utcnow())
            )
            updated_ids.append(txn.id)

    await session.commit()
    if updated_ids:
        app_cache.invalidate(f"dashboard:{user_id}")
        app_cache.invalidate_prefix(f"forecast:{user_id}")
        # Keep semantic embeddings consistent with newly assigned categories
        from app.ai import rag

        await rag.refresh_embeddings_for_transactions(session, user_id, updated_ids)

    updated = len(updated_ids)
    return {
        "updated": updated,
        "skipped": len(txns) - updated,
        "remaining": max(0, total_uncategorized - updated),
    }


async def background_after_save(
    transaction_id: UUID, user_id: UUID, merchant: str | None, category_id: UUID | None
) -> None:
    """Post-response hook on transaction create/update: learn the user's manual
    category choice, or fill a missing category via the rules-before-LLM pipeline."""
    if not merchant or not merchant.strip():
        return
    async with SessionLocal() as session:
        try:
            if category_id:
                await record_correction(session, user_id, merchant, category_id)
                await session.commit()
            else:
                txn = (
                    await session.execute(
                        select(Transaction).where(
                            Transaction.id == transaction_id,
                            Transaction.user_id == user_id,
                        )
                    )
                ).scalar_one_or_none()
                if not txn or txn.type not in ("income", "expense"):
                    return
                result = await categorize_transaction(
                    session,
                    user_id,
                    merchant=txn.merchant or merchant,
                    description=txn.notes,
                    amount=abs(txn.amount),
                    txn_type=txn.type,
                )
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
                    app_cache.invalidate(f"dashboard:{user_id}")
                    app_cache.invalidate_prefix(f"forecast:{user_id}")
        except Exception:
            await session.rollback()
