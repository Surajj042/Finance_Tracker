"""Timezone-safe date handling — parity port of src/lib/financial.ts and
src/lib/budget-cycle.ts date helpers.

All DB timestamps are UTC. Calendar-only strings (YYYY-MM-DD) anchor at 12:00 UTC
so local rendering does not slip to the previous day in negative-offset timezones
(the existing database already stores dates anchored this way — preserved verbatim).

Difference vs the TS original (intentional): month-range end boundary uses
23:59:59.999999 (Python µs precision) instead of 23:59:59.999 (JS ms precision)
because Postgres timestamps carry microsecond precision; the TS value would
exclude the last 999 µs of the month.
"""

import calendar
import re
from dataclasses import dataclass
from datetime import UTC, date, datetime, timedelta
from typing import Any
from zoneinfo import ZoneInfo, ZoneInfoNotFoundError

_SLASH_DATE = re.compile(r"^(\d{1,2})/(\d{1,2})/(\d{4})$")
_ISO_DATE = re.compile(r"^\d{4}-\d{2}-\d{2}$")
_ISO_PREFIX = re.compile(r"^(\d{4})-(\d{2})-(\d{2})(?:$|[T\s])")
_ONE_MICROSECOND = timedelta(microseconds=1)


@dataclass(frozen=True)
class BudgetCycleConfig:
    cycle_start_day: int = 1
    shift_weekend_to_friday: bool = False

    @property
    def is_custom(self) -> bool:
        return self.cycle_start_day != 1 or self.shift_weekend_to_friday


def normalize_cycle_start_day(value: Any) -> int:
    try:
        num = int(float(value))
    except (TypeError, ValueError):
        return 1
    return max(1, min(31, num))


def parse_budget_cycle_config(preferences: dict[str, Any] | None) -> BudgetCycleConfig:
    if not isinstance(preferences, dict):
        return BudgetCycleConfig()
    raw = preferences.get("budgetCycle")
    if not isinstance(raw, dict):
        raw = preferences.get("budget_cycle")
    if not isinstance(raw, dict):
        return BudgetCycleConfig()
    day = normalize_cycle_start_day(
        raw.get("cycleStartDay") if raw.get("cycleStartDay") is not None else raw.get("cycle_start_day")
    )
    shift = bool(
        raw.get("shiftWeekendToFriday")
        if raw.get("shiftWeekendToFriday") is not None
        else raw.get("shift_weekend_to_friday", False)
    )
    return BudgetCycleConfig(cycle_start_day=day, shift_weekend_to_friday=shift)


def to_local_date(value: date | datetime | str) -> date:
    """Extract calendar YYYY-MM-DD cleanly without UTC-midnight drift on ISO prefixes."""
    if isinstance(value, datetime):
        return value.date()
    if isinstance(value, date):
        return value
    s = value.strip()
    m = _ISO_PREFIX.match(s)
    if m:
        return date(int(m.group(1)), int(m.group(2)), int(m.group(3)))
    return parse_date_input(s).date()


def _add_months(year: int, month: int, delta: int) -> tuple[int, int]:
    idx = (year * 12 + (month - 1)) + delta
    return idx // 12, (idx % 12) + 1


def _cycle_start_for_nominal_month(
    year: int, month: int, config: BudgetCycleConfig
) -> date:
    days_in_month = calendar.monthrange(year, month)[1]
    start = date(year, month, min(config.cycle_start_day, days_in_month))
    if config.shift_weekend_to_friday:
        # Python weekday(): Monday=0 .. Friday=4, Saturday=5, Sunday=6
        wd = start.weekday()
        if wd == 5:
            start -= timedelta(days=1)
        elif wd == 6:
            start -= timedelta(days=2)
    return start


def _format_cycle_range_label(start: date, end: date) -> str:
    if start.year != end.year:
        return f"{start.day} {start.strftime('%b')} {start.year} - {end.day} {end.strftime('%b')} {end.year}"
    return f"{start.day} {start.strftime('%b')} - {end.day} {end.strftime('%b')}"


def _build_cycle_from_anchor(
    anchor_year: int, anchor_month: int, config: BudgetCycleConfig
) -> dict[str, Any]:
    start = _cycle_start_for_nominal_month(anchor_year, anchor_month, config)
    ny, nm = _add_months(anchor_year, anchor_month, 1)
    next_start = _cycle_start_for_nominal_month(ny, nm, config)
    end = next_start - timedelta(days=1)

    total_days = (end - start).days + 1
    range_label = _format_cycle_range_label(start, end)
    is_standard = not config.is_custom
    label = start.strftime("%B %Y") if is_standard else range_label
    short_label = start.strftime("%b") if is_standard else f"{start.day} {start.strftime('%b')}"

    return {
        "start": start,
        "end": end,
        "startStr": start.isoformat(),
        "endStr": end.isoformat(),
        "label": label,
        "rangeLabel": range_label,
        "shortLabel": short_label,
        "anchorYear": anchor_year,
        "anchorMonth": anchor_month,  # 1-based in Python
        "totalDays": total_days,
    }


def get_cycle_for(
    target_date: date | datetime | str,
    config: BudgetCycleConfig | int = 1,
    *,
    shift_weekend_to_friday: bool = False,
) -> dict[str, Any]:
    cfg = (
        config
        if isinstance(config, BudgetCycleConfig)
        else BudgetCycleConfig(
            cycle_start_day=normalize_cycle_start_day(config),
            shift_weekend_to_friday=shift_weekend_to_friday,
        )
    )
    target = to_local_date(target_date)
    for delta in (1, 0, -1, -2):
        cy, cm = _add_months(target.year, target.month, delta)
        start = _cycle_start_for_nominal_month(cy, cm, cfg)
        if target >= start:
            return _build_cycle_from_anchor(cy, cm, cfg)
    return _build_cycle_from_anchor(target.year, target.month, cfg)


def shift_cycle(
    cycle: dict[str, Any], offset: int, config: BudgetCycleConfig
) -> dict[str, Any]:
    ny, nm = _add_months(cycle["anchorYear"], cycle["anchorMonth"], offset)
    return _build_cycle_from_anchor(ny, nm, config)


def resolve_timezone(tz_name: str | None) -> tuple[str, ZoneInfo]:
    """Return a validated IANA timezone name + ZoneInfo, defaulting to UTC."""
    if isinstance(tz_name, str):
        cleaned = tz_name.strip()
        if cleaned:
            try:
                return cleaned, ZoneInfo(cleaned)
            except (ZoneInfoNotFoundError, ValueError):
                pass
    return "UTC", ZoneInfo("UTC")


def unpack_profile_row(row: Any) -> tuple[dict | None, str | None]:
    """Unpack (preferences, timezone) from a SQL row, tuple, or legacy dict mock."""
    if row is None:
        return None, None
    if isinstance(row, dict):
        return row, None
    return row[0], (row[1] if len(row) > 1 else None)


def user_today(
    tz_name: str | None = None,
    now_utc: datetime | None = None,
) -> date:
    """Today's calendar date in the user's configured IANA timezone."""
    _, tz = resolve_timezone(tz_name)
    inst = now_utc or datetime.now(UTC)
    if inst.tzinfo is None:
        inst = inst.replace(tzinfo=UTC)
    return inst.astimezone(tz).date()


def utc_to_local_date(
    value: date | datetime | str,
    tz_name: str | None = None,
) -> date:
    """Convert a UTC timestamp (naive or aware) to a calendar date in tz_name."""
    if isinstance(value, date) and not isinstance(value, datetime):
        return value
    dt = parse_date_input(value) if isinstance(value, str) else value
    if dt.tzinfo is None:
        dt = dt.replace(tzinfo=UTC)
    _, tz = resolve_timezone(tz_name)
    return dt.astimezone(tz).date()


def get_current_cycle(
    config: BudgetCycleConfig | None = None,
    ref_date: date | datetime | str | None = None,
    timezone: str | None = None,
) -> dict[str, Any]:
    cfg = config or BudgetCycleConfig()
    ref = to_local_date(ref_date) if ref_date is not None else user_today(timezone)
    return get_cycle_for(ref, cfg)


def get_previous_cycles(
    count: int,
    config: BudgetCycleConfig | None = None,
    ref_date: date | datetime | str | None = None,
    include_current: bool = True,
) -> list[dict[str, Any]]:
    if count <= 0:
        return []
    cfg = config or BudgetCycleConfig()
    current = get_current_cycle(cfg, ref_date)
    end_offset = 0 if include_current else -1
    return [shift_cycle(current, end_offset - i, cfg) for i in range(count - 1, -1, -1)]


def cycle_naive_utc_bounds(
    cycle: dict[str, Any],
    timezone: str | None = None,
) -> tuple[datetime, datetime]:
    """Naive UTC datetime bounds covering [start 00:00 .. end 23:59:59.999999] in timezone."""
    s: date = cycle["start"]
    e: date = cycle["end"]
    tz_name, tz = resolve_timezone(timezone)
    if tz_name == "UTC":
        return (
            datetime(s.year, s.month, s.day, 0, 0, 0, 0),
            datetime(e.year, e.month, e.day, 23, 59, 59, 999999),
        )
    local_start = datetime(s.year, s.month, s.day, 0, 0, 0, 0, tzinfo=tz)
    local_end = datetime(e.year, e.month, e.day, 23, 59, 59, 999999, tzinfo=tz)
    return (
        local_start.astimezone(UTC).replace(tzinfo=None),
        local_end.astimezone(UTC).replace(tzinfo=None),
    )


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
