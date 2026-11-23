"""Timezone-safe date handling — parity port of src/lib/financial.ts date helpers.

All DB timestamps are UTC. Calendar-only strings (YYYY-MM-DD) anchor at 12:00 UTC
so local rendering does not slip to the previous day in negative-offset timezones
(the existing database already stores dates anchored this way — preserved verbatim).

Difference vs the TS original (intentional): month-range end boundary uses
23:59:59.999999 (Python µs precision) instead of 23:59:59.999 (JS ms precision)
because Postgres timestamps carry microsecond precision; the TS value would
exclude the last 999 µs of the month.
"""

import re
from datetime import UTC, datetime, timedelta

_SLASH_DATE = re.compile(r"^(\d{1,2})/(\d{1,2})/(\d{4})$")
_ISO_DATE = re.compile(r"^\d{4}-\d{2}-\d{2}$")
_ONE_MICROSECOND = timedelta(microseconds=1)


def parse_date_input(value: str | datetime) -> datetime:
    """Parse a date input into an aware UTC datetime (JS parseDateInput).

    - datetime objects pass through unchanged (naive ones treated as UTC)
    - YYYY-MM-DD anchors at 12:00 UTC
    - M/D/YYYY anchors at 12:00 UTC
    - otherwise parsed as an ISO-8601 instant (Z or offset); naive ISO values
      are interpreted as UTC (JS Date.parse treats them as local time, but the
      app always sends offsets — UTC is the safe backend default)
    """
    if isinstance(value, datetime):
        return value if value.tzinfo else value.replace(tzinfo=UTC)

    value = value.strip()
    if _ISO_DATE.match(value):
        year, month, day = (int(part) for part in value.split("-"))
        return datetime(year, month, day, 12, 0, 0, tzinfo=UTC)

    slash = _SLASH_DATE.match(value)
    if slash:
        month, day, year = (int(part) for part in slash.groups())
        return datetime(year, month, day, 12, 0, 0, tzinfo=UTC)

    # Python 3.11+ fromisoformat handles the "Z" suffix natively.
    parsed = datetime.fromisoformat(value)
    if parsed.tzinfo is None:
        parsed = parsed.replace(tzinfo=UTC)
    return parsed.astimezone(UTC)


def get_utc_month_range(year: int, month: int) -> tuple[datetime, datetime]:
    """Exact UTC month boundaries for DB filters. `month` is 1-based (1 = January).

    Returns (start, end): the 1st at 00:00:00.000000 and the last day at
    23:59:59.999999 — e.g. get_utc_month_range(2024, 2) covers the entire
    leap-year February 2024.
    """
    if not 1 <= month <= 12:
        raise ValueError("month must be 1-12")

    start = datetime(year, month, 1, 0, 0, 0, 0, tzinfo=UTC)
    if month == 12:
        end = datetime(year, 12, 31, 23, 59, 59, 999999, tzinfo=UTC)
    else:
        end = datetime(year, month + 1, 1, tzinfo=UTC) - _ONE_MICROSECOND
    return start, end
