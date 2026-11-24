"""Feature 1: smart bill & invoice scanner (OCR + information extraction).

Images go to the configured vision model; PDFs are text-extracted with pypdf
and sent as text (vision fallback not needed — pypdf covers digital PDFs).
The model transcribes amounts exactly as printed (major units); Python
converts to minor units deterministically. The result is a DRAFT — nothing is
inserted into the ledger until the user reviews and saves it in the UI.
"""

from datetime import UTC, datetime
from io import BytesIO

from pypdf import PdfReader
from sqlalchemy.ext.asyncio import AsyncSession

from app.ai import client
from app.ai.categorizer import load_categories
from app.ai.client import AIResponseError, AIUnavailableError
from app.core.errors import ServiceUnavailableError, ValidationError
from app.schemas.ai import ReceiptExtraction
from app.utils.money import MAX_AMOUNT, to_minor_units

ALLOWED_MIME_TYPES = {"image/jpeg", "image/jpg", "image/png", "image/webp", "application/pdf"}
MAX_UPLOAD_BYTES = 10 * 1024 * 1024  # 10 MB

_PROMPT = """\
You are a receipt and invoice data-extraction engine. Extract exactly what is \
printed on the document — transcribe, never invent:
- merchant_name: the business that issued the document.
- date: the issue/transaction date as YYYY-MM-DD (null if not printed).
- total_amount: the grand total EXACTLY as printed (major units, e.g. 850.00).
- tax_amount: printed tax/VAT line if present, else null.
- currency: ISO-style code inferred from the symbol (Rs/रू/NPR → NPR, $ → USD).
- suggested_category: pick exactly one name from the user's category list.
- line_items: every printed line with name, qty, and unit/line price as printed.
- confidence_score: 0-1 for how legible and unambiguous the document is.
- is_receipt: MUST be false if the image is blank, unreadable, or not a
  receipt/invoice — in that case set the other fields to null. NEVER invent
  values for a document you cannot actually read.

User's expense categories: {categories}
"""


def _pdf_text(data: bytes) -> str:
    try:
        reader = PdfReader(BytesIO(data))
        return "\n".join(page.extract_text() or "" for page in reader.pages)
    except Exception as exc:
        raise ValidationError("Could not read PDF file") from exc


async def _extract(
    content_type: str, data: bytes, category_names: list[str]
) -> ReceiptExtraction:
    prompt = _PROMPT.format(categories=", ".join(category_names) or "(none yet)")
    try:
        if content_type == "application/pdf":
            text = _pdf_text(data)
            if len(text.strip()) < 20:
                raise ValidationError(
                    "PDF has no extractable text (scanned image?) — upload the "
                    "receipt as a JPG/PNG/WEBP image instead"
                )
            return await client.chat_structured(
                [{"role": "user", "content": f"{prompt}\n\nRECEIPT TEXT:\n{text}"}],
                ReceiptExtraction,
                max_tokens=2000,
            )
        return await client.vision_structured(prompt, data, content_type, ReceiptExtraction)
    except (AIUnavailableError, AIResponseError) as exc:
        raise ServiceUnavailableError(
            f"AI receipt scan unavailable: {exc}. Configure AI_API_KEY in backend/.env."
        ) from exc


def _iso_date_or_today(raw: str | None) -> str:
    if raw:
        try:
            return datetime.strptime(raw.strip(), "%Y-%m-%d").date().isoformat()
        except ValueError:
            pass  # printed in another format — fall back to today, user reviews anyway
    return datetime.now(UTC).date().isoformat()


def _to_minor_or_none(major: float | None) -> int | None:
    return to_minor_units(major) if major is not None else None


async def scan_receipt(
    session: AsyncSession, user_id, content_type: str, data: bytes
) -> dict:
    """Validate, extract, and shape a user-reviewed draft transaction."""
    categories = await load_categories(session, user_id)
    expense_names = [c["name"] for c in categories if c["type"] == "expense"]
    extraction = await _extract(content_type, data, expense_names)

    # Anti-hallucination guard: a blank/blurry image must come back as
    # "no receipt", never as invented merchant/total values.
    if not extraction.is_receipt or extraction.total_amount is None:
        raise ValidationError(
            "Could not detect a readable receipt or invoice in this image — "
            "try a clearer, well-lit photo"
        )

    total_minor = to_minor_units(extraction.total_amount)
    if not 0 < total_minor <= MAX_AMOUNT:
        raise ValidationError("Extracted total is out of the allowed amount range")
    tax_minor = _to_minor_or_none(extraction.tax_amount)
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

    return {
        "merchantName": (extraction.merchant_name or "Unknown merchant").strip(),
        "date": _iso_date_or_today(extraction.date),
        "totalAmount": total_minor,
        "taxAmount": tax_minor,
        "currency": (extraction.currency or "NPR").strip(),
        "suggestedCategoryId": suggested["id"] if suggested else None,
        "suggestedCategoryName": suggested["name"] if suggested else None,
        "lineItems": [
            {
                "name": item.name.strip(),
                "qty": item.qty if item.qty else 1,
                "price": to_minor_units(item.price),
            }
            for item in extraction.line_items
            if item.name.strip()
        ],
        "confidence": extraction.confidence_score,
    }
