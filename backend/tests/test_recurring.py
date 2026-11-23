"""Parity tests for recurring schedule advancement
(mirror of calculateNextRecurringDate cases in src/lib/financial.test.ts)."""

from datetime import UTC, datetime

from app.utils.recurring import calculate_next_recurring_date


class TestRecurringAdvancement:
    def test_daily_weekly_monthly_yearly(self):
        base = datetime(2026, 1, 15, tzinfo=UTC)  # 2026-01-15

        assert calculate_next_recurring_date(base, "daily") == datetime(2026, 1, 16, tzinfo=UTC)
        assert calculate_next_recurring_date(base, "weekly") == datetime(2026, 1, 22, tzinfo=UTC)
        assert calculate_next_recurring_date(base, "monthly") == datetime(2026, 2, 15, tzinfo=UTC)
        assert calculate_next_recurring_date(base, "yearly") == datetime(2027, 1, 15, tzinfo=UTC)

    def test_month_end_anchor_days_recover(self):
        # Jan 31 -> Feb 28 -> Mar 31 -> Apr 30 -> May 31 (anchor day always recovers)
        anchor = datetime(2026, 1, 31, tzinfo=UTC)

        feb = calculate_next_recurring_date(anchor, "monthly", anchor)
        assert (feb.year, feb.month, feb.day) == (2026, 2, 28)

        mar = calculate_next_recurring_date(feb, "monthly", anchor)
        assert (mar.year, mar.month, mar.day) == (2026, 3, 31)

        apr = calculate_next_recurring_date(mar, "monthly", anchor)
        assert (apr.year, apr.month, apr.day) == (2026, 4, 30)

        may = calculate_next_recurring_date(apr, "monthly", anchor)
        assert (may.year, may.month, may.day) == (2026, 5, 31)

    def test_leap_year_feb_29(self):
        leap_anchor = datetime(2024, 2, 29, tzinfo=UTC)

        # 2025 (non-leap) -> Feb 28, never Mar 1
        next_year = calculate_next_recurring_date(leap_anchor, "yearly", leap_anchor)
        assert (next_year.year, next_year.month, next_year.day) == (2025, 2, 28)

        # 2028 (leap) -> back to Feb 29
        year_2027 = datetime(2027, 2, 28, tzinfo=UTC)
        leap_2028 = calculate_next_recurring_date(year_2027, "yearly", leap_anchor)
        assert (leap_2028.year, leap_2028.month, leap_2028.day) == (2028, 2, 29)

    def test_december_rolls_to_next_january(self):
        dec = datetime(2026, 12, 15, tzinfo=UTC)
        jan = calculate_next_recurring_date(dec, "monthly", dec)
        assert (jan.year, jan.month, jan.day) == (2027, 1, 15)

    def test_preserves_anchor_time_of_day(self):
        anchor = datetime(2026, 1, 31, 9, 30, 15, tzinfo=UTC)
        feb = calculate_next_recurring_date(anchor, "monthly", anchor)
        assert (feb.hour, feb.minute, feb.second) == (9, 30, 15)

    def test_unknown_frequency_returns_current(self):
        base = datetime(2026, 1, 15, tzinfo=UTC)
        assert calculate_next_recurring_date(base, "hourly") == base

    def test_naive_datetimes_treated_as_utc(self):
        naive = datetime(2026, 1, 15)
        result = calculate_next_recurring_date(naive, "daily")
        assert result.tzinfo is UTC
        assert result == datetime(2026, 1, 16, tzinfo=UTC)
