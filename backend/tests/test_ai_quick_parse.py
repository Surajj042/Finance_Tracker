"""Unit tests for optional LLM quick-parse normalization & fallback."""

from uuid import UUID

import pytest

from app.ai import quick_parse
from app.schemas.ai import LLMQuickParse

CAT_ID = UUID("11111111-1111-1111-1111-111111111111")
ACC_ID = UUID("22222222-2222-2222-2222-222222222222")

CATS = [{"id": CAT_ID, "name": "Dining & Drinks", "type": "expense"}]
ACCS = [{"id": ACC_ID, "name": "Cash Wallet"}]


def test_normalize_llm_quick_parse_converts_minor_units_and_resolves_ids():
    raw = LLMQuickParse(
        type="expense",
        merchant="Himalayan Java",
        amount_major=350.5,
        currency="npr",
        category_name="dining & drinks",
        account_name="Cash Wallet",
        date="2026-05-14",
        confidence=0.91,
        reasoning="Coffee purchase in NPR",
    )
    res = quick_parse.normalize_llm_quick_parse(raw, CATS, ACCS, "USD", "2026-05-15")
    assert res["amount_cents"] == 35050
    assert res["currency"] == "NPR"
    assert res["category_id"] == CAT_ID
    assert res["account_id"] == ACC_ID
    assert res["date"] == "2026-05-14"
    assert res["ai_available"] is True


def test_normalize_rejects_bad_dates_and_unknown_names():
    raw = LLMQuickParse(
        type="expense",
        merchant="Unknown Vendor",
        amount_major=100,
        category_name="Invented Category",
        account_name="Nonexistent",
        date="next-tuesday",
        confidence=0.6,
    )
    res = quick_parse.normalize_llm_quick_parse(raw, CATS, ACCS, "USD", "2026-05-15")
    assert res["category_id"] is None
    assert res["account_id"] is None
    assert res["date"] == "2026-05-15"


@pytest.mark.asyncio
async def test_parse_quick_add_with_ai_degrades_gracefully_when_disabled(monkeypatch):
    monkeypatch.setattr(quick_parse.client, "ai_enabled", lambda: False)
    res = await quick_parse.parse_quick_add_with_ai(
        None,  # type: ignore[arg-type]
        UUID("33333333-3333-3333-3333-333333333333"),
        text="coffee 350 cash",
        reference_date="2026-05-15",
        default_currency="NPR",
    )
    assert res["ai_available"] is False
    assert res["confidence"] == 0.0
