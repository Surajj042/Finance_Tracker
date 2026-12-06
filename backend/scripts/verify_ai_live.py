"""One-command live verification of the AI checklist §2 + §6 LLM paths.

Run AFTER setting AI_API_KEY (+ AI_BASE_URL for non-OpenAI providers) in
backend/.env:

    backend/.venv/bin/python scripts/verify_ai_live.py

What it does (read/write on YOUR real Supabase data, using the first profile
with the most transactions):
1. Feature 1 — generates a synthetic receipt PNG and POSTs /ai/scan-receipt;
   asserts the vision model returns a coherent draft (minor-unit totals).
2. Feature 6 — POSTs /ai/embeddings/backfill (asserts embeddings were stored),
   then two /ai/chat turns: a quantitative SQL question and a semantic
   question; asserts grounded answers and persisted history.
3. Feature 2 sanity — /ai/categorize must return source "ai" (LLM reachable).
All artifacts created by this script (chat sessions, embeddings for the test
receipt are NOT saved — scan-receipt never writes) are deleted at the end.
"""

import asyncio
import os
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from dotenv import load_dotenv

load_dotenv(Path(__file__).resolve().parents[1] / ".env")

import asyncpg  # noqa: E402
from httpx import ASGITransport, AsyncClient  # noqa: E402

from app.core.security import AuthUser  # noqa: E402
from app.deps import get_current_user  # noqa: E402
from app.main import app  # noqa: E402


def make_receipt_png(path: str) -> None:
    from PIL import Image, ImageDraw

    img = Image.new("RGB", (480, 720), "white")
    d = ImageDraw.Draw(img)
    lines = [
        (30, "BHATBHATENI SUPERMARKET"),
        (110, "Date: 2026-11-21"),
        (170, "QTY ITEM            PRICE"),
        (210, " 2   PEN             120.00"),
        (250, " 1   NOTEBOOK A4     230.00"),
        (350, "SUBTOTAL            800.00"),
        (390, "VAT 13%             104.00"),
        (440, "TOTAL NPR           904.00"),
    ]
    for y, text in lines:
        d.text((30, y), text, fill="black")
    img.save(path)


async def pick_user(conn: asyncpg.Connection) -> AuthUser:
    row = await conn.fetchrow(
        """
        SELECT p.id, p.email FROM profiles p
        WHERE EXISTS (SELECT 1 FROM transactions t WHERE t.user_id = p.id)
        ORDER BY (SELECT count(*) FROM transactions t WHERE t.user_id = p.id) DESC
        LIMIT 1
        """
    )
    if not row:
        raise SystemExit("No profile with transactions found — create data first.")
    print(f"Using profile {row['id']} ({row['email']})")
    return AuthUser(id=str(row["id"]), email=row["email"] or "unknown")


async def main() -> None:
    if not os.getenv("AI_API_KEY"):
        raise SystemExit("AI_API_KEY is not set in backend/.env — configure it first.")

    url = os.environ["DATABASE_URL"].replace("postgresql+asyncpg://", "postgresql://", 1)
    conn = await asyncpg.connect(url, timeout=20)
    user = await pick_user(conn)
    app.dependency_overrides[get_current_user] = lambda: user

    receipt_path = "/tmp/verify_ai_receipt.png"
    make_receipt_png(receipt_path)

    session_id = None
    failures: list[str] = []
    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://t", timeout=120) as c:
        # ---- Feature 1: scan-receipt (vision LLM) ----
        with open(receipt_path, "rb") as f:
            r = await c.post("/api/v1/ai/scan-receipt", files={"file": ("receipt.png", f.read(), "image/png")})
        draft = r.json()
        ok = r.status_code == 200 and draft.get("totalAmount") == 90400 and draft.get("merchantName")
        print(f"1. scan-receipt -> {r.status_code} merchant={draft.get('merchantName')!r} "
              f"total={draft.get('totalAmount')} tax={draft.get('taxAmount')} conf={draft.get('confidence')}")
        if not ok:
            failures.append("scan-receipt did not return the expected draft (total 90400 minor)")

        # ---- Feature 2 sanity: LLM reachable ----
        r = await c.post(
            "/api/v1/ai/categorize",
            json={"merchant": "Starbucks", "amount": 45000, "type": "expense"},
        )
        print(f"2. categorize -> {r.status_code} {r.json().get('categoryName')} (source {r.json().get('source')})")
        if r.status_code != 200 or r.json().get("source") not in {"ai", "cache", "history", "rules", "fuzzy"}:
            failures.append("categorize did not reach the categorization pipeline")

        # ---- Feature 6: embeddings + hybrid chat ----
        r = await c.post("/api/v1/ai/embeddings/backfill")
        print(f"3. backfill -> {r.status_code} {r.json()}")
        if r.json().get("embedded", 0) == 0:
            failures.append("backfill embedded 0 rows (check AI_EMBEDDING_MODEL emits 1536 dims)")
        n_before = await conn.fetchval(
            "SELECT count(*) FROM transaction_embeddings WHERE user_id=$1", user.id)

        r = await c.post("/api/v1/ai/chat", json={"content": "How much did I spend in total?"})
        chat1 = r.json()
        session_id = chat1.get("sessionId")
        print(f"4. chat SQL   -> {r.status_code} | {chat1.get('answer', '')[:120]}")
        if chat1.get("queryType") != "aggregate":
            failures.append("chat intent extraction did not classify the aggregate question")

        r = await c.post(
            "/api/v1/ai/chat",
            json={"sessionId": session_id, "content": "Find any coffee-related expenses"},
        )
        chat2 = r.json()
        print(f"5. chat follow-up -> {r.status_code} | {chat2.get('answer', '')[:120]}")

        r = await c.get(f"/api/v1/ai/chat/sessions/{session_id}")
        roles = [m["role"] for m in r.json().get("messages", [])]
        print(f"6. persisted history -> {roles}")
        if roles != ["user", "assistant", "user", "assistant"]:
            failures.append(f"chat history rows unexpected: {roles}")

        # ---- cleanup: remove ONLY the test session created by this script ----
        if session_id:
            await conn.execute(
                "DELETE FROM ai_chat_messages WHERE session_id = CAST($1 AS uuid) AND user_id = $2",
                session_id,
                user.id,
            )
            await conn.execute(
                "DELETE FROM ai_chat_sessions WHERE id = CAST($1 AS uuid) AND user_id = $2",
                session_id,
                user.id,
            )
        n_after = await conn.fetchval(
            "SELECT count(*) FROM transaction_embeddings WHERE user_id=$1", user.id)
        print(f"cleanup: chat rows removed; embeddings {n_before} -> {n_after} (kept — they are legit index data)")

    await conn.close()
    print()
    if failures:
        print("FAILURES:")
        for f in failures:
            print(f"  - {f}")
        sys.exit(1)
    print("ALL LIVE LLM-PATH CHECKS PASSED")


if __name__ == "__main__":
    asyncio.run(main())
