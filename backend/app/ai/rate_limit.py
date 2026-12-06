"""Per-user sliding-window rate limiter for `/api/v1/ai/*` endpoints."""

import time
from collections import deque

from fastapi import Depends

from app.core.errors import RateLimitError
from app.core.security import AuthUser
from app.deps import get_current_user

_WINDOW_SECONDS = 60.0
_MAX_REQUESTS_PER_WINDOW = 30
_BUCKETS: dict[str, deque[float]] = {}


def check_ai_rate_limit(
    key: str,
    *,
    max_requests: int = _MAX_REQUESTS_PER_WINDOW,
    window_seconds: float = _WINDOW_SECONDS,
) -> None:
    now = time.monotonic()
    cutoff = now - window_seconds
    bucket = _BUCKETS.get(key)
    if bucket is None:
        bucket = deque()
        _BUCKETS[key] = bucket
    while bucket and bucket[0] < cutoff:
        bucket.popleft()
    if len(bucket) >= max_requests:
        raise RateLimitError()
    bucket.append(now)


def reset_rate_limits() -> None:
    _BUCKETS.clear()


async def enforce_ai_rate_limit(user: AuthUser = Depends(get_current_user)) -> None:
    check_ai_rate_limit(str(user.id))
