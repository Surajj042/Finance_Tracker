"""Phase 3 (Real Postgres DB & HTTP Contracts), Phase 5 (Cross-Tenant IDOR & RLS),
and Phase 6 (Concurrency Race Conditions & N+1 Query Audits).

Safety:
- Runs ONLY when TEST_DATABASE_URL is explicitly set and points to localhost/127.0.0.1.
- Never touches production .env DATABASE_URL.
"""

from __future__ import annotations

import asyncio
import base64
import os
from collections.abc import AsyncIterator
from contextlib import asynccontextmanager
from datetime import UTC, datetime, timedelta
from unittest.mock import AsyncMock, patch
from urllib.parse import urlparse
from uuid import UUID, uuid4

import httpx
import jwt
import pytest
import pytest_asyncio
from sqlalchemy import event, func, select, text
from sqlalchemy.exc import ProgrammingError
from sqlalchemy.ext.asyncio import (
    AsyncEngine,
    AsyncSession,
    async_sessionmaker,
    create_async_engine,
)

from app.ai import client as ai_client
from app.ai import rag
from app.core import database as core_db
from app.core import security
from app.core.cache import app_cache, market_cache
from app.core.config import get_settings
from app.main import create_app
from app.models.ious import IouPayment
from app.models.ledger import Account, Preset, Transaction
from app.models.planning import SavingsGoal
from app.services import (
    budget_service,
    dashboard_service,
    plaid_service,
    report_service,
)

TEST_DB_URL = os.getenv("TEST_DATABASE_URL", "")
TEST_JWT_SECRET = "qa-local-hs256-secret-key-at-least-32-bytes"
TEST_CRON_SECRET = "qa-local-cron-secret-value"


def _is_safe_local_db(url: str) -> bool:
    if not url:
        return False
    host = (urlparse(url).hostname or "").lower()
    return host in {"127.0.0.1", "localhost"}


pytestmark = pytest.mark.skipif(
    not _is_safe_local_db(TEST_DB_URL),
    reason="Requires isolated local TEST_DATABASE_URL (127.0.0.1 / localhost)",
)


def make_jwt(user_id: UUID, email: str = "qa@example.com") -> dict[str, str]:
    token = jwt.encode(
        {
            "sub": str(user_id),
            "email": email,
            "aud": "authenticated",
            "role": "authenticated",
            "exp": int((datetime.now(UTC) + timedelta(hours=1)).timestamp()),
        },
        TEST_JWT_SECRET,
        algorithm="HS256",
    )
    return {"Authorization": f"Bearer {token}"}


@pytest_asyncio.fixture
async def pg_env(monkeypatch: pytest.MonkeyPatch) -> AsyncIterator[dict]:
    """Bind FastAPI + services strictly to the isolated Docker Postgres engine."""
    assert _is_safe_local_db(TEST_DB_URL), "Refusing to run against non-local database"

    test_engine: AsyncEngine = create_async_engine(
        TEST_DB_URL,
        pool_size=20,
        max_overflow=10,
        pool_pre_ping=True,
    )
    TestSessionLocal = async_sessionmaker(test_engine, class_=AsyncSession, expire_on_commit=False)
    TestReadonlySessionLocal = async_sessionmaker(
        test_engine.execution_options(isolation_level="AUTOCOMMIT"),
        class_=AsyncSession,
        expire_on_commit=False,
    )

    async def test_read_parallel(tasks):
        async def _run(fn):
            async with TestReadonlySessionLocal() as sess:
                return await fn(sess)

        return list(await asyncio.gather(*(_run(t) for t in tasks)))

    async def override_get_db():
        async with TestSessionLocal() as session:
            yield session

    async def override_get_read_db():
        async with TestReadonlySessionLocal() as session:
            yield session

    # Patch every DB session entry point and auth/cron settings in-process
    monkeypatch.setattr(core_db, "engine", test_engine)
    monkeypatch.setattr(core_db, "SessionLocal", TestSessionLocal)
    monkeypatch.setattr(core_db, "ReadonlySessionLocal", TestReadonlySessionLocal)
    monkeypatch.setattr(core_db, "read_parallel", test_read_parallel)
    monkeypatch.setattr(budget_service, "ReadonlySessionLocal", TestReadonlySessionLocal)
    monkeypatch.setattr(budget_service, "read_parallel", test_read_parallel)
    monkeypatch.setattr(dashboard_service, "SessionLocal", TestSessionLocal)
    monkeypatch.setattr(dashboard_service, "read_parallel", test_read_parallel)
    monkeypatch.setattr(report_service, "read_parallel", test_read_parallel)

    settings = get_settings()
    monkeypatch.setattr(settings, "supabase_jwt_secret", TEST_JWT_SECRET)
    monkeypatch.setattr(settings, "supabase_audience", "authenticated")
    monkeypatch.setattr(settings, "cron_secret", TEST_CRON_SECRET)
    monkeypatch.setattr(security, "settings", settings)
    # Deterministic tests: never fire live external LLM calls during DB integration suite.
    monkeypatch.setattr(ai_client, "ai_enabled", lambda: False)

    app_cache.invalidate_prefix("")
    market_cache.invalidate_prefix("")

    from app.deps import get_db, get_read_db

    app = create_app()
    app.dependency_overrides[get_db] = override_get_db
    app.dependency_overrides[get_read_db] = override_get_read_db

    user_a = uuid4()
    user_b = uuid4()
    email_a = f"qa-a-{user_a.hex[:8]}@example.com"
    email_b = f"qa-b-{user_b.hex[:8]}@example.com"

    # Insert test users into auth.users so Supabase triggers (0002 + 0008) fire naturally
    async with test_engine.begin() as conn:
        await conn.execute(
            text("INSERT INTO auth.users (id, email) VALUES (:id1, :e1), (:id2, :e2)"),
            {"id1": user_a, "e1": email_a, "id2": user_b, "e2": email_b},
        )

    transport = httpx.ASGITransport(app=app)
    try:
        async with httpx.AsyncClient(transport=transport, base_url="http://test") as client:
            yield {
                "client": client,
                "engine": test_engine,
                "SessionLocal": TestSessionLocal,
                "ReadonlySessionLocal": TestReadonlySessionLocal,
                "user_a": user_a,
                "user_b": user_b,
                "email_a": email_a,
                "email_b": email_b,
                "headers_a": make_jwt(user_a, email_a),
                "headers_b": make_jwt(user_b, email_b),
            }
    finally:
        app_cache.invalidate_prefix("")
        market_cache.invalidate_prefix("")
        try:
            async with test_engine.begin() as conn:
                await conn.execute(
                    text("DELETE FROM auth.users WHERE id IN (:id1, :id2)"),
                    {"id1": user_a, "e1": email_a, "id2": user_b, "e2": email_b},
                )
        finally:
            await test_engine.dispose()


@asynccontextmanager
async def count_sql_queries(engine: AsyncEngine):
    """Count executed SQL statements on the async engine for N+1 detection."""
    queries: list[str] = []

    def _listener(_conn, _cursor, statement, _parameters, _context, _executemany):
        queries.append(statement)

    event.listen(engine.sync_engine, "before_cursor_execute", _listener)
    try:
        yield queries
    finally:
        event.remove(engine.sync_engine, "before_cursor_execute", _listener)


# ============================================================================
# PHASE 3: REAL POSTGRES TRIGGERS, CRUD, TRANSACTIONS, ROLLBACKS & DOMAINS
# ============================================================================


@pytest.mark.asyncio
async def test_auth_trigger_profile_and_category_guards(pg_env):
    client: httpx.AsyncClient = pg_env["client"]
    h_a = pg_env["headers_a"]

    prof_res = await client.get("/api/v1/profile", headers=h_a)
    assert prof_res.status_code == 200
    assert prof_res.json()["email"] == pg_env["email_a"]

    cats_res = await client.get("/api/v1/categories", headers=h_a)
    assert cats_res.status_code == 200
    cats = cats_res.json()
    assert len(cats) == 12  # Seeded by migration 0008 handle_new_user()

    # Delete all expense categories except 1 -> last category of a type must be blocked
    exp_cats = [c for c in cats if c["type"] == "expense"]
    for cat in exp_cats[:-1]:
        r = await client.delete(f"/api/v1/categories/{cat['id']}", headers=h_a)
        assert r.status_code == 200

    last_del = await client.delete(f"/api/v1/categories/{exp_cats[-1]['id']}", headers=h_a)
    assert last_del.status_code in (400, 409, 422)


@pytest.mark.asyncio
async def test_accounts_transactions_transfers_and_rollback(pg_env):
    client: httpx.AsyncClient = pg_env["client"]
    h_a = pg_env["headers_a"]

    acc1 = (
        await client.post(
            "/api/v1/accounts",
            headers=h_a,
            json={"name": "Checking", "type": "bank", "balance": 100_000, "institution": "TestBank"},
        )
    )
    assert acc1.status_code in (200, 201), acc1.text
    acc1_id = acc1.json()["id"]

    acc2 = (
        await client.post(
            "/api/v1/accounts",
            headers=h_a,
            json={"name": "Visa Card", "type": "credit", "balance": 0, "creditLimit": 50_000},
        )
    )
    assert acc2.status_code in (200, 201), acc2.text
    acc2_id = acc2.json()["id"]

    # Verify creditLimit persisted
    all_accs = {a["id"]: a for a in (await client.get("/api/v1/accounts", headers=h_a)).json()}
    assert all_accs[acc2_id]["creditLimit"] == 50_000

    cats = (await client.get("/api/v1/categories", headers=h_a)).json()
    exp_cat_id = next(c["id"] for c in cats if c["type"] == "expense")
    inc_cat_id = next(c["id"] for c in cats if c["type"] == "income")

    today = datetime.now(UTC).strftime("%Y-%m-%d")
    tx1 = await client.post(
        "/api/v1/transactions",
        headers=h_a,
        json={
            "amount": 2500,
            "type": "expense",
            "accountId": acc1_id,
            "categoryId": exp_cat_id,
            "merchant": "Coffee Shop",
            "date": today,
            "notes": "Morning brew",
        },
    )
    assert tx1.status_code in (200, 201), tx1.text
    tx1_id = tx1.json()["id"]

    tx2 = await client.post(
        "/api/v1/transactions",
        headers=h_a,
        json={
            "amount": 10_000,
            "type": "income",
            "accountId": acc1_id,
            "categoryId": inc_cat_id,
            "merchant": "Bonus",
            "date": today,
        },
    )
    assert tx2.status_code in (200, 201), tx2.text

    # Edit tx1 amount & move from acc1 to acc2
    tx1_edit = await client.post(
        "/api/v1/transactions",
        headers=h_a,
        json={
            "id": tx1_id,
            "amount": 4000,
            "type": "expense",
            "accountId": acc2_id,
            "categoryId": exp_cat_id,
            "merchant": "Coffee Roasters",
            "date": today,
        },
    )
    assert tx1_edit.status_code in (200, 201), tx1_edit.text

    # Expected balances: acc1 = 100_000 + 10_000 = 110_000; acc2 = -4_000
    all_accs = {a["id"]: a for a in (await client.get("/api/v1/accounts", headers=h_a)).json()}
    assert all_accs[acc1_id]["balance"] == 110_000
    assert all_accs[acc2_id]["balance"] == -4_000

    # Valid transfer of 5_000 from acc1 -> acc2
    tr = await client.post(
        "/api/v1/transactions/transfer",
        headers=h_a,
        json={
            "amount": 5000,
            "sourceAccountId": acc1_id,
            "destinationAccountId": acc2_id,
            "date": today,
            "notes": "Pay card",
        },
    )
    assert tr.status_code in (200, 201), tr.text

    all_accs = {a["id"]: a for a in (await client.get("/api/v1/accounts", headers=h_a)).json()}
    assert all_accs[acc1_id]["balance"] == 105_000
    assert all_accs[acc2_id]["balance"] == 1_000

    # Invalid transfer to non-existent destination must fail WITHOUT touching acc1 balance
    bad_tr = await client.post(
        "/api/v1/transactions/transfer",
        headers=h_a,
        json={
            "amount": 5000,
            "sourceAccountId": acc1_id,
            "destinationAccountId": str(uuid4()),
            "date": today,
        },
    )
    assert bad_tr.status_code in (400, 404, 422)
    all_accs = {a["id"]: a for a in (await client.get("/api/v1/accounts", headers=h_a)).json()}
    assert all_accs[acc1_id]["balance"] == 105_000

    # Filtering, pagination limit, and SQLi query string safety
    sqli = await client.get(
        "/api/v1/transactions",
        headers=h_a,
        params={"q": "' OR 1=1 --", "limit": 2},
    )
    assert sqli.status_code == 200
    assert sqli.json() == []

    limited = await client.get("/api/v1/transactions", headers=h_a, params={"limit": 2})
    assert limited.status_code == 200
    assert len(limited.json()) == 2


@pytest.mark.asyncio
async def test_recurring_cron_idempotency_and_budgets_goals_presets(pg_env):
    client: httpx.AsyncClient = pg_env["client"]
    h_a = pg_env["headers_a"]
    acc_id = (
        await client.post(
            "/api/v1/accounts",
            headers=h_a,
            json={"name": "Primary", "type": "bank", "balance": 50_000},
        )
    ).json()["id"]
    cats = (await client.get("/api/v1/categories", headers=h_a)).json()
    exp_cat = next(c["id"] for c in cats if c["type"] == "expense")
    # Yesterday avoids UTC noon anchor skipping early-morning UTC runs
    due_yesterday = (datetime.now(UTC) - timedelta(days=1)).strftime("%Y-%m-%d")

    # Recurring + Cron idempotency
    rec = await client.post(
        "/api/v1/recurring",
        headers=h_a,
        json={
            "accountId": acc_id,
            "categoryId": exp_cat,
            "amount": 1500,
            "type": "expense",
            "merchant": "Streaming",
            "frequency": "monthly",
            "startDate": due_yesterday,
            "nextDate": due_yesterday,
            "status": "active",
        },
    )
    assert rec.status_code in (200, 201), rec.text

    unauth_cron = await client.post(
        "/api/v1/cron/process-recurring",
        headers={"Authorization": "Bearer wrong-secret"},
    )
    assert unauth_cron.status_code == 401

    c1 = await client.post(
        "/api/v1/cron/process-recurring",
        headers={"Authorization": f"Bearer {TEST_CRON_SECRET}"},
    )
    assert c1.status_code == 200, c1.text
    c2 = await client.post(
        "/api/v1/cron/process-recurring",
        headers={"Authorization": f"Bearer {TEST_CRON_SECRET}"},
    )
    assert c2.status_code == 200, c2.text

    txns = (await client.get("/api/v1/transactions", headers=h_a)).json()
    assert sum(1 for t in txns if t.get("merchant") == "Streaming") == 1

    # Budgets + spent accuracy
    b = await client.post(
        "/api/v1/budgets",
        headers=h_a,
        json={"categoryId": exp_cat, "amount": 20_000, "period": "monthly"},
    )
    assert b.status_code in (200, 201), b.text
    budgets = (await client.get("/api/v1/budgets", headers=h_a)).json()
    matched = next(x for x in budgets if x["categoryId"] == exp_cat)
    assert matched["spent"] == 1500

    # Goals save & contribute auto-complete
    g = await client.post(
        "/api/v1/goals",
        headers=h_a,
        json={"name": "Emergency", "targetAmount": 10_000, "currentAmount": 2_000},
    )
    assert g.status_code in (200, 201), g.text
    goals_list = (await client.get("/api/v1/goals", headers=h_a)).json()
    goal_id = next(x["id"] for x in goals_list if x["name"] == "Emergency")
    c_goal = await client.post(
        f"/api/v1/goals/{goal_id}/contribute",
        headers=h_a,
        json={"addAmount": 8_000},
    )
    assert c_goal.status_code == 200
    updated_goal = next(
        x for x in (await client.get("/api/v1/goals", headers=h_a)).json() if x["id"] == goal_id
    )
    assert updated_goal["currentAmount"] == 10_000
    assert updated_goal["status"] == "completed"

    # Presets: max-5 pinned limit, reorder, log, undo
    preset_ids = []
    for idx in range(5):
        pr = await client.post(
            "/api/v1/presets",
            headers=h_a,
            json={
                "label": f"Coffee {idx}",
                "amountMinor": 500,
                "type": "expense",
                "accountId": acc_id,
                "categoryId": exp_cat,
                "pinned": True,
            },
        )
        assert pr.status_code in (200, 201), pr.text
        preset_ids.append(pr.json()["id"])

    sixth = await client.post(
        "/api/v1/presets",
        headers=h_a,
        json={
            "label": "Extra 6th",
            "amountMinor": 500,
            "type": "expense",
            "accountId": acc_id,
            "pinned": True,
        },
    )
    assert sixth.status_code in (400, 422)

    reord = await client.patch(
        "/api/v1/presets/reorder",
        headers=h_a,
        json={"orderedIds": list(reversed(preset_ids))},
    )
    assert reord.status_code == 200

    logged = await client.post(f"/api/v1/presets/{preset_ids[0]}/log", headers=h_a, json={})
    assert logged.status_code in (200, 201), logged.text
    log_payload = logged.json()
    undone = await client.post(
        f"/api/v1/presets/{preset_ids[0]}/undo",
        headers=h_a,
        json={
            "transactionId": log_payload["transaction"]["id"],
            "previousUseCount": log_payload["previousUseCount"],
            "previousLastUsedAt": log_payload["previousLastUsedAt"],
        },
    )
    assert undone.status_code == 200, undone.text
    assert undone.json()["useCount"] == 0


@pytest.mark.asyncio
async def test_ious_investments_dashboard_export_and_delete_all(pg_env):
    client: httpx.AsyncClient = pg_env["client"]
    h_a = pg_env["headers_a"]
    h_b = pg_env["headers_b"]

    acc_a = (
        await client.post(
            "/api/v1/accounts",
            headers=h_a,
            json={"name": "Cash", "type": "cash", "balance": 100_000},
        )
    ).json()["id"]
    # Also create an account for User B to ensure delete_all never touches User B
    acc_b = (
        await client.post(
            "/api/v1/accounts",
            headers=h_b,
            json={"name": "UserB Cash", "type": "cash", "balance": 20_000},
        )
    ).json()["id"]

    # IOUs: create + repay partial + block overpayment + split convert + forgive
    iou_r = await client.post(
        "/api/v1/ious",
        headers=h_a,
        json={
            "personName": "Alice",
            "direction": "lent",
            "principalMinor": 10_000,
            "linkedAccountId": acc_a,
            "recordCashMovement": True,
        },
    )
    assert iou_r.status_code in (200, 201), iou_r.text
    iou_id = iou_r.json()["id"]

    pay1 = await client.post(
        f"/api/v1/ious/{iou_id}/payments",
        headers=h_a,
        json={"amountMinor": 4000, "accountId": acc_a},
    )
    assert pay1.status_code in (200, 201), pay1.text
    assert pay1.json()["status"] == "partial"

    overpay = await client.post(
        f"/api/v1/ious/{iou_id}/payments",
        headers=h_a,
        json={"amountMinor": 7000},
    )
    assert overpay.status_code in (400, 422)

    forgive = await client.post(
        f"/api/v1/ious/{iou_id}/forgive",
        headers=h_a,
        json={"convertToExpense": True, "accountId": acc_a},
    )
    assert forgive.status_code == 200, forgive.text
    assert forgive.json()["status"] == "forgiven"

    split_r = await client.post(
        "/api/v1/ious/from-split",
        headers=h_a,
        json={
            "shares": [
                {"personName": "Bob", "amountMinor": 2500},
                {"personName": "Carol", "amountMinor": 2500},
            ]
        },
    )
    assert split_r.status_code in (200, 201), split_r.text
    assert len(split_r.json()) == 2

    # Investments: portfolio, NEPSE WAC buy/buy/sell, oversell guard, watchlist
    port = await client.post(
        "/api/v1/investments/portfolios",
        headers=h_a,
        json={"name": "NEPSE Main", "isDefault": True},
    )
    assert port.status_code in (200, 201), port.text
    port_id = port.json()["portfolio"]["id"]

    b1 = await client.post(
        "/api/v1/investments/transactions",
        headers=h_a,
        json={
            "portfolioId": port_id,
            "symbol": "NABIL",
            "type": "buy",
            "quantity": 100,
            "price": 50_000,
            "fees": 200,
        },
    )
    assert b1.status_code in (200, 201), b1.text
    b2 = await client.post(
        "/api/v1/investments/transactions",
        headers=h_a,
        json={
            "portfolioId": port_id,
            "symbol": "NABIL",
            "type": "buy",
            "quantity": 100,
            "price": 60_000,
            "fees": 200,
        },
    )
    assert b2.status_code in (200, 201), b2.text
    s1 = await client.post(
        "/api/v1/investments/transactions",
        headers=h_a,
        json={
            "portfolioId": port_id,
            "symbol": "NABIL",
            "type": "sell",
            "quantity": 50,
            "price": 70_000,
            "fees": 100,
        },
    )
    assert s1.status_code in (200, 201), s1.text
    oversell = await client.post(
        "/api/v1/investments/transactions",
        headers=h_a,
        json={
            "portfolioId": port_id,
            "symbol": "NABIL",
            "type": "sell",
            "quantity": 500,
            "price": 70_000,
        },
    )
    assert oversell.status_code in (400, 422)

    holdings = (await client.get("/api/v1/investments/holdings", headers=h_a)).json()
    nabil = next(h for h in holdings if h["symbol"] == "NABIL")
    assert nabil["quantity"] == 150

    wl = await client.post(
        "/api/v1/investments/watchlists",
        headers=h_a,
        json={"name": "Banks"},
    )
    assert wl.status_code in (200, 201), wl.text
    wl_id = wl.json()["watchlist"]["id"]
    w_item = await client.post(
        f"/api/v1/investments/watchlists/{wl_id}/items",
        headers=h_a,
        json={"symbol": "NTC"},
    )
    assert w_item.status_code in (200, 201), w_item.text

    # Dashboard data + CSV/JSON export + CSV DDE neutralization
    await client.post(
        "/api/v1/transactions",
        headers=h_a,
        json={
            "amount": 100,
            "type": "expense",
            "accountId": acc_a,
            "merchant": "=cmd|' /C calc'!A0",
            "notes": '<img src=x onerror=alert(1)>',
            "date": datetime.now(UTC).strftime("%Y-%m-%d"),
        },
    )
    dash = await client.get("/api/v1/dashboard/data", headers=h_a)
    assert dash.status_code == 200, dash.text
    csv_res = await client.get("/api/v1/export/transactions", headers=h_a)
    assert csv_res.status_code == 200
    assert "'=cmd" in csv_res.text or '"\'=cmd' in csv_res.text
    assert await client.get("/api/v1/export/archive", headers=h_a) is not None

    # Delete all User A data -> User B's account must remain intact
    wipe = await client.delete("/api/v1/profile/data", headers=h_a)
    assert wipe.status_code == 200
    assert (await client.get("/api/v1/accounts", headers=h_a)).json() == []
    b_accs = (await client.get("/api/v1/accounts", headers=h_b)).json()
    assert [a["id"] for a in b_accs] == [acc_b]


# ============================================================================
# PHASE 5: CROSS-TENANT IDOR (HTTP) & REAL POSTGRES RLS ENFORCEMENT
# ============================================================================


@pytest.mark.asyncio
async def test_idor_cross_tenant_isolation_over_http(pg_env):
    client: httpx.AsyncClient = pg_env["client"]
    h_a, h_b = pg_env["headers_a"], pg_env["headers_b"]

    # Seed User A resources
    acc_a = (
        await client.post(
            "/api/v1/accounts",
            headers=h_a,
            json={"name": "A Vault", "type": "bank", "balance": 99_999},
        )
    ).json()["id"]
    cat_a = (await client.get("/api/v1/categories", headers=h_a)).json()[0]["id"]
    tx_a = (
        await client.post(
            "/api/v1/transactions",
            headers=h_a,
            json={
                "amount": 1200,
                "type": "expense",
                "accountId": acc_a,
                "categoryId": cat_a,
                "merchant": "Secret",
                "date": "2026-11-28",
            },
        )
    ).json()["id"]
    await client.post(
        "/api/v1/goals",
        headers=h_a,
        json={"name": "A Goal", "targetAmount": 10_000},
    )
    goal_a = next(
        x["id"] for x in (await client.get("/api/v1/goals", headers=h_a)).json() if x["name"] == "A Goal"
    )
    preset_a = (
        await client.post(
            "/api/v1/presets",
            headers=h_a,
            json={"label": "A Preset", "amountMinor": 500, "accountId": acc_a},
        )
    ).json()["id"]
    iou_a = (
        await client.post(
            "/api/v1/ious",
            headers=h_a,
            json={"personName": "Secret Friend", "direction": "lent", "principalMinor": 5000},
        )
    ).json()["id"]
    port_a = (
        await client.post(
            "/api/v1/investments/portfolios",
            headers=h_a,
            json={"name": "A Portfolio"},
        )
    ).json()["portfolio"]["id"]

    # User B probes every User A resource -> all must deny cleanly
    probes = [
        client.delete(f"/api/v1/accounts/{acc_a}", headers=h_b),
        client.patch(f"/api/v1/accounts/{acc_a}/archive", headers=h_b),
        client.delete(f"/api/v1/categories/{cat_a}", headers=h_b),
        client.delete(f"/api/v1/transactions/{tx_a}", headers=h_b),
        client.post(f"/api/v1/goals/{goal_a}/contribute", headers=h_b, json={"addAmount": 100}),
        client.delete(f"/api/v1/goals/{goal_a}", headers=h_b),
        client.post(f"/api/v1/presets/{preset_a}/log", headers=h_b, json={}),
        client.delete(f"/api/v1/presets/{preset_a}", headers=h_b),
        client.post(f"/api/v1/ious/{iou_a}/payments", headers=h_b, json={"amountMinor": 100}),
        client.post(f"/api/v1/ious/{iou_a}/forgive", headers=h_b, json={}),
        client.delete(f"/api/v1/ious/{iou_a}", headers=h_b),
        client.delete(f"/api/v1/investments/portfolios/{port_a}", headers=h_b),
        client.post(
            "/api/v1/investments/transactions",
            headers=h_b,
            json={"portfolioId": port_a, "symbol": "NABIL", "type": "buy", "quantity": 1, "price": 100},
        ),
    ]
    responses = await asyncio.gather(*probes)
    for res in responses:
        assert res.status_code in (400, 403, 404), f"Unexpected status {res.status_code}: {res.text}"


@pytest.mark.asyncio
async def test_postgres_rls_enforces_user_isolation(pg_env):
    engine: AsyncEngine = pg_env["engine"]
    client: httpx.AsyncClient = pg_env["client"]
    h_a = pg_env["headers_a"]
    user_a = pg_env["user_a"]
    user_b = pg_env["user_b"]

    acc_a = (
        await client.post(
            "/api/v1/accounts",
            headers=h_a,
            json={"name": "RLS Bank", "type": "bank", "balance": 5000},
        )
    ).json()["id"]
    await client.post(
        "/api/v1/ious",
        headers=h_a,
        json={"personName": "RLS Person", "direction": "lent", "principalMinor": 2000},
    )

    async with engine.begin() as conn:
        await conn.execute(text("SET LOCAL ROLE authenticated"))
        await conn.execute(
            text("SELECT set_config('request.jwt.claim.sub', :uid, true)"),
            {"uid": str(user_b)},
        )

        # User B sees 0 of User A's rows across RLS-protected tables
        for tbl in ("accounts", "people", "ious", "profiles"):
            cnt = (
                await conn.execute(
                    text(f"SELECT count(*) FROM public.{tbl} WHERE id = :id OR user_id = :ua")
                    if tbl not in ("profiles",)
                    else text("SELECT count(*) FROM public.profiles WHERE id = :ua"),
                    {"id": UUID(acc_a), "ua": user_a},
                )
            ).scalar_one()
            assert cnt == 0, f"RLS leaked rows from {tbl}!"

        # Direct INSERT forging User A's user_id must be blocked by RLS WITH CHECK
        with pytest.raises(ProgrammingError):
            await conn.execute(
                text(
                    "INSERT INTO public.accounts (user_id, name, type, balance) "
                    "VALUES (:ua, 'Forged', 'cash', 100)"
                ),
                {"ua": user_a},
            )


@pytest.mark.asyncio
async def test_postgres_rls_blocks_plaid_writes_by_authenticated_role(pg_env):
    engine: AsyncEngine = pg_env["engine"]
    user_a = pg_env["user_a"]
    async with engine.begin() as conn:
        await conn.execute(text("SET LOCAL ROLE authenticated"))
        await conn.execute(
            text("SELECT set_config('request.jwt.claim.sub', :uid, true)"),
            {"uid": str(user_a)},
        )
        with pytest.raises(ProgrammingError):
            await conn.execute(
                text(
                    "INSERT INTO public.plaid_items (user_id, item_id, access_token_encrypted) "
                    "VALUES (:ua, 'item-x', 'cipher')"
                ),
                {"ua": user_a},
            )


# ============================================================================
# PHASE 6: CONCURRENCY RACE CONDITIONS & N+1 QUERY AUDIT
# ============================================================================


@pytest.mark.asyncio
async def test_concurrent_goal_contributions_no_lost_updates(pg_env):
    client: httpx.AsyncClient = pg_env["client"]
    h_a = pg_env["headers_a"]
    await client.post(
        "/api/v1/goals",
        headers=h_a,
        json={"name": "Race Goal", "targetAmount": 100_000},
    )
    goal_id = next(
        x["id"] for x in (await client.get("/api/v1/goals", headers=h_a)).json() if x["name"] == "Race Goal"
    )

    results = await asyncio.gather(
        *[
            client.post(f"/api/v1/goals/{goal_id}/contribute", headers=h_a, json={"addAmount": 1000})
            for _ in range(10)
        ]
    )
    assert all(r.status_code == 200 for r in results)

    async with pg_env["SessionLocal"]() as s:
        val = await s.scalar(select(SavingsGoal.current_amount).where(SavingsGoal.id == UUID(goal_id)))
        assert val == 10_000


@pytest.mark.asyncio
async def test_concurrent_account_expenses_no_lost_balance(pg_env):
    client: httpx.AsyncClient = pg_env["client"]
    h_a = pg_env["headers_a"]
    acc_id = (
        await client.post(
            "/api/v1/accounts",
            headers=h_a,
            json={"name": "Concurrent Acc", "type": "bank", "balance": 100_000},
        )
    ).json()["id"]

    results = await asyncio.gather(
        *[
            client.post(
                "/api/v1/transactions",
                headers=h_a,
                json={
                    "amount": 500,
                    "type": "expense",
                    "accountId": acc_id,
                    "merchant": f"Shop {i}",
                    "date": "2026-11-28",
                },
            )
            for i in range(10)
        ]
    )
    assert all(r.status_code in (200, 201) for r in results)

    async with pg_env["SessionLocal"]() as s:
        bal = await s.scalar(select(Account.balance).where(Account.id == UUID(acc_id)))
        assert bal == 95_000


@pytest.mark.asyncio
async def test_concurrent_stock_buys_and_oversell_race(pg_env):
    client: httpx.AsyncClient = pg_env["client"]
    h_a = pg_env["headers_a"]
    port_id = (
        await client.post(
            "/api/v1/investments/portfolios",
            headers=h_a,
            json={"name": "Race Port"},
        )
    ).json()["portfolio"]["id"]

    # Seed holding first with 10 shares, then 9 concurrent buys of 10 shares each
    await client.post(
        "/api/v1/investments/transactions",
        headers=h_a,
        json={"portfolioId": port_id, "symbol": "NLIC", "type": "buy", "quantity": 10, "price": 1000},
    )
    buys = await asyncio.gather(
        *[
            client.post(
                "/api/v1/investments/transactions",
                headers=h_a,
                json={"portfolioId": port_id, "symbol": "NLIC", "type": "buy", "quantity": 10, "price": 1000},
            )
            for _ in range(9)
        ]
    )
    assert all(r.status_code in (200, 201) for r in buys)

    # Now holding has 100 shares -> 5 concurrent sells of 60 shares MUST let only 1 succeed!
    sells = await asyncio.gather(
        *[
            client.post(
                "/api/v1/investments/transactions",
                headers=h_a,
                json={"portfolioId": port_id, "symbol": "NLIC", "type": "sell", "quantity": 60, "price": 1200},
            )
            for _ in range(5)
        ]
    )
    ok_count = sum(1 for r in sells if r.status_code in (200, 201))
    assert ok_count == 1, f"Expected exactly 1 sell to succeed, got {ok_count}"


@pytest.mark.asyncio
async def test_concurrent_iou_overpayment_race(pg_env):
    """Fails before QA fix: record_payment lacks row lock (FOR UPDATE of=Iou)."""
    client: httpx.AsyncClient = pg_env["client"]
    h_a = pg_env["headers_a"]
    iou_id = (
        await client.post(
            "/api/v1/ious",
            headers=h_a,
            json={"personName": "Race Friend", "direction": "lent", "principalMinor": 10_000},
        )
    ).json()["id"]

    # 5 concurrent repayments of 6_000 each against 10_000 principal: ONLY 1 should succeed!
    pays = await asyncio.gather(
        *[
            client.post(f"/api/v1/ious/{iou_id}/payments", headers=h_a, json={"amountMinor": 6000})
            for _ in range(5)
        ]
    )
    ok_count = sum(1 for r in pays if r.status_code in (200, 201))
    async with pg_env["SessionLocal"]() as s:
        total_paid = await s.scalar(
            select(func.coalesce(func.sum(IouPayment.amount_minor), 0)).where(IouPayment.iou_id == UUID(iou_id))
        )
    assert ok_count == 1 and total_paid == 6000, f"Overpayment race: ok={ok_count}, total_paid={total_paid}"


@pytest.mark.asyncio
async def test_concurrent_preset_log_race(pg_env):
    """Fails before QA fix: log_preset increments use_count without FOR UPDATE of=Preset."""
    client: httpx.AsyncClient = pg_env["client"]
    h_a = pg_env["headers_a"]
    acc_id = (
        await client.post(
            "/api/v1/accounts",
            headers=h_a,
            json={"name": "Preset Cash", "type": "cash", "balance": 50_000},
        )
    ).json()["id"]
    preset_id = (
        await client.post(
            "/api/v1/presets",
            headers=h_a,
            json={"label": "Race Tea", "amountMinor": 200, "accountId": acc_id},
        )
    ).json()["id"]

    logs = await asyncio.gather(
        *[client.post(f"/api/v1/presets/{preset_id}/log", headers=h_a, json={}) for _ in range(10)]
    )
    assert all(r.status_code in (200, 201) for r in logs)

    async with pg_env["SessionLocal"]() as s:
        use_count = await s.scalar(select(Preset.use_count).where(Preset.id == UUID(preset_id)))
        bal = await s.scalar(select(Account.balance).where(Account.id == UUID(acc_id)))
        tx_count = await s.scalar(
            select(func.count()).select_from(Transaction).where(Transaction.user_id == pg_env["user_a"])
        )
    assert tx_count == 10
    assert bal == 48_000
    assert use_count == 10, f"Lost update on preset use_count: expected 10, got {use_count}"


@pytest.mark.asyncio
async def test_n_plus_one_query_count_audit(pg_env):
    client: httpx.AsyncClient = pg_env["client"]
    h_a = pg_env["headers_a"]
    engine: AsyncEngine = pg_env["engine"]

    acc_id = (
        await client.post(
            "/api/v1/accounts",
            headers=h_a,
            json={"name": "Perf Bank", "type": "bank", "balance": 1_000_000},
        )
    ).json()["id"]
    cats = (await client.get("/api/v1/categories", headers=h_a)).json()
    cat_ids = [c["id"] for c in cats if c["type"] == "expense"]

    # Seed 25 transactions, 8 budgets, 10 presets, 10 IOUs
    await asyncio.gather(
        *[
            client.post(
                "/api/v1/transactions",
                headers=h_a,
                json={
                    "amount": 100 + i,
                    "type": "expense",
                    "accountId": acc_id,
                    "categoryId": cat_ids[i % len(cat_ids)],
                    "merchant": f"Vendor {i}",
                    "date": "2026-11-28",
                },
            )
            for i in range(25)
        ]
    )
    await asyncio.gather(
        *[
            client.post("/api/v1/budgets", headers=h_a, json={"categoryId": cid, "amount": 50_000})
            for cid in cat_ids[:8]
        ]
    )
    await asyncio.gather(
        *[
            client.post(
                "/api/v1/presets",
                headers=h_a,
                json={"label": f"P{i}", "amountMinor": 300, "accountId": acc_id, "pinned": i < 5},
            )
            for i in range(10)
        ]
    )
    await asyncio.gather(
        *[
            client.post(
                "/api/v1/ious",
                headers=h_a,
                json={"personName": f"Friend {i}", "direction": "lent", "principalMinor": 1000},
            )
            for i in range(10)
        ]
    )

    app_cache.invalidate_prefix("")
    async with count_sql_queries(engine) as dash_q:
        assert (await client.get("/api/v1/dashboard/data", headers=h_a)).status_code == 200
    async with count_sql_queries(engine) as tx_q:
        assert (await client.get("/api/v1/transactions", headers=h_a)).status_code == 200
    async with count_sql_queries(engine) as b_q:
        assert (await client.get("/api/v1/budgets", headers=h_a)).status_code == 200
    async with count_sql_queries(engine) as iou_q:
        assert (await client.get("/api/v1/ious", headers=h_a)).status_code == 200
    async with count_sql_queries(engine) as pr_q:
        assert (await client.get("/api/v1/presets", headers=h_a)).status_code == 200

    assert len(dash_q) <= 20, f"Dashboard SQL count too high: {len(dash_q)}"
    assert len(tx_q) <= 5, f"Transactions SQL count too high (N+1?): {len(tx_q)}"
    assert len(b_q) <= 6, f"Budgets SQL count too high (N+1?): {len(b_q)}"
    assert len(iou_q) <= 6, f"IOUs SQL count too high (N+1?): {len(iou_q)}"
    assert len(pr_q) <= 6, f"Presets SQL count too high (N+1?): {len(pr_q)}"


@pytest.mark.asyncio
async def test_ai_categorize_correction_idor_bulk_and_ai_routes(pg_env):
    client: httpx.AsyncClient = pg_env["client"]
    h_a, h_b = pg_env["headers_a"], pg_env["headers_b"]

    cats_a = (await client.get("/api/v1/categories", headers=h_a)).json()
    cats_b = (await client.get("/api/v1/categories", headers=h_b)).json()
    exp_cat_a = next(c["id"] for c in cats_a if c["type"] == "expense")
    exp_cat_b = next(c["id"] for c in cats_b if c["type"] == "expense")

    # QA-19: Cross-tenant categoryId IDOR & nonexistent categoryId & blank merchant guards
    r_idor = await client.post(
        "/api/v1/ai/categorize/correction",
        headers=h_a,
        json={"merchant": "Corner Mart", "categoryId": exp_cat_b},
    )
    assert r_idor.status_code == 404

    r_missing = await client.post(
        "/api/v1/ai/categorize/correction",
        headers=h_a,
        json={"merchant": "Corner Mart", "categoryId": str(uuid4())},
    )
    assert r_missing.status_code == 404

    r_blank = await client.post(
        "/api/v1/ai/categorize/correction",
        headers=h_a,
        json={"merchant": "   ", "categoryId": exp_cat_a},
    )
    assert r_blank.status_code == 422

    # Valid correction -> subsequent categorize uses cache & bulk categorizes uncategorized txns
    r_corr = await client.post(
        "/api/v1/ai/categorize/correction",
        headers=h_a,
        json={"merchant": "Corner Mart", "categoryId": exp_cat_a},
    )
    assert r_corr.status_code == 200

    r_cat = await client.post(
        "/api/v1/ai/categorize",
        headers=h_a,
        json={"merchant": "Corner Mart", "amount": 500, "type": "expense"},
    )
    assert r_cat.status_code == 200
    assert r_cat.json()["source"] == "cache"
    assert r_cat.json()["categoryId"] == exp_cat_a

    acc_a = (
        await client.post(
            "/api/v1/accounts",
            headers=h_a,
            json={"name": "AI Bank", "type": "bank", "balance": 100_000},
        )
    ).json()["id"]
    await client.post(
        "/api/v1/transactions/import",
        headers=h_a,
        json={
            "records": [
                {
                    "accountId": acc_a,
                    "amount": 1200,
                    "type": "expense",
                    "merchant": "Corner Mart",
                    "date": "2026-11-28",
                },
                {
                    "accountId": acc_a,
                    "amount": 2500,
                    "type": "expense",
                    "merchant": "Starbucks",
                    "date": "2026-11-28",
                },
            ]
        },
    )
    # Populate dashboard cache before bulk categorization -> bulk must invalidate it
    await client.get("/api/v1/dashboard/data", headers=h_a)
    r_bulk = await client.post("/api/v1/ai/categorize/bulk", headers=h_a)
    assert r_bulk.status_code == 200
    assert r_bulk.json()["updated"] >= 1
    assert app_cache.get(f"dashboard:{pg_env['user_a']}") is None

    # AI Anomalies scan/list/dismiss/delete, Forecast, and Report generate/export
    assert (await client.post("/api/v1/ai/anomalies/scan", headers=h_a)).status_code == 200
    assert (await client.get("/api/v1/ai/anomalies", headers=h_a)).status_code == 200
    assert (await client.patch("/api/v1/ai/anomalies/dismiss-all", headers=h_a)).status_code == 200
    assert (await client.delete("/api/v1/ai/anomalies/delete-all", headers=h_a)).status_code == 200
    assert (await client.get("/api/v1/ai/forecast", headers=h_a)).status_code == 200

    rep = await client.post(
        "/api/v1/ai/reports/generate",
        headers=h_a,
        json={"periodType": "monthly"},
    )
    assert rep.status_code == 200, rep.text
    rep_id = rep.json()["id"]
    assert (await client.get("/api/v1/ai/reports", headers=h_a)).status_code == 200
    assert (await client.get(f"/api/v1/ai/reports/{rep_id}", headers=h_a)).status_code == 200
    exp_pdf = await client.get(
        f"/api/v1/ai/reports/{rep_id}/export",
        headers=h_a,
        params={"format": "pdf"},
    )
    assert exp_pdf.status_code == 200
    assert exp_pdf.content.startswith(b"%PDF")


@pytest.mark.asyncio
async def test_extended_mutations_import_updates_layouts_and_profile(pg_env):
    client: httpx.AsyncClient = pg_env["client"]
    h_a = pg_env["headers_a"]

    # Account update, archive/unarchive, delete
    acc1 = (
        await client.post(
            "/api/v1/accounts",
            headers=h_a,
            json={"name": "Main", "type": "bank", "balance": 50_000},
        )
    ).json()["id"]
    acc2 = (
        await client.post(
            "/api/v1/accounts",
            headers=h_a,
            json={"name": "Reserve", "type": "bank", "balance": 10_000},
        )
    ).json()["id"]
    assert (
        await client.post(
            "/api/v1/accounts",
            headers=h_a,
            json={"id": acc2, "name": "Reserve Updated", "type": "bank", "balance": 12_000},
        )
    ).status_code == 200
    assert (await client.patch(f"/api/v1/accounts/{acc2}/archive", headers=h_a)).status_code == 200
    assert (await client.patch(f"/api/v1/accounts/{acc2}/unarchive", headers=h_a)).status_code == 200

    # Categories update & ensure-defaults
    cats = (await client.get("/api/v1/categories", headers=h_a)).json()
    exp_cat = next(c for c in cats if c["type"] == "expense")
    assert (
        await client.post(
            "/api/v1/categories",
            headers=h_a,
            json={"id": exp_cat["id"], "name": "Daily Food", "type": "expense", "color": "#112233"},
        )
    ).status_code == 200
    assert (await client.post("/api/v1/categories/ensure-defaults", headers=h_a)).status_code == 200

    # Transfer + delete transaction reversal + delete account
    tr = await client.post(
        "/api/v1/transactions/transfer",
        headers=h_a,
        json={
            "amount": 2000,
            "sourceAccountId": acc1,
            "destinationAccountId": acc2,
            "date": "2026-11-28",
        },
    )
    assert tr.status_code in (200, 201), tr.text
    txs = (await client.get("/api/v1/transactions", headers=h_a)).json()
    assert len(txs) == 2
    assert (await client.delete(f"/api/v1/transactions/{txs[0]['id']}", headers=h_a)).status_code == 200

    # Single txn create -> delete reverses balance cleanly
    single = await client.post(
        "/api/v1/transactions",
        headers=h_a,
        json={"amount": 1500, "type": "expense", "accountId": acc1, "merchant": "Book", "date": "2026-11-28"},
    )
    assert single.status_code in (200, 201)
    assert (
        await client.delete(f"/api/v1/transactions/{single.json()['id']}", headers=h_a)
    ).status_code == 200
    assert (await client.delete(f"/api/v1/accounts/{acc2}", headers=h_a)).status_code == 200

    # Budget update + offset/custom range + delete
    await client.post(
        "/api/v1/budgets",
        headers=h_a,
        json={"categoryId": exp_cat["id"], "amount": 15_000, "period": "monthly"},
    )
    b_id = next(
        x["id"]
        for x in (await client.get("/api/v1/budgets", headers=h_a)).json()
        if x["categoryId"] == exp_cat["id"]
    )
    assert (
        await client.post(
            "/api/v1/budgets",
            headers=h_a,
            json={"id": b_id, "categoryId": exp_cat["id"], "amount": 25_000, "period": "monthly"},
        )
    ).status_code == 200
    assert (
        await client.get(
            "/api/v1/budgets",
            headers=h_a,
            params={"cycle_offset": -1, "start_date": "2026-10-01", "end_date": "2026-10-31"},
        )
    ).status_code == 200
    assert (await client.delete(f"/api/v1/budgets/{b_id}", headers=h_a)).status_code == 200

    # Goal update, status toggle, delete
    await client.post(
        "/api/v1/goals",
        headers=h_a,
        json={"name": "Trip", "targetAmount": 20_000},
    )
    gid = next(g["id"] for g in (await client.get("/api/v1/goals", headers=h_a)).json() if g["name"] == "Trip")
    assert (
        await client.post(
            "/api/v1/goals",
            headers=h_a,
            json={"id": gid, "name": "Trip Updated", "targetAmount": 22_000},
        )
    ).status_code == 200
    assert (
        await client.patch(f"/api/v1/goals/{gid}/status", headers=h_a, json={"status": "paused"})
    ).status_code == 200
    assert (await client.delete(f"/api/v1/goals/{gid}", headers=h_a)).status_code == 200

    # Preset update, suggestions, dismiss, delete
    pr = await client.post(
        "/api/v1/presets",
        headers=h_a,
        json={"label": "Latte", "amountMinor": 450, "accountId": acc1},
    )
    pid = pr.json()["id"]
    assert (
        await client.post(
            "/api/v1/presets",
            headers=h_a,
            json={"id": pid, "label": "Oat Latte", "amountMinor": 500, "accountId": acc1},
        )
    ).status_code == 200
    assert (await client.get("/api/v1/presets/suggestions", headers=h_a)).status_code == 200
    assert (
        await client.post("/api/v1/presets/suggestions/dismiss", headers=h_a, json={"key": "latte|450"})
    ).status_code == 200
    assert (await client.delete(f"/api/v1/presets/{pid}", headers=h_a)).status_code == 200

    # Profile patch & preferences, layout PUT/GET/DELETE, dashboard aggregates, reports
    assert (
        await client.patch(
            "/api/v1/profile",
            headers=h_a,
            json={"fullName": "QA User", "currency": "USD", "themePreference": "dark"},
        )
    ).status_code == 200
    assert (
        await client.patch(
            "/api/v1/profile/preferences",
            headers=h_a,
            json={"preferences": {"compactDensity": True, "themePreference": "light"}},
        )
    ).status_code == 200
    assert (
        await client.put(
            "/api/v1/dashboard/layout",
            headers=h_a,
            params={"device": "desktop"},
            json={"layout": [{"i": "net-worth", "x": 0, "y": 0, "w": 4, "h": 2}]},
        )
    ).status_code == 200
    assert (await client.get("/api/v1/dashboard/layout", headers=h_a)).status_code == 200
    assert (await client.delete("/api/v1/dashboard/layout", headers=h_a)).status_code == 200
    assert (await client.get("/api/v1/dashboard/aggregates", headers=h_a)).status_code == 200
    assert (await client.get("/api/v1/reports", headers=h_a)).status_code == 200

    # AI Chat sessions + smalltalk + copilot fallback + Plaid mocked exchange/sync
    chat_res = await client.post(
        "/api/v1/ai/chat",
        headers=h_a,
        json={"content": "How much did I spend this month?"},
    )
    assert chat_res.status_code in (200, 503), chat_res.text
    sessions = await client.get("/api/v1/ai/chat/sessions", headers=h_a)
    assert sessions.status_code == 200
    assert (await client.post("/api/v1/ai/copilot", headers=h_a, json={"action": "forecast"})).status_code == 200
    assert (await client.post("/api/v1/ai/copilot", headers=h_a, json={"action": "anomalies"})).status_code == 200
    assert (await client.get("/api/v1/investments/market", headers=h_a)).status_code in (200, 503)
    assert (await client.get("/api/v1/investments/ipo", headers=h_a)).status_code in (200, 503)


@pytest.mark.asyncio
async def test_plaid_exchange_sync_and_rag_pgvector_lifecycle(pg_env, monkeypatch):
    client: httpx.AsyncClient = pg_env["client"]
    h_a = pg_env["headers_a"]
    monkeypatch.setattr(plaid_service.settings, "plaid_client_id", "qa-plaid-cid")
    monkeypatch.setattr(plaid_service.settings, "plaid_secret", "qa-plaid-sec")
    monkeypatch.setattr(
        plaid_service.settings,
        "plaid_token_encryption_key",
        base64.b64encode(b"\x01" * 32).decode(),
    )

    fake_accounts = [
        {
            "account_id": "plaid-acc-1",
            "name": "Plaid Checking",
            "type": "depository",
            "subtype": "checking",
            "balances": {"current": 420.50},
        },
        {
            "account_id": "plaid-cc-1",
            "name": "Plaid Sapphire",
            "type": "credit",
            "subtype": "credit card",
            "balances": {"current": 125.00},
        },
    ]

    with (
        patch.object(
            plaid_service,
            "exchange_public_token",
            AsyncMock(return_value={"accessToken": "access-sandbox-qa", "itemId": "item-qa-1"}),
        ),
        patch.object(
            plaid_service,
            "get_accounts",
            AsyncMock(return_value=fake_accounts),
        ),
    ):
        await client.get("/api/v1/accounts", headers=h_a)
        ex_res = await client.post(
            "/api/v1/plaid/exchange-token",
            headers=h_a,
            json={
                "publicToken": "public-sandbox-token",
                "institutionName": "First QA Bank",
                "institutionId": "ins_qa",
            },
        )
        assert ex_res.status_code == 200, ex_res.text
        assert ex_res.json()["accountsCreated"] == 2
        # New cache invalidation ensures /accounts reflects mirrored bank accounts immediately
        accs = (await client.get("/api/v1/accounts", headers=h_a)).json()
        assert len(accs) == 2

    page1 = {
        "added": [
            {
                "transaction_id": "ptx-add-1",
                "account_id": "plaid-acc-1",
                "amount": 18.25,
                "date": "2026-11-28",
                "merchant_name": "Roastery",
                "name": "ROASTERY",
                "pending": False,
            },
            {
                "transaction_id": "ptx-pend",
                "account_id": "plaid-acc-1",
                "amount": 5.00,
                "date": "2026-11-28",
                "name": "PENDING",
                "pending": True,
            },
        ],
        "modified": [],
        "removed": [],
        "nextCursor": "cur-1",
        "hasMore": False,
    }
    page2 = {
        "added": [],
        "modified": [
            {
                "transaction_id": "ptx-add-1",
                "account_id": "plaid-acc-1",
                "amount": 21.00,
                "date": "2026-11-28",
                "merchant_name": "Roastery Updated",
                "name": "ROASTERY",
                "pending": False,
            }
        ],
        "removed": [{"transaction_id": "ptx-nonexistent"}],
        "nextCursor": "cur-2",
        "hasMore": False,
    }

    with (
        patch.object(
            plaid_service,
            "sync_transactions_page",
            AsyncMock(side_effect=[page1, page2]),
        ),
        patch.object(plaid_service, "get_accounts", AsyncMock(return_value=fake_accounts)),
    ):
        s1 = await client.post("/api/v1/plaid/sync", headers=h_a)
        assert s1.status_code == 200, s1.text
        assert s1.json()["imported"] == 1
        s2 = await client.post("/api/v1/plaid/sync", headers=h_a)
        assert s2.status_code == 200, s2.text
        assert s2.json()["updated"] == 1

    # pgvector RAG backfill + semantic search with mocked deterministic 1536-dim vectors
    unit_vec = [0.01] * 1536
    with (
        patch.object(ai_client, "ai_enabled", return_value=True),
        patch.object(ai_client, "embed_texts", AsyncMock(side_effect=lambda texts: [unit_vec for _ in texts])),
    ):
        bf = await client.post("/api/v1/ai/embeddings/backfill", headers=h_a)
        assert bf.status_code == 200, bf.text
        assert bf.json()["embedded"] == 1
        async with pg_env["ReadonlySessionLocal"]() as rs:
            hits = await rag.search_similar(rs, pg_env["user_a"], unit_vec, limit=5)
            assert len(hits) == 1
            assert "Roastery" in hits[0]["contentText"]
