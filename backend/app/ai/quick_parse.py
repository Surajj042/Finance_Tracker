"""Optional LLM fallback for Natural Language Quick-Add.

Off by default in the UI — invoked only when the user enables AI fallback
and requests help on a low-confidence / ambiguous line. All structured JSON
goes through Pydantic v2 validation (`LLMQuickParse`), monetary amounts are
converted to integer minor units deterministically in Python, and category /
account IDs are resolved against the user's real records.
"""

from datetime import UTC, datetime
from uuid import UUID

from sqlalchemy.ext.asyncio import AsyncSession

from app.ai import categorizer, client
from app.ai.client import AIResponseError, AIUnavailableError
from app.schemas.ai import LLMQuickParse
from app.services import account_service
from app.utils.money import MAX_AMOUNT, to_minor_units

_PROMPT = """\
Extract a single personal finance transaction from the natural-language line below.
Rules:
- type: "income" if explicitly incoming money (+, salary, refund, received), otherwise "expense".
- merchant: clean merchant or short description (no amount, date, or account filler).
- amount_major: positive number in major units (convert "1.5k" -> 1500, "2k" -> 2000), or null if absent.
- currency: 3-letter ISO code inferred from symbol/text (e.g. Rs/NPR -> NPR, $ -> USD), or "{default_currency}".
- category_name: pick exact matching name from [{categories}], or null.
- account_name: pick exact matching name from [{accounts}], or null.
- date: explicit YYYY-MM-DD resolved relative to today={reference_date}, or null.
- confidence: 0.0 to 1.0 reflecting how clear and unambiguous the input is.
"""


def _resolve_by_name(items: list[dict], target_name: str | None) -> dict | None:
    if not target_name:
        return None
    norm = target_name.strip().lower()
    if not norm:
        return None
    exact = next((i for i in items if i["name"].lower() == norm), None)
    if exact:
        return exact
    return next(
        (i for i in items if norm in i["name"].lower() or i["name"].lower() in norm),
        None,
    )


def _valid_iso_date(raw: str | None) -> str | None:
    if not raw:
        return None
    try:
        return datetime.strptime(raw.strip(), "%Y-%m-%d").date().isoformat()
    except ValueError:
        return None


def normalize_llm_quick_parse(
    extracted: LLMQuickParse,
    categories: list[dict],
    accounts: list[dict],
    default_currency: str,
    reference_date: str | None = None,
) -> dict:
    """Resolve names -> IDs and major float -> integer minor units safely."""
    usable_cats = [c for c in categories if c["type"] != "transfer"]
    typed_cats = [c for c in usable_cats if c["type"] == extracted.type] or usable_cats

    matched_cat = _resolve_by_name(typed_cats, extracted.category_name) or _resolve_by_name(
        usable_cats, extracted.category_name
    )
    matched_acc = _resolve_by_name(accounts, extracted.account_name)

    amount_cents: int | None = None
    if extracted.amount_major is not None and extracted.amount_major > 0:
        cents = to_minor_units(extracted.amount_major)
        if 0 < cents <= MAX_AMOUNT:
            amount_cents = cents

    resolved_date = _valid_iso_date(extracted.date) or _valid_iso_date(reference_date)
    if resolved_date is None:
        resolved_date = datetime.now(UTC).date().isoformat()

    currency = (extracted.currency or default_currency or "USD").strip().upper()[:10]
    merchant = (extracted.merchant or "").strip()[:255] or None

    return {
        "type": extracted.type,
        "merchant": merchant,
        "amount_cents": amount_cents,
        "currency": currency,
        "category_id": matched_cat["id"] if matched_cat else None,
        "category_name": matched_cat["name"] if matched_cat else None,
        "account_id": matched_acc["id"] if matched_acc else None,
        "account_name": matched_acc["name"] if matched_acc else None,
        "date": resolved_date,
        "confidence": float(extracted.confidence),
        "reasoning": extracted.reasoning or "Parsed with AI assistant",
        "ai_available": True,
    }


async def parse_quick_add_with_ai(
    session: AsyncSession,
    user_id: UUID,
    *,
    text: str,
    reference_date: str | None = None,
    default_currency: str = "USD",
) -> dict:
    if not client.ai_enabled():
        return {
            "type": "expense",
            "merchant": None,
            "amount_cents": None,
            "currency": default_currency,
            "category_id": None,
            "category_name": None,
            "account_id": None,
            "account_name": None,
            "date": reference_date or datetime.now(UTC).date().isoformat(),
            "confidence": 0.0,
            "reasoning": "AI assistant is not configured; using deterministic parser only.",
            "ai_available": False,
        }

    cats = await categorizer.load_categories(session, user_id)
    accs_raw = await account_service.list_accounts(session, user_id)
    accs = [
        {"id": a.id, "name": a.name}
        for a in accs_raw
        if not getattr(a, "is_archived", False)
    ]

    ref = reference_date or datetime.now(UTC).date().isoformat()
    prompt = _PROMPT.format(
        default_currency=default_currency,
        reference_date=ref,
        categories=", ".join(f'{c["name"]} ({c["type"]})' for c in cats if c["type"] != "transfer")
        or "(none)",
        accounts=", ".join(a["name"] for a in accs) or "(none)",
    )

    try:
        extracted = await client.chat_structured(
            [
                {"role": "system", "content": prompt},
                {"role": "user", "content": text.strip()},
            ],
            LLMQuickParse,
            max_tokens=400,
        )
    except (AIUnavailableError, AIResponseError) as exc:
        return {
            "type": "expense",
            "merchant": None,
            "amount_cents": None,
            "currency": default_currency,
            "category_id": None,
            "category_name": None,
            "account_id": None,
            "account_name": None,
            "date": ref,
            "confidence": 0.0,
            "reasoning": f"AI fallback unavailable ({exc})",
            "ai_available": False,
        }

    return normalize_llm_quick_parse(
        extracted,
        cats,
        accs,
        default_currency=default_currency,
        reference_date=ref,
    )
