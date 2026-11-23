"""Tests for the AI client's strict-schema normalization (no network needed)."""

from pydantic import BaseModel

from app.ai.client import _strict_schema


class LineItem(BaseModel):
    name: str
    qty: float | None = None


class Receipt(BaseModel):
    merchant_name: str
    total_amount: int
    line_items: list[LineItem] = []


def test_strict_schema_is_fully_required_and_closed():
    out = _strict_schema(Receipt)
    assert out["additionalProperties"] is False
    assert sorted(out["required"]) == ["line_items", "merchant_name", "total_amount"]
    # Nested model under $defs gets the same treatment.
    item = out["$defs"]["LineItem"]
    assert item["additionalProperties"] is False
    assert sorted(item["required"]) == ["name", "qty"]
    # Optional fields become nullable without defaults (strict-mode legal).
    assert item["properties"]["qty"] == {
        "anyOf": [{"type": "number"}, {"type": "null"}]
    }


def test_strict_schema_survives_unknown_shapes():
    # A schema the normalizer doesn't recognize must pass through untouched.
    out = _strict_schema(LineItem)
    assert out["properties"]["name"]["type"] == "string"
