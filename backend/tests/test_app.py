"""App-level tests: health endpoint, CORS headers, timing middleware."""

import pytest
from asgi_lifespan import LifespanManager
from httpx import ASGITransport, AsyncClient

from app.main import create_app


@pytest.mark.asyncio
async def test_healthz_ok():
    app = create_app()
    async with LifespanManager(app):
        transport = ASGITransport(app=app)
        async with AsyncClient(transport=transport, base_url="http://test") as client:
            response = await client.get("/api/v1/healthz")
            head = await client.head("/api/v1/healthz")
    assert response.status_code == 200
    body = response.json()
    assert body["status"] == "ok"
    assert "version" in body
    assert head.status_code == 200
    assert head.content == b""


@pytest.mark.asyncio
async def test_timing_header_present():
    app = create_app()
    async with LifespanManager(app):
        transport = ASGITransport(app=app)
        async with AsyncClient(transport=transport, base_url="http://test") as client:
            response = await client.get("/api/v1/healthz")
    assert "X-Process-Time-ms" in response.headers


@pytest.mark.asyncio
async def test_cors_preflight_allowed_origin():
    app = create_app()
    async with LifespanManager(app):
        transport = ASGITransport(app=app)
        async with AsyncClient(transport=transport, base_url="http://test") as client:
            response = await client.options(
                "/api/v1/healthz",
                headers={
                    "Origin": "http://localhost:3000",
                    "Access-Control-Request-Method": "GET",
                    "Access-Control-Request-Headers": "authorization",
                },
            )
    assert response.status_code == 200
    assert response.headers["access-control-allow-origin"] == "http://localhost:3000"
    assert "authorization" in response.headers["access-control-allow-headers"].lower()


@pytest.mark.asyncio
async def test_cors_preflight_disallowed_origin():
    app = create_app()
    async with LifespanManager(app):
        transport = ASGITransport(app=app)
        async with AsyncClient(transport=transport, base_url="http://test") as client:
            response = await client.options(
                "/api/v1/healthz",
                headers={
                    "Origin": "https://evil.example.com",
                    "Access-Control-Request-Method": "GET",
                },
            )
    assert response.headers.get("access-control-allow-origin") != "https://evil.example.com"


@pytest.mark.asyncio
async def test_stale_connection_retry_recovers_get_and_preserves_headers():
    from sqlalchemy.exc import InterfaceError

    app = create_app()
    calls = {"n": 0}

    @app.get("/api/v1/_test-stale-retry")
    async def _flaky():
        calls["n"] += 1
        if calls["n"] <= 3:
            raise InterfaceError("SELECT 1", {}, Exception("connection closed"))
        return {"ok": True}

    @app.post("/api/v1/_test-stale-no-retry")
    async def _flaky_post():
        calls["n"] += 1
        raise InterfaceError("INSERT", {}, Exception("connection closed"))

    async with LifespanManager(app):
        transport = ASGITransport(app=app, raise_app_exceptions=False)
        async with AsyncClient(transport=transport, base_url="http://test") as client:
            res = await client.get("/api/v1/_test-stale-retry")
            assert res.status_code == 200
            assert res.json() == {"ok": True}
            assert "X-Process-Time-ms" in res.headers

            calls["n"] = 0
            post_res = await client.post("/api/v1/_test-stale-no-retry")
            assert post_res.status_code == 500
            assert calls["n"] == 1
