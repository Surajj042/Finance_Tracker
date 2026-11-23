"""Recurring-transaction date advancement — parity port of calculateNextRecurringDate
from src/lib/financial.ts.

Preserves the anchor day across month-end boundaries (Jan 31 -> Feb 28/29 -> Mar 31)
and handles leap years for Feb 29. All arithmetic is UTC.
"""

import calendar
from datetime import UTC, datetime, timedelta


def calculate_next_recurring_date(
    current_date: datetime, frequency: str, start_date: datetime | None = None
) -> datetime:
    """Advance a recurring schedule to its next due date (UTC).

    - daily/weekly: +1 / +7 calendar days
    - monthly: next calendar month, clamped to its length, keeping the anchor day
      and the anchor's UTC time-of-day
    - yearly: next calendar year in the ANCHOR's month (leap-year aware), keeping
      the anchor day and time-of-day
    """
    current = current_date if current_date.tzinfo else current_date.replace(tzinfo=UTC)
    anchor = start_date if start_date else current
    if anchor.tzinfo is None:
        anchor = anchor.replace(tzinfo=UTC)
    target_day = anchor.day

    if frequency == "daily":
        return current + timedelta(days=1)
    if frequency == "weekly":
        return current + timedelta(days=7)
    if frequency == "monthly":
        # Next calendar month (JS: curMonth + 1 with year rollover).
        year, month = (current.year + (current.month // 12), (current.month % 12) + 1)
        days_in_month = calendar.monthrange(year, month)[1]
        day = min(target_day, days_in_month)
        return datetime(
            year, month, day,
            anchor.hour, anchor.minute, anchor.second, anchor.microsecond, tzinfo=UTC,
        )
    if frequency == "yearly":
        year = current.year + 1
        month = anchor.month
        days_in_month = calendar.monthrange(year, month)[1]
        day = min(target_day, days_in_month)
        return datetime(
            year, month, day,
            anchor.hour, anchor.minute, anchor.second, anchor.microsecond, tzinfo=UTC,
        )
    return current
