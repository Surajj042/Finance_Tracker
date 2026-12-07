"""Phase 8: Resilience, Chaos, Malformed Payloads, Upload Validation & Migration Rollbacks."""

from __future__ import annotations

import os
import subprocess
from datetime import UTC, datetime, timedelta
from pathlib import Path
from unittest.mock import AsyncMock, MagicMock, patch
from uuid import uuid4

import asyncpg
import httpx
import jwt
import pytest
from openai import APIConnectionError, APIStatusError, APITimeoutError, RateLimitError
from pydantic import BaseModel
from sqlalchemy.exc import InterfaceError

from app.ai import client as ai_client
from app.core import security
from app.core.cache import app_cache
from app.core.config import get_settings
from app.main import StaleConnectionRetryMiddleware, create_app

TEST_DB_URL = os.getenv("TEST_DATABASE_URL", "")
TEST_JWT_SECRET = "qa-local-hs256-secret-key-at-least-32-bytes"


@pytest.fixture
def auth_headers(monkeypatch: pytest.MonkeyPatch) -> dict[str, str]:
    settings = get_settings()
    monkeypatch.setattr(settings, "supabase_jwt_secret", TEST_JWT_SECRET)
    monkeypatch.setattr(settings, "supabase_audience", "authenticated")
    monkeypatch.setattr(security, "settings", settings)
    token = jwt.encode(
        {
            "sub": str(uuid4()),
            "email": "chaos@example.com",
            "aud": "authenticated",
            "role": "authenticated",
            "exp": int((datetime.now(UTC) + timedelta(hours=1)).timestamp()),
        },
        TEST_JWT_SECRET,
        algorithm="HS256",
    )
    return {"Authorization": f"Bearer {token}"}


@pytest.mark.asyncio
async def test_malformed_json_wrong_content_type_and_method_not_allowed(auth_headers):
    app = create_app()
    headers = auth_headers
    async with httpx.AsyncClient(
        transport=httpx.ASGITransport(app=app),
        base_url="http://test",
    ) as client:
        # Malformed/truncated JSON
        r_bad_json = await client.post(
            "/api/v1/accounts",
            headers={**headers, "Content-Type": "application/json"},
            content=b'{"name": "Checking", "balance": ',
        )
        assert r_bad_json.status_code == 422

        # Wrong Content-Type
        r_wrong_ct = await client.post(
            "/api/v1/accounts",
            headers={**headers, "Content-Type": "text/plain"},
            content=b"name=Checking",
        )
        assert r_wrong_ct.status_code in (415, 422)

        # Invalid path UUID
        r_bad_uuid = await client.delete(
            "/api/v1/accounts/not-a-valid-uuid",
            headers=headers,
        )
        assert r_bad_uuid.status_code == 422

        # Method not allowed
        r_405 = await client.put("/api/v1/healthz")
        assert r_405.status_code == 405

        # Deeply nested JSON (must fail validation cleanly, never 500 stack trace)
        nested = {"a": 1}
        for _ in range(50):
            nested = {"x": nested}
        r_deep = await client.post("/api/v1/accounts", headers=headers, json=nested)
        assert r_deep.status_code == 422
        assert "Traceback" not in r_deep.text


@pytest.mark.asyncio
async def test_receipt_upload_rejects_empty_oversized_wrong_mime_and_corrupt_pdf(auth_headers):
    from app.deps import get_read_db

    fake_session = AsyncMock()
    res = MagicMock()
    res.scalars.return_value.all.return_value = []
    fake_session.execute = AsyncMock(return_value=res)

    async def _fake_read_db():
        yield fake_session

    app = create_app()
    app.dependency_overrides[get_read_db] = _fake_read_db
    headers = auth_headers

    async with httpx.AsyncClient(
        transport=httpx.ASGITransport(app=app),
        base_url="http://test",
    ) as client:
        # Wrong MIME (.html)
        r_html = await client.post(
            "/api/v1/ai/scan-receipt",
            headers=headers,
            files={"file": ("payload.html", b"<script>alert(1)</script>", "text/html")},
        )
        assert r_html.status_code == 422

        # Empty upload
        r_empty = await client.post(
            "/api/v1/ai/scan-receipt",
            headers=headers,
            files={"file": ("empty.png", b"", "image/png")},
        )
        assert r_empty.status_code == 422

        # Oversized > 10MB
        r_big = await client.post(
            "/api/v1/ai/scan-receipt",
            headers=headers,
            files={"file": ("big.png", b"A" * (10 * 1024 * 1024 + 128), "image/png")},
        )
        assert r_big.status_code == 422

        # Spoofed/corrupt PDF bytes
        r_bad_pdf = await client.post(
            "/api/v1/ai/scan-receipt",
            headers=headers,
            files={"file": ("corrupt.pdf", b"not-actually-a-pdf", "application/pdf")},
        )
        assert r_bad_pdf.status_code == 422
        assert "Traceback" not in r_bad_pdf.text


@pytest.mark.asyncio
async def test_ai_upstream_429_500_timeout_and_malformed_json_graceful_fallback(auth_headers):
    from app.deps import get_read_db

    fake_session = AsyncMock()
    res = MagicMock()
    res.scalars.return_value.all.return_value = []
    fake_session.execute = AsyncMock(return_value=res)

    async def _fake_read_db():
        yield fake_session

    app = create_app()
    app.dependency_overrides[get_read_db] = _fake_read_db
    headers = auth_headers

    dummy_req = httpx.Request("POST", "https://api.openai.com/v1/chat/completions")
    resp_429 = httpx.Response(429, request=dummy_req)
    resp_500 = httpx.Response(500, request=dummy_req)
    resp_400 = httpx.Response(400, request=dummy_req)
    bad_json_msg = MagicMock()
    bad_json_msg.choices = [MagicMock(message=MagicMock(content="{not-valid-json"))]

    async with httpx.AsyncClient(
        transport=httpx.ASGITransport(app=app),
        base_url="http://test",
    ) as client:
        for outcome in (
            RateLimitError("429", response=resp_429, body=None),
            APIStatusError("500", response=resp_500, body=None),
            APITimeoutError(request=dummy_req),
            APIConnectionError(request=dummy_req),
            bad_json_msg,
        ):
            mock_create = (
                AsyncMock(side_effect=outcome)
                if isinstance(outcome, BaseException)
                else AsyncMock(return_value=outcome)
            )
            fake_openai = MagicMock(
                chat=MagicMock(completions=MagicMock(create=mock_create))
            )
            with (
                patch.object(ai_client, "ai_enabled", return_value=True),
                patch.object(ai_client, "_client", return_value=fake_openai),
            ):
                app_cache.invalidate_prefix("")
                r_cat = await client.post(
                    "/api/v1/ai/categorize",
                    headers=headers,
                    json={"merchant": "Unmapped Merchant XYZ", "amount": 550, "type": "expense"},
                )
                assert r_cat.status_code == 200, r_cat.text
                assert r_cat.json()["source"] in ("rules", "fallback", "ai", "cache", "none")

                r_qp = await client.post(
                    "/api/v1/ai/quick-parse",
                    headers=headers,
                    json={"text": "coffee 450 cash"},
                )
                assert r_qp.status_code == 200, r_qp.text
                assert "Traceback" not in r_qp.text

    # Also verify chat_structured falls back to json_object on HTTP 400 unsupported json_schema
    class TinyOut(BaseModel):
        ok: bool

    good_msg = MagicMock()
    good_msg.choices = [MagicMock(message=MagicMock(content='{"ok": true}'))]
    seq_create = AsyncMock(
        side_effect=[APIStatusError("unsupported json_schema", response=resp_400, body=None), good_msg]
    )
    fake_openai2 = MagicMock(chat=MagicMock(completions=MagicMock(create=seq_create)))
    with patch.object(ai_client, "_client", return_value=fake_openai2):
        out = await ai_client.chat_structured([{"role": "user", "content": "hi"}], TinyOut)
        assert out.ok is True
        assert seq_create.await_count == 2


@pytest.mark.asyncio
async def test_stale_connection_retry_middleware_retries_only_idempotent_methods():
    calls = {"get": 0, "post": 0}

    async def downstream(scope, receive, send):
        m = scope["method"]
        if m == "GET":
            calls["get"] += 1
            if calls["get"] == 1:
                raise InterfaceError("conn closed", {}, Exception("drop"))
        elif m == "POST":
            calls["post"] += 1
            raise InterfaceError("conn closed", {}, Exception("drop"))
        await send({"type": "http.response.start", "status": 200, "headers": []})
        await send({"type": "http.response.body", "body": b"ok"})

    mw = StaleConnectionRetryMiddleware(downstream)
    sent: list[dict] = []

    async def recv():
        return {"type": "http.request", "body": b""}

    async def send(msg):
        sent.append(msg)

    await mw({"type": "http", "method": "GET"}, recv, send)
    assert calls["get"] == 2
    assert sent[0]["status"] == 200

    with pytest.raises(InterfaceError):
        await mw({"type": "http", "method": "POST"}, recv, send)
    assert calls["post"] == 1


@pytest.mark.skipif(
    not TEST_DB_URL or ("127.0.0.1" not in TEST_DB_URL and "localhost" not in TEST_DB_URL),
    reason="Requires isolated local TEST_DATABASE_URL",
)
@pytest.mark.asyncio
async def test_migrations_idempotency_and_reversible_rollback():
    """Creates a scratch DB inside isolated local Docker Postgres, runs all
    migrations forward twice (idempotency), rolls back 0017+0018 artifacts, and
    re-applies forward cleanly before dropping the scratch DB."""
    async_admin = TEST_DB_URL.replace("+asyncpg", "")
    scratch = "finspace_qa_rollback"
    conn = await asyncpg.connect(async_admin)
    try:
        await conn.execute(f"DROP DATABASE IF EXISTS {scratch}")
        await conn.execute(f"CREATE DATABASE {scratch}")
    finally:
        await conn.close()

    try:
        sconn = await asyncpg.connect(async_admin.rsplit("/", 1)[0] + f"/{scratch}")
        try:
            await sconn.execute("CREATE SCHEMA IF NOT EXISTS auth;")
            await sconn.execute(
                "CREATE TABLE IF NOT EXISTS auth.users (id uuid PRIMARY KEY, email text);"
            )
            await sconn.execute(
                "CREATE OR REPLACE FUNCTION auth.uid() RETURNS uuid "
                "LANGUAGE sql STABLE AS $$ "
                "SELECT NULLIF(current_setting('request.jwt.claim.sub', true), '')::uuid $$;"
            )
            await sconn.execute(
                "DO $$ BEGIN "
                "IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname='authenticated') "
                "THEN CREATE ROLE authenticated; END IF; "
                "IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname='anon') "
                "THEN CREATE ROLE anon; END IF; "
                "END $$;"
            )
        finally:
            await sconn.close()

        scratch_url = TEST_DB_URL.rsplit("/", 1)[0] + f"/{scratch}"
        backend_dir = Path(__file__).resolve().parents[1]
        env = {**os.environ, "DATABASE_URL": scratch_url, "PYTHONPATH": "."}

        for _ in range(2):
            res = subprocess.run(
                [str(backend_dir / ".venv/bin/python"), "scripts/run_migrations.py"],
                cwd=backend_dir,
                env=env,
                capture_output=True,
                text=True,
                check=False,
            )
            assert res.returncode == 0, res.stderr + res.stdout

        rconn = await asyncpg.connect(scratch_url.replace("+asyncpg", ""))
        try:
            await rconn.execute("DROP TABLE IF EXISTS public.iou_payments CASCADE;")
            await rconn.execute("DROP TABLE IF EXISTS public.ious CASCADE;")
            await rconn.execute("DROP TABLE IF EXISTS public.people CASCADE;")
            await rconn.execute("ALTER TABLE public.transactions DROP COLUMN IF EXISTS preset_id CASCADE;")
            await rconn.execute("DROP TABLE IF EXISTS public.presets CASCADE;")
            await rconn.execute(
                "DELETE FROM public._migrations WHERE name LIKE '0017%' OR name LIKE '0018%';"
            )
        finally:
            await rconn.close()

        res_reapply = subprocess.run(
            [str(backend_dir / ".venv/bin/python"), "scripts/run_migrations.py"],
            cwd=backend_dir,
            env=env,
            capture_output=True,
            text=True,
            check=False,
        )
        assert res_reapply.returncode == 0, res_reapply.stderr + res_reapply.stdout

        rconn2 = await asyncpg.connect(scratch_url.replace("+asyncpg", ""))
        try:
            cnt = await rconn2.fetchval(
                "SELECT count(*) FROM information_schema.tables "
                "WHERE table_schema='public' AND table_name IN ('presets','people','ious','iou_payments')"
            )
            assert cnt == 4
        finally:
            await rconn2.close()
    finally:
        conn2 = await asyncpg.connect(async_admin)
        try:
            await conn2.execute(f"DROP DATABASE IF EXISTS {scratch}")
        finally:
            await conn2.close()
