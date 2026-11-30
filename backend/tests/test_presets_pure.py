"""Pure-logic tests for One-Tap Presets: pin limit, suggestion heuristic, tags."""

from datetime import datetime, timedelta
from uuid import UUID

import pytest

from app.core.errors import ValidationError
from app.services.preset_service import (
    MAX_PINNED_PRESETS,
    compute_preset_suggestions,
    enforce_pinned_limit,
    normalize_tags,
)

ACC_ID = UUID("11111111-1111-1111-1111-111111111111")
CAT_COFFEE = UUID("22222222-2222-2222-2222-222222222222")
CAT_BUS = UUID("33333333-3333-3333-3333-333333333333")


def test_enforce_pinned_limit_allows_up_to_5_and_blocks_6th():
    # 4 pinned -> adding 5th allowed
    enforce_pinned_limit(4, target_pinned=True, was_already_pinned=False)
    # 5 pinned -> adding unpinned allowed
    enforce_pinned_limit(MAX_PINNED_PRESETS, target_pinned=False, was_already_pinned=False)
    # 5 pinned -> editing an already pinned preset allowed
    enforce_pinned_limit(MAX_PINNED_PRESETS, target_pinned=True, was_already_pinned=True)

    # 5 pinned -> pinning a 6th fails with friendly message
    with pytest.raises(ValidationError) as exc_info:
        enforce_pinned_limit(MAX_PINNED_PRESETS, target_pinned=True, was_already_pinned=False)
    assert "up to 5" in str(exc_info.value).lower()


def test_normalize_tags_trims_hashes_and_deduplicates():
    assert normalize_tags(["#coffee", "Coffee", " daily ", "", "commute"]) == [
        "coffee",
        "daily",
        "commute",
    ]


def test_compute_preset_suggestions_detects_4x_in_30_days_and_respects_filters():
    now = datetime(2026, 5, 15, 12, 0, 0)
    txns = [
        # 4x Coffee at -12000 within 30 days -> should suggest
        *[
            {
                "merchant": "Morning Coffee",
                "amount": -12000,
                "type": "expense",
                "date": now - timedelta(days=i),
                "category_id": CAT_COFFEE,
                "category_name": "Dining & Drinks",
                "category_icon": "Coffee",
                "category_color": "#F59E0B",
                "account_id": ACC_ID,
                "account_name": "Cash",
                "transfer_group_id": None,
            }
            for i in range(4)
        ],
        # 3x Bus -> below threshold of 4
        *[
            {
                "merchant": "Bus Ride",
                "amount": -5000,
                "type": "expense",
                "date": now - timedelta(days=i),
                "category_id": CAT_BUS,
                "account_id": ACC_ID,
                "transfer_group_id": None,
            }
            for i in range(3)
        ],
        # 4x Transfer -> excluded
        *[
            {
                "merchant": "Internal Transfer",
                "amount": -10000,
                "type": "transfer",
                "date": now - timedelta(days=i),
                "category_id": None,
                "account_id": ACC_ID,
                "transfer_group_id": UUID("99999999-9999-9999-9999-999999999999"),
            }
            for i in range(4)
        ],
        # Old (>30 days) transactions -> excluded
        *[
            {
                "merchant": "Old Lunch",
                "amount": -25000,
                "type": "expense",
                "date": now - timedelta(days=45 + i),
                "category_id": CAT_COFFEE,
                "account_id": ACC_ID,
                "transfer_group_id": None,
            }
            for i in range(5)
        ],
    ]

    suggestions = compute_preset_suggestions(
        txns, presets=[], dismissed_keys=set(), default_currency="NPR", now=now
    )
    assert len(suggestions) == 1
    assert suggestions[0]["merchant"] == "Morning Coffee"
    assert suggestions[0]["amount_minor"] == 12000
    assert suggestions[0]["currency"] == "NPR"
    assert suggestions[0]["occurrence_count"] == 4

    # Dismissing hides it
    dismissed = compute_preset_suggestions(
        txns, presets=[], dismissed_keys={suggestions[0]["key"]}, default_currency="NPR", now=now
    )
    assert dismissed == []

    # Already saved matching preset hides it
    already = compute_preset_suggestions(
        txns,
        presets=[{"merchant": "morning coffee", "amount_minor": 12000, "category_id": CAT_COFFEE}],
        now=now,
    )
    assert already == []
