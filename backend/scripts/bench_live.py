"""Live performance benchmark — Phase 1 diagnostic + Phase 3 verification.

Read-only against the real Supabase project:
  A. Connection RTT (SELECT 1 latency distribution through the production pool).
  B. Live index inventory for the hot tables (verifies migrations are applied).
  C. EXPLAIN ANALYZE of the dashboard aggregate/list queries for a real user.
  D. Endpoint timing through the real ASGI app (auth dependency overridden to a
     real profile row; JWT verification skipped — it is <1ms local on JWKS hit).
     Per-request DB attribution via cursor_execute listeners: wall vs DB time
     vs query count.

Run: backend/.venv/bin/python scripts/bench_live.py [--out /tmp/bench.json]
"""

import argparse
import asyncio
import json
import statistics
import time
from contextvars import ContextVar
from uuid import UUID

import httpx
from sqlalchemy import event, text

from app.core.database import engine
from app.core.security import AuthUser
from app.deps import get_current_user
from app.main import app

PER_REQUEST: ContextVar = ContextVar("bench_db_stats", default=None)

INDEX_TABLES = [
    "transactions", "accounts", "categories", "budgets", "savings_goals",
    "recurring_transactions", "portfolio_holdings", "profiles",
    "dashboard_layouts", "watchlists", "plaid_items",
]

EXPLAIN_QUERIES = [
    ("agg_monthly_flows", (
        "SELECT EXTRACT(YEAR FROM date)::int, EXTRACT(MONTH FROM date)::int - 1, "
        "COALESCE(SUM(CASE WHEN type = 'income' THEN ABS(amount) ELSE 0 END), 0), "
        "COALESCE(SUM(CASE WHEN type = 'expense' THEN ABS(amount) ELSE 0 END), 0) "
        "FROM transactions WHERE user_id = :uid AND type <> 'transfer' "
        "AND transfer_group_id IS NULL GROUP BY 1, 2 ORDER BY 1, 2"
    )),
    ("agg_investment_flows", (
        "SELECT EXTRACT(YEAR FROM t.date)::int, EXTRACT(MONTH FROM t.date)::int - 1, "
        "COALESCE(SUM(CASE WHEN t.type = 'income' THEN ABS(t.amount) ELSE 0 END), 0), "
        "COALESCE(SUM(CASE WHEN t.type = 'expense' THEN ABS(t.amount) ELSE 0 END), 0) "
        "FROM transactions t JOIN accounts a ON a.id = t.account_id "
        "WHERE t.user_id = :uid AND a.type IN ('investment', 'savings') "
        "AND t.type <> 'transfer' AND t.transfer_group_id IS NULL "
        "GROUP BY 1, 2 ORDER BY 1, 2"
    )),
    ("agg_daily_flows_30d", (
        "SELECT to_char(date, 'YYYY-MM-DD'), "
        "COALESCE(SUM(CASE WHEN type = 'income' THEN ABS(amount) ELSE 0 END), 0), "
        "COALESCE(SUM(CASE WHEN type = 'expense' THEN ABS(amount) ELSE 0 END), 0) "
        "FROM transactions WHERE user_id = :uid "
        "AND date >= now() - interval '30 days' AND type <> 'transfer' "
        "AND transfer_group_id IS NULL GROUP BY 1 ORDER BY 1"
    )),
    ("agg_earliest", (
        "SELECT MIN(date) FROM transactions WHERE user_id = :uid"
    )),
    ("list_transactions_150", (
        "SELECT * FROM transactions WHERE user_id = :uid "
        "ORDER BY date DESC LIMIT 150"
    )),
    ("list_accounts", "SELECT * FROM accounts WHERE user_id = :uid ORDER BY updated_at DESC"),
    ("list_categories", "SELECT * FROM categories WHERE user_id = :uid ORDER BY created_at"),
]

ENDPOINTS = [
    "/api/v1/dashboard/data",
    "/api/v1/transactions",
    "/api/v1/accounts",
    "/api/v1/categories",
    "/api/v1/budgets",
    "/api/v1/goals",
    "/api/v1/recurring",
    "/api/v1/reports",
    "/api/v1/profile",
    "/api/v1/holdings",
]


def _before_cursor_execute(conn, cursor, statement, parameters, context, executemany):
    stats = PER_REQUEST.get()
    if stats is not None:
        stats["_t0"] = time.perf_counter()


def _after_cursor_execute(conn, cursor, statement, parameters, context, executemany):
    stats = PER_REQUEST.get()
    if stats is not None and "_t0" in stats:
        stats["db_ms"] += (time.perf_counter() - stats.pop("_t0")) * 1000
        stats["count"] += 1


event.listen(engine.sync_engine, "before_cursor_execute", _before_cursor_execute)
event.listen(engine.sync_engine, "after_cursor_execute", _after_cursor_execute)


async def rtt_probe() -> dict:
    async with engine.connect() as conn:
        samples = []
        for _ in range(15):
            t0 = time.perf_counter()
            await conn.execute(text("SELECT 1"))
            samples.append((time.perf_counter() - t0) * 1000)
    return {
        "min_ms": round(min(samples), 1),
        "median_ms": round(statistics.median(samples), 1),
        "p95_ms": round(sorted(samples)[int(len(samples) * 0.95) - 1], 1),
        "max_ms": round(max(samples), 1),
    }


async def db_inventory() -> dict:
    out: dict = {}
    async with engine.connect() as conn:
        # Real user with the most transactions (realistic data volume).
        uid = (
            await conn.execute(text(
                "SELECT p.id FROM profiles p "
                "LEFT JOIN transactions t ON t.user_id = p.id "
                "GROUP BY p.id ORDER BY count(t.id) DESC NULLS LAST LIMIT 1"
            ))
        ).scalar_one_or_none()
        out["bench_user_id"] = str(uid) if uid else None

        for table in INDEX_TABLES:
            rows = (
                await conn.execute(text(
                    "SELECT indexname, indexdef FROM pg_indexes "
                    "WHERE tablename = :t ORDER BY indexname"
                ), {"t": table})
            ).all()
            out[f"indexes:{table}"] = [r.indexdef for r in rows]

        out["row_counts"] = dict(
            (
                await conn.execute(text(
                    "SELECT 'transactions', count(*) FROM transactions "
                    "WHERE user_id = :uid UNION ALL "
                    "SELECT 'accounts', count(*) FROM accounts WHERE user_id = :uid UNION ALL "
                    "SELECT 'categories', count(*) FROM categories WHERE user_id = :uid UNION ALL "
                    "SELECT 'budgets', count(*) FROM budgets WHERE user_id = :uid UNION ALL "
                    "SELECT 'savings_goals', count(*) FROM savings_goals WHERE user_id = :uid UNION ALL "
                    "SELECT 'portfolio_holdings', count(*) FROM portfolio_holdings WHERE user_id = :uid"
                ), {"uid": uid})
            ).all()
        ) if uid else {}

        plans = {}
        for name, sql in EXPLAIN_QUERIES:
            plan = (
                await conn.execute(text(f"EXPLAIN (ANALYZE, BUFFERS, FORMAT JSON) {sql}"), {"uid": uid})
            ).scalar_one()
            top = plan[0]
            plans[name] = {
                "exec_ms": round(top["Execution Time"], 2),
                "rows": top["Plan"].get("Actual Rows"),
                "plan": top["Plan"]["Node Type"] + (
                    f" on {top['Plan'].get('Relation Name')}"
                    if top["Plan"].get("Relation Name") else ""
                ),
            }
        out["explain"] = plans
    return out


async def bench_endpoints(uid: UUID, rounds: int = 4) -> dict:
    results = {}

    async def override_user() -> AuthUser:
        return AuthUser(id=uid, email="bench@example.com")

    app.dependency_overrides[get_current_user] = override_user
    transport = httpx.ASGITransport(app=app)
    try:
        async with httpx.AsyncClient(transport=transport, base_url="http://bench") as client:
            for path in ENDPOINTS:
                runs = []
                for i in range(rounds):
                    stats = {"db_ms": 0.0, "count": 0}
                    token = PER_REQUEST.set(stats)
                    t0 = time.perf_counter()
                    try:
                        resp = await client.get(path)
                        status, body_len = resp.status_code, len(resp.content)
                        api_header = resp.headers.get("x-process-time-ms")
                    except Exception as exc:
                        status, body_len, api_header = f"ERR {type(exc).__name__}", 0, None
                    wall_ms = (time.perf_counter() - t0) * 1000
                    PER_REQUEST.reset(token)
                    runs.append({
                        "wall_ms": round(wall_ms, 1),
                        "db_ms": round(stats["db_ms"], 1),
                        "queries": stats["count"],
                        "status": status,
                        "bytes": body_len,
                        "api_header_ms": api_header,
                        "cold": i == 0,
                    })
                results[path] = runs
    finally:
        app.dependency_overrides.pop(get_current_user, None)
        await engine.dispose()
    return results


async def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--out", default="/tmp/bench_results.json")
    parser.add_argument("--skip-endpoints", action="store_true")
    args = parser.parse_args()

    report: dict = {"phase": "diagnostic", "ts": time.strftime("%Y-%m-%dT%H:%M:%S")}

    print("== A. Connection RTT (SELECT 1 through production pool) ==")
    report["rtt"] = await rtt_probe()
    print(json.dumps(report["rtt"], indent=2))

    print("== B/C. Live index inventory + EXPLAIN ANALYZE ==")
    report["db"] = await db_inventory()
    print(json.dumps({k: v for k, v in report["db"].items() if not k.startswith("indexes:")}, indent=2))
    for table in INDEX_TABLES:
        print(f"--- {table}: {len(report['db'][f'indexes:{table}'])} indexes")

    if not args.skip_endpoints and report["db"]["bench_user_id"]:
        print("== D. Endpoint benchmarks (real ASGI app, auth overridden) ==")
        report["endpoints"] = await bench_endpoints(UUID(report["db"]["bench_user_id"]))
        for path, runs in report["endpoints"].items():
            walls = " | ".join(
                f"{r['wall_ms']}ms(db {r['db_ms']}ms/{r['queries']}q{', cold' if r['cold'] else ''})"
                for r in runs
            )
            print(f"{path}: {walls}")

    with open(args.out, "w") as fh:
        json.dump(report, fh, indent=2, default=str)
    print(f"\nSaved -> {args.out}")
    await engine.dispose()


if __name__ == "__main__":
    asyncio.run(main())
