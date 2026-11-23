"""Parity tests for UTC date boundaries (mirror of src/lib/financial.test.ts)."""

from datetime import UTC, datetime

import pytest

from app.utils.dates import get_utc_month_range, parse_date_input


class TestUtcMonthRange:
    def test_november_2026(self):
        start, end = get_utc_month_range(2026, 11)
        assert start == datetime(2026, 11, 1, 0, 0, 0, 0, tzinfo=UTC)
        assert end == datetime(2026, 11, 30, 23, 59, 59, 999999, tzinfo=UTC)

    def test_leap_february_2024(self):
        start, end = get_utc_month_range(2024, 2)
        assert start == datetime(2024, 2, 1, tzinfo=UTC)
        assert end == datetime(2024, 2, 29, 23, 59, 59, 999999, tzinfo=UTC)

    def test_december_rolls_into_same_year(self):
        start, end = get_utc_month_range(2026, 12)
        assert start == datetime(2026, 12, 1, tzinfo=UTC)
        assert end == datetime(2026, 12, 31, 23, 59, 59, 999999, tzinfo=UTC)

    def test_rejects_invalid_month(self):
        with pytest.raises(ValueError):
            get_utc_month_range(2026, 0)
        with pytest.raises(ValueError):
            get_utc_month_range(2026, 13)


class TestParseDateInput:
    def test_calendar_date_anchors_at_noon_utc(self):
        assert parse_date_input("2026-11-12") == datetime(2026, 11, 12, 12, 0, 0, tzinfo=UTC)

    def test_slash_date_anchors_at_noon_utc(self):
        assert parse_date_input("11/12/2026") == datetime(2026, 11, 12, 12, 0, 0, tzinfo=UTC)

    def test_passes_datetime_through(self):
        value = datetime(2026, 11, 12, 8, 30, tzinfo=UTC)
        assert parse_date_input(value) is value

    def test_iso_instant_with_z(self):
        parsed = parse_date_input("2026-11-12T08:30:00Z")
        assert parsed == datetime(2026, 11, 12, 8, 30, tzinfo=UTC)

    def test_naive_iso_treated_as_utc(self):
        parsed = parse_date_input("2026-11-12T08:30:00")
        assert parsed.tzinfo is UTC
