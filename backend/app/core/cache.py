"""Tiny in-process TTL cache.

Phase 1 replacement for the Next.js `unstable_cache` per-user tags in
src/lib/data/cached-queries.ts and the ShareHub market-data cache.
Redis can replace this later without touching call sites (get/set/put API).
"""

import time
from dataclasses import dataclass
from typing import Any


@dataclass(frozen=True)
class _Entry:
    value: Any
    expires_at: float


class TTLCache:
    def __init__(self, maxsize: int = 1024) -> None:
        self._store: dict[str, _Entry] = {}
        self._maxsize = maxsize

    def get(self, key: str) -> Any | None:
        entry = self._store.get(key)
        if entry is None:
            return None
        if entry.expires_at < time.monotonic():
            self._store.pop(key, None)
            return None
        return entry.value

    def set(self, key: str, value: Any, ttl_seconds: float) -> None:
        if len(self._store) >= self._maxsize:
            # Cheap eviction: drop everything expired, then the oldest entries.
            now = time.monotonic()
            expired = [k for k, v in self._store.items() if v.expires_at < now]
            for k in expired:
                self._store.pop(k, None)
            while len(self._store) >= self._maxsize:
                self._store.pop(next(iter(self._store)))

        self._store[key] = _Entry(value=value, expires_at=time.monotonic() + ttl_seconds)

    def invalidate(self, key: str) -> None:
        self._store.pop(key, None)

    def invalidate_prefix(self, prefix: str) -> None:
        for key in [k for k in self._store if k.startswith(prefix)]:
            self._store.pop(key, None)


# Shared caches. Cache keys follow the old tag convention: "categories:{user_id}" etc.
app_cache = TTLCache()
market_cache = TTLCache(maxsize=256)
