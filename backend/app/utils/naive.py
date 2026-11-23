"""UTC helpers for the timestamp-without-time-zone columns used by the legacy schema.

Drizzle's pg `timestamp()` maps to `timestamp WITHOUT time zone`. postgres.js wrote
UTC wall-clock values, so all writes here convert aware datetimes to naive UTC and
reads keep them naive (Pydantic serializes them without a Z suffix, which preserves
the exact string shapes the frontend parsed before the migration).
"""

from datetime import UTC, datetime


def utcnow() -> datetime:
    """Current UTC time as a naive datetime (for timestamp-without-tz columns)."""
    return datetime.now(UTC).replace(tzinfo=None)


def to_naive_utc(value: datetime) -> datetime:
    """Normalize any datetime (naive or aware) to naive UTC."""
    if value.tzinfo is None:
        return value
    return value.astimezone(UTC).replace(tzinfo=None)
