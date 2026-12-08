"""Feature 1: smart bill & invoice scanner (OCR + information extraction).

Phase 2 upgrades:
- Content-hash cache (`sha256(data)`) prevents re-paying vision tokens on repeat uploads.
- Strict `system` / `user` separation + `<untrusted_data>` delimiter + PII redaction
  on PDF text before outbound transmission.
- Server-side Privacy Mode / Local-Only enforcement.
- Clean client-facing errors (no raw SDK payloads or `.env` internals leaked).
"""

import hashlib
from datetime import UTC, datetime
from io import BytesIO

from pypdf import PdfReader
from sqlalchemy.ext.asyncio import AsyncSession

from app.ai import client
from app.ai.categorizer import load_categories
from app.ai.client import AIResponseError, AIUnavailableError
from app.ai.privacy import (
    SYSTEM_INJECTION_GUARD,
    UserAiPrivacyContext,
    get_user_ai_context,
    is_local_base_url,
    wrap_untrusted,
)
from app.ai.router import ai_execution_scope
from app.core.cache import app_cache
from app.core.config import get_settings
from app.core.errors import PermissionDeniedError, ServiceUnavailableError, ValidationError
from app.schemas.ai import ReceiptExtraction
from app.utils.jscompat import js_round
from app.utils.money import MAX_AMOUNT, get_currency_minor_scale, to_minor_units

ALLOWED_MIME_TYPES = {"image/jpeg", "image/jpg", "image/png", "image/webp", "application/pdf"}
MAX_UPLOAD_BYTES = 10 * 1024 * 1024  # 10 MB

_SYSTEM_PROMPT = (
    "You are a receipt and invoice data-extraction engine. "
    f"{SYSTEM_INJECTION_GUARD}\n"
    "Extract ONLY what is printed on the document — transcribe, never invent:\n"
    "- merchant_name: the business that issued the document.\n"
    "- date: issue/transaction date as YYYY-MM-DD (null if not printed).\n"
    "- total_amount: grand total EXACTLY as printed in major units (e.g. 850.00).\n"
    "- tax_amount: printed tax/VAT line if present, else null.\n"
    "- currency: ISO code inferred from symbol (Rs/रू/NPR -> NPR, $ -> USD, ₹ -> INR).\n"
    "- suggested_category: pick ONE exact name from the user's expense categories, or null.\n"
    "- line_items: printed items with name, qty, and printed price.\n"
    "- confidence_score: 0-1 legibility score.\n"
    "- is_receipt: MUST be false if the image/document is blank, unreadable, or not a "
    "receipt/invoice — set other fields to null and NEVER invent values."
)


def _pdf_text(data: bytes) -> str:
    try:
        reader = PdfReader(BytesIO(data))
        return "\n".join(page.extract_text() or "" for page in reader.pages)
    except Exception as exc:
        raise ValidationError("Could not read PDF file") from exc


async def _extract(
    content_type: str,
    data: bytes,
    category_names: list[str],
    privacy_ctx: UserAiPrivacyContext,
) -> ReceiptExtraction:
    pdf_text: str | None = None
    if content_type == "application/pdf":
        pdf_text = _pdf_text(data)
        if len(pdf_text.strip()) < 20:
            raise ValidationError(
                "PDF has no extractable text (scanned image?) — upload the "
                "receipt as a JPG/PNG/WEBP image instead"
            )

    if not client.is_ai_allowed(privacy_ctx):
        if privacy_ctx.privacy_mode or privacy_ctx.local_only:
            raise PermissionDeniedError(
                "Receipt scanning via hosted AI is disabled while Privacy Mode or Local-Only AI is active."
            )
        raise ServiceUnavailableError(
            "Add your own AI API key (OpenAI, Gemini, Anthropic, or local Ollama) "
            "in Settings → AI & Models to scan receipts."
        )

    # Extra guard for raw images: images cannot have text regex-redacted client-side,
    # so Privacy Mode without local vision blocks raw receipt image transmission.
    if (
        content_type != "application/pdf"
        and privacy_ctx.privacy_mode
        and not (is_local_base_url(get_settings().ai_base_url) or privacy_ctx.has_local_provider)
    ):
        raise PermissionDeniedError(
            "Uploading receipt images to hosted AI is blocked while Privacy Mode is active. "
            "Switch to a local vision model or turn off Privacy Mode temporarily."
        )

    user_prompt = f"User's expense categories: {', '.join(category_names) or '(none yet)'}"
    try:
        if pdf_text is not None:
            wrapped_pdf = wrap_untrusted(
                "receipt_pdf_text", pdf_text, redact=privacy_ctx.redact_pii, max_len=8000
            )
            return await client.chat_structured(
                [
                    {"role": "system", "content": _SYSTEM_PROMPT},
                    {"role": "user", "content": f"{user_prompt}\n\n{wrapped_pdf}"},
                ],
                ReceiptExtraction,
                max_tokens=2000,
                timeout=35.0,
            )
        return await client.vision_structured(
            user_prompt,
            data,
            content_type,
            ReceiptExtraction,
            system_prompt=_SYSTEM_PROMPT,
            timeout=35.0,
        )
    except (AIUnavailableError, AIResponseError) as exc:
        raise ServiceUnavailableError(
            "Receipt extraction is temporarily unavailable. Check your AI provider settings or try again."
        ) from exc


def _iso_date_or_today(raw: str | None) -> str:
    if raw:
        try:
            return datetime.strptime(raw.strip(), "%Y-%m-%d").date().isoformat()
        except ValueError:
            pass
    return datetime.now(UTC).date().isoformat()


def _to_minor_or_none(major: float | None, currency: str | None = None) -> int | None:
    return to_minor_units(major, currency) if major is not None else None


def _reconcile_line_items(
    line_items: list[dict],
    total_minor: int,
    tax_minor: int | None,
    currency: str,
) -> str | None:
    if not line_items:
        return None
    sum_line = sum(li["price"] for li in line_items)
    sum_qty = sum(js_round(li["price"] * (li.get("qty") or 1)) for li in line_items)
    tax = tax_minor or 0
    tolerance = max(2, len(line_items))
    candidates = (sum_line, sum_line + tax, sum_qty, sum_qty + tax)
    if any(abs(c - total_minor) <= tolerance for c in candidates):
        return None
    scale = get_currency_minor_scale(currency)
    decimals = 3 if scale == 1000 else 2
    return (
        f"Line items sum ({currency} {sum_line / scale:,.{decimals}f}) does not match "
        f"extracted total ({currency} {total_minor / scale:,.{decimals}f}) — "
        f"verify amounts before saving."
    )


async def scan_receipt(
    session: AsyncSession, user_id, content_type: str, data: bytes
) -> dict:
    """Validate, extract, and shape a user-reviewed draft transaction."""
    digest = hashlib.sha256(data).hexdigest()[:32]
    cache_key = f"ocr:{user_id}:{digest}"
    cached = app_cache.get(cache_key)
    if isinstance(cached, dict):
        return cached

    privacy_ctx = await get_user_ai_context(session, user_id)
    categories = await load_categories(session, user_id)
    expense_names = [c["name"] for c in categories if c["type"] == "expense"]
    with ai_execution_scope(user_id, "ocr"):
        extraction = await _extract(content_type, data, expense_names, privacy_ctx)

    if not extraction.is_receipt or extraction.total_amount is None:
        raise ValidationError(
            "Could not detect a readable receipt or invoice in this image — "
            "try a clearer, well-lit photo"
        )

    currency = (extraction.currency or privacy_ctx.currency or "NPR").strip().upper()[:10]
    total_minor = to_minor_units(extraction.total_amount, currency)
    if not 0 < total_minor <= MAX_AMOUNT:
        raise ValidationError("Extracted total is out of the allowed amount range")
    tax_minor = _to_minor_or_none(extraction.tax_amount, currency)
    if tax_minor is not None and not 0 <= tax_minor <= MAX_AMOUNT:
        tax_minor = None

    suggested = next(
        (
            c
            for c in categories
            if c["type"] == "expense"
            and c["name"].lower() == (extraction.suggested_category or "").strip().lower()
        ),
        None,
    )

    line_items = [
        {
            "name": item.name.strip()[:200],
            "qty": item.qty if item.qty else 1,
            "price": to_minor_units(item.price, currency),
        }
        for item in extraction.line_items
        if item.name.strip() and 0 <= to_minor_units(item.price, currency) <= MAX_AMOUNT
    ]

    draft = {
        "merchantName": (extraction.merchant_name or "Unknown merchant").strip()[:255],
        "date": _iso_date_or_today(extraction.date),
        "totalAmount": total_minor,
        "taxAmount": tax_minor,
        "currency": currency,
        "suggestedCategoryId": suggested["id"] if suggested else None,
        "suggestedCategoryName": suggested["name"] if suggested else None,
        "lineItems": line_items,
        "confidence": extraction.confidence_score,
        "reconciliationWarning": _reconcile_line_items(
            line_items, total_minor, tax_minor, currency
        ),
    }
    app_cache.set(cache_key, draft, ttl_seconds=900.0)
    return draft
