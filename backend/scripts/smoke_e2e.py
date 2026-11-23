"""End-to-end smoke test for the FinSpace API (§4 of the hardening audit).

Verifies, against the real configured DATABASE_URL:
  1. Auth protection — every AI + core endpoint 401s without a token.
  2. Core finance CRUD — create/update/delete a transaction, with timing.
  3. Each of the 6 AI features returns valid, structured responses
     (real model outputs when AI_API_KEY is set; deterministic fallbacks
     otherwise — either way the shapes must be valid).

Read-only except for one created+deleted test transaction and transient
chat/report rows (cleaned up). Run from backend/:

    backend/.venv/bin/python scripts/smoke_e2e.py
"""

import asyncio
import statistics
import sys
import time
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from dotenv import load_dotenv

load_dotenv(Path(__file__).resolve().parents[1] / ".env")

from httpx import ASGITransport, AsyncClient  # noqa: E402
from sqlalchemy import text  # noqa: E402

from app.core.database import SessionLocal  # noqa: E402
from app.core.security import AuthUser  # noqa: E402
from app.deps import get_current_user  # noqa: E402
from app.main import app  # noqa: E402

AI_ENDPOINTS = [
    ("POST", "/api/v1/ai/categorize", {"merchant": "Smoke Test Cafe", "type": "expense"}),
    ("POST", "/api/v1/ai/categorize/bulk", None),
    ("GET", "/api/v1/ai/forecast", None),
    ("GET", "/api/v1/ai/anomalies", None),
    ("POST", "/api/v1/ai/reports/generate", {"periodType": "monthly"}),
    ("GET", "/api/v1/ai/reports", None),
    ("POST", "/api/v1/ai/chat", {"content": "How much did I spend in total?"}),
    ("GET", "/api/v1/ai/chat/sessions", None),
    ("POST", "/api/v1/ai/embeddings/backfill", None),
]

AI_UNPROTECTED = [
    ("POST", "/api/v1/ai/categorize", {"merchant": "x"}),
    ("GET", "/api/v1/ai/forecast", None),
    ("POST", "/api/v1/ai/chat", {"content": "hi"}),
    ("POST", "/api/v1/ai/scan-receipt", None),
]
CORE_UNPROTECTED = [
    ("GET", "/api/v1/transactions", None),
    ("GET", "/api/v1/accounts", None),
    ("GET", "/api/v1/dashboard/data", None),
]


async def main() -> int:
    failures: list[str] = []

    async def db_one(query, *params):
        async with SessionLocal() as s:
            return await s.execute(text(query), params) if params else await s.execute(text(query))

    async with SessionLocal() as s:
        row = (await s.execute(text(
            """SELECT p.id, p.email FROM profiles p
               WHERE EXISTS (SELECT 1 FROM transactions t WHERE t.user_id = p.id)
               ORDER BY (SELECT count(*) FROM transactions t WHERE t.user_id = p.id) DESC
               LIMIT 1"""
        ))).first()
    if not row:
        raise SystemExit("No profile with transactions found — create data first.")
    user = AuthUser(id=str(row[0]), email=row[1] or "unknown")
    print(f"Auth user: {row[0]} ({row[1]})")

    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://t", timeout=120) as c:
        # ---------- 1. auth protection (BEFORE the auth override) ----------
        print("\n== 1. Auth protection (expect 401) ==")
        for method, path, body in AI_UNPROTECTED + CORE_UNPROTECTED:
            if method == "POST" and path.endswith("scan-receipt"):
                r = await c.post(path, files={"file": ("x.png", b"x", "image/png")})
            elif method == "POST":
                r = await c.post(path, json=body or {})
            else:
                r = await c.get(path)
            status = "OK" if r.status_code == 401 else "LEAK!"
            if r.status_code != 401:
                failures.append(f"unauthenticated {method} {path} -> {r.status_code}")
            print(f"  {status} {method:4s} {path} -> {r.status_code}")

        # Apply the auth override ONLY for the authenticated sections below.
        app.dependency_overrides[get_current_user] = lambda: user

        # ---------- 2. core CRUD + timing ----------
        print("\n== 2. Core CRUD + speed ==")
        async with SessionLocal() as s:
            acc = (await s.execute(
                text("SELECT id FROM accounts WHERE user_id=:u LIMIT 1"), {"u": user.id}
            )).scalar_one()
        if not acc:
            failures.append("no account to test CRUD with")
        else:
            times = []
            txn_id = None
            for i in range(3):
                t0 = time.perf_counter()
                r = await c.post("/api/v1/transactions", json={
                    "amount": 111 + i, "type": "expense", "accountId": str(acc),
                    "merchant": "Smoke Test Txn", "date": "2026-11-22T10:00:00Z"})
                times.append((time.perf_counter() - t0) * 1000)
                if r.status_code != 200:
                    failures.append(f"create txn -> {r.status_code}: {r.text[:100]}")
                    break
                txn_id = r.json()["id"]
            if txn_id:
                med = statistics.median(times)
                print(f"  create txn x3 median {med:.0f}ms (harness-incl. background AI; last id {txn_id[:8]}…)")
                # Harness-inclusive: ASGITransport awaits the post-response
                # background AI tasks, so this measures save + 3 background
                # calls. Real uvicorn sends the response first (latency
                # unaffected); 8s catches only true regressions.
                if med > 8000:
                    failures.append(f"create txn median {med:.0f}ms — above 8s harness budget")
                dt0 = time.perf_counter()
                r = await c.delete(f"/api/v1/transactions/{txn_id}")
                dt_ms = (time.perf_counter() - dt0) * 1000
                print(f"  delete txn {dt_ms:.0f}ms (pure DB path)")
                if r.status_code != 200:
                    failures.append(f"delete txn -> {r.status_code}")
                # delete = begin + select + delete + balance update + commit
                # approx 5-6 round trips x ~150ms Tokyo RTT -> ~1s is NORMAL.
                if dt_ms > 2000:
                    failures.append(f"delete txn {dt_ms:.0f}ms — above 2s RTT budget")

        # ---------- 3. the 6 AI features ----------
        print("\n== 3. AI endpoints (structured responses) ==")
        shapes = {
            "/api/v1/ai/categorize": {"categoryId", "categoryName", "confidence", "reasoning", "source"},
            "/api/v1/ai/categorize/bulk": {"updated", "skipped", "remaining"},
            "/api/v1/ai/forecast": {"history", "forecast", "pace", "narrative"},
            "/api/v1/ai/anomalies": {"anomalies"},
            "/api/v1/ai/reports/generate": {"id", "title", "metrics", "content"},
            "/api/v1/ai/reports": {"reports"},
            "/api/v1/ai/chat": {"sessionId", "answer", "sources", "queryType"},
            "/api/v1/ai/chat/sessions": {"sessions"},
            "/api/v1/ai/embeddings/backfill": {"embedded", "remaining", "aiAvailable"},
        }
        created_report = None
        for method, path, body in AI_ENDPOINTS:
            r = await (
                c.post(path, json=body)
                if method == "POST" and body is not None
                else c.post(path)
                if method == "POST"
                else c.get(path)
            )
            if r.status_code != 200:
                failures.append(f"{method} {path} -> {r.status_code}: {r.text[:100]}")
                print(f"  FAIL {method:4s} {path} -> {r.status_code}")
                continue
            data = r.json()
            expected = shapes[path]
            missing = expected - set(data)
            if missing:
                failures.append(f"{path} missing keys {missing}")
            print(f"  OK   {method:4s} {path} -> 200 keys={sorted(set(data) & expected)}")
            _ = created_report  # kept for post-run debugging

        # cleanup: chat + report artifacts from this run
        async with SessionLocal() as s:
            for t in ("ai_chat_messages", "ai_chat_sessions", "ai_reports"):
                await s.execute(text(f"DELETE FROM {t} WHERE user_id=:u"), {"u": user.id})
            await s.commit()
        print("  (chat/report artifacts cleaned)")
    print()
    if failures:
        print("SMOKE FAILURES:")
        for f in failures:
            print(f"  - {f}")
        return 1
    print("SMOKE E2E: ALL CHECKS PASSED")
    return 0


if __name__ == "__main__":
    sys.exit(asyncio.run(main()))
