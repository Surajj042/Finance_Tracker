"""How long does an idle pooled connection survive on each pooler port?

Ping a held connection after increasing idle gaps; the first failure or
multi-RTT response marks the reap point. Also times fresh-connect latency.
"""

import asyncio
import time

from sqlalchemy import text
from sqlalchemy.ext.asyncio import create_async_engine

from app.core.config import get_settings


async def idle_survival(url: str, connect_args: dict | None) -> None:
    engine = create_async_engine(url, pool_pre_ping=False, connect_args=connect_args or {})
    conn = await engine.connect()
    gaps = [2, 5, 10, 15, 30, 60]
    results = []
    for gap in gaps:
        await asyncio.sleep(gap)
        t0 = time.perf_counter()
        try:
            await conn.execute(text("SELECT 1"))
            results.append((gap, round((time.perf_counter() - t0) * 1000), "ok"))
        except Exception as exc:
            results.append((gap, None, type(exc).__name__))
            break
    print(f"  {url.split('@')[1]}: {results}")
    await engine.dispose()


async def cold_connect(url: str, connect_args: dict | None, n: int = 5) -> None:
    engine = create_async_engine(
        url, pool_pre_ping=False, connect_args=connect_args or {},
        pool_size=0, max_overflow=n,
    )
    t0 = time.perf_counter()
    async def one():
        async with engine.connect() as c:
            await c.execute(text("SELECT 1"))
    await asyncio.gather(*(one() for _ in range(n)))
    print(f"  cold x{n} parallel: {(time.perf_counter() - t0) * 1000:.0f}ms")
    await engine.dispose()


async def main() -> None:
    url6543 = get_settings().database_url
    url5432 = url6543.replace(":6543/", ":5432/")
    ca6543 = {"statement_cache_size": 0, "prepared_statement_cache_size": 0}

    print("Idle survival on :5432 (session pooler):")
    await idle_survival(url5432, None)
    print("Idle survival on :6543 (transaction pooler):")
    await idle_survival(url6543, ca6543)
    print("Cold connect cost :5432:")
    await cold_connect(url5432, None)
    print("Cold connect cost :6543:")
    await cold_connect(url6543, ca6543)


if __name__ == "__main__":
    asyncio.run(main())
