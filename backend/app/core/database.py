"""Async SQLAlchemy engine + session factory for the FinSpace backend.

One engine per process (module singleton) — never per request. Connections are
lazily established on first use, so importing this module is always safe.

Supabase notes (see documents/MIGRATION_PLAN.md):
- Session pooler (port 5432) supports named prepared statements — one network
  round trip per query after the first execution.
- Transaction pooler (port 6543, PgBouncer transaction mode) does NOT reliably
  support them — statement caching is disabled automatically when the URL
  points at :6543, which DOUBLES per-query latency (2 round trips: prepare +
  execute). Prefer the :5432 session pooler.

Latency levers, all live-measured (2026-11-22, ~150ms RTT to ap-northeast-1):
- pool_pre_ping is DISABLED: it added ~450ms (~3 round trips) to every single
  request. Stale-socket safety is provided instead by the GET retry middleware
  (main.py) + the pool keeper below, without a per-request tax.
- pool_recycle stays long: recycled conns must be re-established at ~3s
  (TCP+TLS+SCRAM to Tokyo), so proactively recycling is worse than the retry.
- ReadonlySessionLocal: AUTOCOMMIT sessions for pure reads — no BEGIN/COMMIT
  framing, no transaction round trips. NEVER hand one to a service that writes:
  session.begin() silently no-ops under AUTOCOMMIT, so atomicity would vanish.
- read_parallel: fan independent read queries out over the warm pool; wall time
  becomes max(query) instead of sum(queries). Measured 8 queries: 1550ms
  sequential vs 156ms parallel.
"""

import asyncio
from collections.abc import AsyncIterator, Awaitable, Callable, Sequence

from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker, create_async_engine
from sqlalchemy.orm import DeclarativeBase

from app.core.config import get_settings

settings = get_settings()


class Base(DeclarativeBase):
    """Declarative base for all ORM models (mapped 1:1 onto existing tables)."""


def _build_engine_kwargs(url: str) -> dict:
    kwargs: dict = dict(
        # Supabase session pooler caps simultaneous CLIENT connections (measured
        # EMAXCONNSESSION at 15 on this project). 11 + 3 overflow = 14, one
        # under the cap; parallel reads below are sized to fit inside it.
        pool_size=11,
        max_overflow=3,
        # Measured +~450ms per request with this on (3 round trips to Tokyo).
        # Stale sockets are handled by the GET retry middleware + pool keeper.
        pool_pre_ping=False,
        pool_recycle=1800,
        pool_use_lifo=True,
    )
    # Transaction pooler (PgBouncer transaction mode): named prepared statements
    # are not supported — disable asyncpg's statement cache on that URL.
    if ":6543" in url:
        kwargs["connect_args"] = {
            "statement_cache_size": 0,
            "prepared_statement_cache_size": 0,
            "command_timeout": 15,
            "timeout": 10,
        }
    else:
        kwargs["connect_args"] = {"command_timeout": 15, "timeout": 10}
    return kwargs


engine = create_async_engine(settings.database_url, **_build_engine_kwargs(settings.database_url))

SessionLocal = async_sessionmaker(engine, class_=AsyncSession, expire_on_commit=False)

# AUTOCOMMIT sessions for pure-read paths: statements run and commit
# immediately — no BEGIN/COMMIT round trips. Read-only by convention; see
# module docstring. Mutations MUST use SessionLocal sessions.
ReadonlySessionLocal = async_sessionmaker(
    engine,
    class_=AsyncSession,
    expire_on_commit=False,
    execution_options={"isolation_level": "AUTOCOMMIT"},
)


async def get_session() -> AsyncIterator[AsyncSession]:
    """FastAPI dependency yielding a session per request."""
    async with SessionLocal() as session:
        yield session


async def get_read_session() -> AsyncIterator[AsyncSession]:
    """FastAPI dependency for GET-only endpoints (autocommit, no txn framing)."""
    async with ReadonlySessionLocal() as session:
        yield session


async def read_parallel(
    tasks: Sequence[Callable[[AsyncSession], Awaitable]],
) -> list:
    """Run independent read queries concurrently, one autocommit session each.

    At Supabase's ~150ms+ RTT, N sequential queries cost N round trips; this
    collapses wall time to the slowest single query. Sessions die with their
    task, so the pool returns to its steady state afterwards.
    """
    async def run(task: Callable[[AsyncSession], Awaitable]):
        async with ReadonlySessionLocal() as session:
            return await task(session)

    return list(await asyncio.gather(*(run(task) for task in tasks)))


async def keep_pool_warm(interval_seconds: float = 60) -> None:
    """Ping every pooled connection periodically so idle gaps never leave
    stale sockets (pool_pre_ping was measured at ~450ms/request) and never
    pay the ~3s reconnect. Concurrent checkouts guarantee distinct conns.
    """
    from sqlalchemy import text
    from sqlalchemy.pool import QueuePool

    pool = engine.pool
    if not isinstance(pool, QueuePool):
        return

    # Ping at least 6 at boot (holding headroom under the pooler's 15-client
    # cap), and keep any already-open checked-in LIFO connections warm too.
    base_warm = min(6, pool.size())
    while True:
        ping_count = max(base_warm, min(pool.checkedin(), pool.size()))

        async def ping():
            try:
                async with engine.connect() as conn:
                    await conn.execute(text("SELECT 1"))
            except Exception:
                pass

        # Ping first, then sleep: the server boots with a warm pool.
        await asyncio.gather(*(ping() for _ in range(ping_count)), return_exceptions=True)
        await asyncio.sleep(interval_seconds)
