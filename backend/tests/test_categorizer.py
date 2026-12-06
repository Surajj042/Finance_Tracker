"""Pure-logic tests for the Feature 2 categorization pipeline (no DB, no LLM)."""

from app.ai.categorizer import (
    _fuzzy_match,
    _match_category,
    _result,
    _rules_fallback,
    normalize_merchant_key,
)

CATS = [
    {"id": "11111111-1111-1111-1111-111111111111", "name": "Dining & Drinks", "type": "expense"},
    {"id": "22222222-2222-2222-2222-222222222222", "name": "Salary & Wages", "type": "income"},
    {"id": "33333333-3333-3333-3333-333333333333", "name": "Transportation", "type": "expense"},
]


def test_rules_fallback_matches_keyword_rule():
    out = _rules_fallback("Starbucks New Road", None, CATS, "expense")
    assert out["source"] == "rules"
    assert out["categoryName"] == "Dining & Drinks"


def test_rules_fallback_returns_null_instead_of_corrupting_unknown_merchant():
    out = _rules_fallback("Zzq Unknown Emporium", "misc", CATS, "expense")
    assert out["categoryId"] is None
    assert out["categoryName"] is None
    assert out["source"] == "none"


def test_normalize_merchant_key_strips_pos_noise():
    assert normalize_merchant_key("POS PURCHASE *UBER #84921") == "uber"
    assert normalize_merchant_key("ESEWA: Bhatbhateni #10293") == "bhatbhateni"


def test_fuzzy_match_catches_typos_and_known_merchants():
    known = {"himalayan java": "11111111-1111-1111-1111-111111111111"}
    hit = _fuzzy_match("Himalyan Java", CATS, "expense", known)
    assert hit is not None
    assert hit["source"] == "fuzzy"
    assert hit["categoryId"] == CATS[0]["id"]


def test_result_shape_is_camelcase_wire_format():
    out = _result(CATS[0], 0.95, "x", "cache")
    assert out["categoryId"] == CATS[0]["id"]
    assert out["confidence"] == 0.95
    assert set(out) == {"categoryId", "categoryName", "confidence", "reasoning", "source"}


def test_match_category_is_exact_id():
    assert _match_category(CATS, CATS[1]["id"]) is CATS[1]
    assert _match_category(CATS, "99999999-9999-9999-9999-999999999999") is None
