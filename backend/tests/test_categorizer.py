"""Pure-logic tests for the Feature 2 categorization pipeline (no DB, no LLM)."""

from app.ai.categorizer import _match_category, _result, _rules_fallback

CATS = [
    {"id": "11111111-1111-1111-1111-111111111111", "name": "Dining & Drinks", "type": "expense"},
    {"id": "22222222-2222-2222-2222-222222222222", "name": "Salary & Wages", "type": "income"},
]


def test_rules_fallback_matches_keyword_rule():
    out = _rules_fallback("Starbucks New Road", None, CATS, "expense")
    assert out["source"] == "rules"
    assert out["categoryName"] == "Dining & Drinks"


def test_rules_fallback_defaults_to_first_of_type():
    out = _rules_fallback("Zzq Unknown Emporium", "misc", CATS, "expense")
    assert out["categoryId"] == CATS[0]["id"]
    assert out["source"] == "none"


def test_result_shape_is_camelcase_wire_format():
    out = _result(CATS[0], 0.95, "x", "cache")
    assert out["categoryId"] == CATS[0]["id"]
    assert out["confidence"] == 0.95
    assert set(out) == {"categoryId", "categoryName", "confidence", "reasoning", "source"}


def test_match_category_is_exact_id():
    assert _match_category(CATS, CATS[1]["id"]) is CATS[1]
    assert _match_category(CATS, "33333333-3333-3333-3333-333333333333") is None
