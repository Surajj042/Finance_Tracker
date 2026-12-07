"""Optional LLM fallback for Natural Language Quick-Add.

Phase 2 upgrades:
- Deterministic Python pre-parser resolves shorthand multipliers (`1.5k` -> `1500`,
  `2 lakh` -> `200000`), currency symbols/codes, income markers, and relative
  dates (`yesterday`, `tomorrow`, `last fri`, `3 days ago`) BEFORE any LLM call —
  eliminating LLM arithmetic & calendar math (audit F-02).
- Respects Privacy Mode / Local-Only AI (`privacy.py`), wraps user input in
  `<untrusted_data>`, redacts PII, and never leaks raw SDK errors (`F-13`).
"""

import re
from datetime import UTC, date, datetime, timedelta
from uuid import UUID

from sqlalchemy.ext.asyncio import AsyncSession

from app.ai import categorizer, client
from app.ai.client import AIResponseError, AIUnavailableError, content_cache_key
from app.ai.privacy import (
    SYSTEM_INJECTION_GUARD,
    get_user_ai_context,
    wrap_untrusted,
)
from app.ai.router import ai_execution_scope
from app.schemas.ai import LLMQuickParse
from app.services import account_service
from app.utils.money import MAX_AMOUNT, to_minor_units

_SYSTEM_PROMPT = (
    "Extract a single personal finance transaction from the user's quick-add text. "
    f"{SYSTEM_INJECTION_GUARD}\n"
    "Rules:\n"
    '- type: "income" if incoming money (+, salary, refund, received, dividend), else "expense".\n'
    "- merchant: clean merchant or short description (exclude amount, date, and account name).\n"
    "- amount_major: use the pre-computed numeric amount when provided, else "
    "printed number in major units (do NOT compute math yourself).\n"
    "- currency: 3-letter ISO code.\n"
    "- category_name: exact name from the user's categories list, or null.\n"
    "- account_name: exact name from the user's accounts list, or null.\n"
    "- date: use the pre-resolved ISO date when provided, else explicit YYYY-MM-DD or null.\n"
    "- confidence: 0.0 to 1.0."
)

_WEEKDAYS = {
    "mon": 0, "monday": 0,
    "tue": 1, "tues": 1, "tuesday": 1,
    "wed": 2, "wednesday": 2,
    "thu": 3, "thur": 3, "thurs": 3, "thursday": 3,
    "fri": 4, "friday": 4,
    "sat": 5, "saturday": 5,
    "sun": 6, "sunday": 6,
}

_CURRENCY_MARKERS: list[tuple[re.Pattern[str], str]] = [
    (re.compile(r"(?:^|\s)(?:rs\.?|npr|रू)\s*(?=\d)", re.IGNORECASE), "NPR"),
    (re.compile(r"(?<=\d)\s*(?:rs\.?|npr)\b", re.IGNORECASE), "NPR"),
    (re.compile(r"(?:^|\s)(?:usd|\$)\s*(?=\d)", re.IGNORECASE), "USD"),
    (re.compile(r"(?<=[\dkK])\s*(?:\$|usd)(?=\s|$)", re.IGNORECASE), "USD"),
    (re.compile(r"(?:^|\s)(?:inr|₹)\s*(?=\d)", re.IGNORECASE), "INR"),
    (re.compile(r"(?:^|\s)(?:eur|€)\s*(?=\d)", re.IGNORECASE), "EUR"),
    (re.compile(r"(?:^|\s)(?:gbp|£)\s*(?=\d)", re.IGNORECASE), "GBP"),
]

_AMOUNT_SHORTHAND_RE = re.compile(
    r"(?<![\w/.-])([+]?)\s*(?:rs\.?|npr|रू|\$|usd|inr|₹|eur|€|gbp|£)?\s*"
    r"(\d+(?:,\d{2,3})*(?:\.\d+)?)\s*(k|thousand|lakh|lac|m)?\b",
    re.IGNORECASE,
)
_DAYS_AGO_RE = re.compile(r"\b(\d{1,2})\s+days?\s+ago\b", re.IGNORECASE)
_LAST_WEEKDAY_RE = re.compile(
    r"\b(?:last\s+)?(mon(?:day)?|tue(?:s|sday)?|wed(?:nesday)?|thu(?:r|rs|rsday)?|fri(?:day)?|sat(?:urday)?|sun(?:day)?)\b",
    re.IGNORECASE,
)
_ISO_DATE_RE = re.compile(r"\b(\d{4}-\d{2}-\d{2})\b")
_INCOME_RE = re.compile(
    r"(?:^\s*\+|\b(?:salary|payroll|wages|received|refund|cashback|dividend|bonus|freelance|credited|income)\b)",
    re.IGNORECASE,
)


def deterministic_preparse(
    text: str, *, reference_date: str, default_currency: str = "NPR"
) -> dict:
    """Compute shorthand multipliers, relative dates, and currency codes in pure Python."""
    try:
        ref_day = date.fromisoformat(reference_date)
    except ValueError:
        ref_day = datetime.now(UTC).date()

    lower = text.lower()
    resolved_date = ref_day.isoformat()
    date_explicit = False

    if iso_m := _ISO_DATE_RE.search(text):
        if valid := _valid_iso_date(iso_m.group(1)):
            resolved_date = valid
            date_explicit = True
    elif "yesterday" in lower:
        resolved_date = (ref_day - timedelta(days=1)).isoformat()
        date_explicit = True
    elif "tomorrow" in lower:
        resolved_date = (ref_day + timedelta(days=1)).isoformat()
        date_explicit = True
    elif "today" in lower:
        resolved_date = ref_day.isoformat()
        date_explicit = True
    elif ago_m := _DAYS_AGO_RE.search(lower):
        resolved_date = (ref_day - timedelta(days=int(ago_m.group(1)))).isoformat()
        date_explicit = True
    elif wd_m := _LAST_WEEKDAY_RE.search(lower):
        target_wd = _WEEKDAYS[wd_m.group(1).lower()]
        delta = (ref_day.weekday() - target_wd) % 7
        if delta == 0 and "last" in wd_m.group(0).lower():
            delta = 7
        resolved_date = (ref_day - timedelta(days=delta)).isoformat()
        date_explicit = True

    detected_currency = default_currency.upper()
    for pat, code in _CURRENCY_MARKERS:
        if pat.search(text):
            detected_currency = code
            break

    amount_major: float | None = None
    has_plus = False
    for m in _AMOUNT_SHORTHAND_RE.finditer(text):
        # Skip dates matched as numbers (e.g. 2026 in 2026-05-14)
        span_slice = text[max(0, m.start() - 1) : min(len(text), m.end() + 1)]
        if "-" in span_slice and _ISO_DATE_RE.search(text[max(0, m.start() - 5) : m.end() + 6]):
            continue
        raw_num = float(m.group(2).replace(",", ""))
        mult_tok = (m.group(3) or "").lower()
        mult = (
            1_000.0
            if mult_tok in ("k", "thousand")
            else 100_000.0
            if mult_tok in ("lakh", "lac")
            else 1_000_000.0
            if mult_tok == "m"
            else 1.0
        )
        candidate = round(raw_num * mult, 2)
        if candidate > 0:
            amount_major = candidate
            if m.group(1) == "+":
                has_plus = True
            break

    tx_type = "income" if (has_plus or _INCOME_RE.search(text)) else "expense"
    return {
        "type": tx_type,
        "amount_major": amount_major,
        "currency": detected_currency,
        "date": resolved_date,
        "date_explicit": date_explicit,
    }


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

    currency = (extracted.currency or default_currency or "NPR").strip().upper()[:10]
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
    default_currency: str = "NPR",
) -> dict:
    ref = reference_date or datetime.now(UTC).date().isoformat()
    privacy_ctx = await get_user_ai_context(session, user_id)
    pre = deterministic_preparse(text, reference_date=ref, default_currency=default_currency)

    if not client.is_ai_allowed(privacy_ctx):
        reason = (
            "AI fallback paused while Privacy Mode or Local-Only AI is active."
            if (privacy_ctx.privacy_mode or privacy_ctx.local_only)
            else (
                "Add your own AI API key in Settings → AI & Models to enable AI "
                "quick-add parsing (using deterministic parser)."
            )
        )
        return {
            "type": pre["type"],
            "merchant": None,
            "amount_cents": to_minor_units(pre["amount_major"]) if pre["amount_major"] else None,
            "currency": pre["currency"],
            "category_id": None,
            "category_name": None,
            "account_id": None,
            "account_name": None,
            "date": pre["date"],
            "confidence": 0.0,
            "reasoning": reason,
            "ai_available": False,
        }

    cats = await categorizer.load_categories(session, user_id)
    accs_raw = await account_service.list_accounts(session, user_id)
    accs = [
        {"id": a.id, "name": a.name}
        for a in accs_raw
        if not getattr(a, "is_archived", False)
    ]

    cat_labels = [f"{c['name']} ({c['type']})" for c in cats if c["type"] != "transfer"]
    acc_labels = [a["name"] for a in accs]
    pre_amt = pre["amount_major"] if pre["amount_major"] is not None else "not detected"
    user_prompt = (
        f"Default currency: {pre['currency']}\n"
        f"Pre-computed amount (major units): {pre_amt}\n"
        f"Pre-resolved ISO date: {pre['date']} (explicit_in_text={pre['date_explicit']})\n"
        f"Allowed categories: {cat_labels}\n"
        f"Allowed accounts: {acc_labels}\n"
        f"{wrap_untrusted('quick_add_line', text, redact=privacy_ctx.redact_pii, max_len=500)}"
    )
    ck = content_cache_key(
        "quick_parse_v2",
        {
            "u": str(user_id),
            "text": text.strip(),
            "ref": ref,
            "cur": default_currency,
        },
    )

    try:
        with ai_execution_scope(user_id, "quick_parse"):
            extracted = await client.chat_structured(
                [
                    {"role": "system", "content": _SYSTEM_PROMPT},
                    {"role": "user", "content": user_prompt},
                ],
                LLMQuickParse,
                max_tokens=350,
                timeout=10.0,
                cache_key=ck,
                cache_ttl=600.0,
            )
    except (AIUnavailableError, AIResponseError):
        return {
            "type": pre["type"],
            "merchant": None,
            "amount_cents": to_minor_units(pre["amount_major"]) if pre["amount_major"] else None,
            "currency": pre["currency"],
            "category_id": None,
            "category_name": None,
            "account_id": None,
            "account_name": None,
            "date": pre["date"],
            "confidence": 0.0,
            "reasoning": "AI assistant temporarily unavailable — deterministic fields retained.",
            "ai_available": False,
        }

    # Authoritative deterministic overrides: never let LLM overwrite exact math/date parsing.
    if pre["amount_major"] is not None:
        extracted.amount_major = pre["amount_major"]
    if pre["date_explicit"]:
        extracted.date = pre["date"]

    return normalize_llm_quick_parse(
        extracted,
        cats,
        accs,
        default_currency=pre["currency"],
        reference_date=pre["date"],
    )
