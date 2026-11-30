"""HTTP contract, boundary, security, concurrency, and pool tests for FastAPI."""

import inspect
from contextlib import asynccontextmanager
from datetime import UTC, datetime, timedelta
from types import SimpleNamespace
from unittest.mock import AsyncMock, MagicMock, patch
from uuid import uuid4

import jwt
import pytest
from httpx import ASGITransport, AsyncClient
from pydantic import ValidationError as PydanticValidationError

from app.core.config import get_settings
from app.deps import get_current_user, get_db, get_read_db
from app.main import create_app
from app.schemas.ledger import AccountSave, CategorySave


def _make_hs256_token(sub: str | None = None, *, secret: str | None = None) -> str:
    now = datetime.now(UTC)
    payload = {
        "sub": sub or str(uuid4()),
        "email": "qa@example.com",
        "aud": "authenticated",
        "iat": int(now.timestamp()),
        "exp": int((now + timedelta(hours=1)).timestamp()),
    }
    key = secret or get_settings().supabase_jwt_secret or "test-secret-do-not-use-in-prod"
    return jwt.encode(payload, key, algorithm="HS256")


def _fake_session():
    session = AsyncMock()

    @asynccontextmanager
    async def _begin():
        yield

    session.begin = _begin
    return session


def _authed_app(user_id=None, session=None):
    from app.core.security import AuthUser

    app = create_app()
    uid = str(user_id or uuid4())
    sess = session or _fake_session()
    app.dependency_overrides[get_current_user] = lambda: AuthUser(id=uid, email="qa@example.com")
    app.dependency_overrides[get_db] = lambda: sess
    app.dependency_overrides[get_read_db] = lambda: sess
    return app


class TestAuthAndMethodBoundaries:
    @pytest.mark.asyncio
    @pytest.mark.parametrize(
        ("method", "path"),
        [
            ("GET", "/api/v1/accounts"),
            ("GET", "/api/v1/categories"),
            ("GET", "/api/v1/transactions"),
            ("GET", "/api/v1/budgets"),
            ("GET", "/api/v1/goals"),
            ("GET", "/api/v1/dashboard/data"),
            ("GET", "/api/v1/presets"),
            ("GET", "/api/v1/ious"),
            ("GET", "/api/v1/investments/holdings"),
            ("GET", "/api/v1/reports"),
            ("GET", "/api/v1/profile"),
            ("GET", "/api/v1/export/transactions"),
            ("POST", "/api/v1/ai/categorize"),
        ],
    )
    async def test_all_protected_domains_reject_unauthenticated_with_401(self, method: str, path: str):
        app = create_app()
        transport = ASGITransport(app=app, raise_app_exceptions=False)
        async with AsyncClient(transport=transport, base_url="http://test") as client:
            res = await client.request(method, path)
            assert res.status_code == 401

            bad = await client.request(method, path, headers={"Authorization": "Bearer forged.jwt.token"})
            assert bad.status_code == 401

    @pytest.mark.asyncio
    async def test_method_not_allowed_returns_405(self):
        app = create_app()
        transport = ASGITransport(app=app, raise_app_exceptions=False)
        async with AsyncClient(transport=transport, base_url="http://test") as client:
            res = await client.delete("/api/v1/healthz")
        assert res.status_code == 405

    @pytest.mark.asyncio
    async def test_cron_secret_uses_constant_time_compare(self):
        import app.deps as deps

        assert "compare_digest" in inspect.getsource(deps.require_cron_secret)


class TestBoundaryValidationNo500:
    @pytest.mark.asyncio
    @pytest.mark.parametrize(
        ("method", "path", "payload"),
        [
            # QA-01: Budgets must reject missing/non-numeric/non-positive/bad-period without 500
            ("POST", "/api/v1/budgets", {"categoryId": str(uuid4())}),
            ("POST", "/api/v1/budgets", {"categoryId": str(uuid4()), "amount": "abc"}),
            ("POST", "/api/v1/budgets", {"categoryId": str(uuid4()), "amount": -5000}),
            ("POST", "/api/v1/budgets", {"categoryId": str(uuid4()), "amount": 0}),
            ("POST", "/api/v1/budgets", {"categoryId": str(uuid4()), "amount": 1000, "period": "hourly"}),
            # QA-01: Goals must reject missing/bad fields without KeyError/ValueError 500
            ("POST", "/api/v1/goals", {"targetAmount": 1000}),
            ("POST", "/api/v1/goals", {"name": "Trip", "targetAmount": -100}),
            ("POST", "/api/v1/goals", {"name": "Trip", "targetAmount": 0}),
            ("POST", "/api/v1/goals", {"name": "Trip", "targetAmount": 2_000_000_001}),
            ("POST", "/api/v1/goals", {"name": "Trip", "targetAmount": 5000, "currentAmount": -10}),
            ("POST", f"/api/v1/goals/{uuid4()}/contribute", {}),
            ("POST", f"/api/v1/goals/{uuid4()}/contribute", {"addAmount": "not-a-number"}),
            ("PATCH", f"/api/v1/goals/{uuid4()}/status", {}),
            # QA-01: Investments must reject malformed/unknown-type payloads cleanly
            (
                "POST",
                "/api/v1/investments/transactions",
                {"portfolioId": str(uuid4()), "symbol": "NABIL", "type": "short", "quantity": 10, "price": 50000},
            ),
            (
                "POST",
                "/api/v1/investments/transactions",
                {"portfolioId": str(uuid4()), "symbol": "", "type": "buy", "quantity": 10, "price": 50000},
            ),
            (
                "POST",
                "/api/v1/investments/transactions",
                {"portfolioId": str(uuid4()), "symbol": "NABIL", "type": "buy", "quantity": "ten", "price": 50000},
            ),
            ("POST", "/api/v1/investments/portfolios", {"id": "not-a-uuid", "name": "Main"}),
            ("POST", "/api/v1/investments/watchlists", {}),
            ("POST", f"/api/v1/investments/watchlists/{uuid4()}/items", {}),
            ("POST", "/api/v1/plaid/exchange-token", {"publicToken": 12345}),
            # QA-06: Profile patch must validate email/avatar/fields
            ("PATCH", "/api/v1/profile", {"email": "not-an-email"}),
            ("PATCH", "/api/v1/profile", {"avatarUrl": "javascript:alert(1)"}),
        ],
    )
    async def test_malformed_or_hostile_payloads_never_500_or_bypass(
        self, method: str, path: str, payload: dict
    ):
        app = _authed_app()
        transport = ASGITransport(app=app, raise_app_exceptions=False)
        async with AsyncClient(transport=transport, base_url="http://test") as client:
            res = await client.request(method, path, json=payload)
        assert res.status_code in (400, 422), f"{method} {path} returned {res.status_code}: {res.text}"


class TestSchemaParityAndCssSafety:
    def test_category_save_rejects_css_injection_color(self):
        with pytest.raises(PydanticValidationError):
            CategorySave(name="Food", type="expense", color="red; } </style><script>alert(1)</script>")

        valid = CategorySave(name="Food", type="expense", color="#10B981")
        assert valid.color == "#10B981"

    def test_account_save_accepts_optional_credit_limit(self):
        acc = AccountSave(name="Visa", type="credit", balance=-50000, credit_limit=500000)
        assert acc.credit_limit == 500000


class TestConcurrencyLocksAndPoolSafety:
    @pytest.mark.asyncio
    async def test_contribute_to_goal_locks_row_for_update(self):
        from app.services.goal_service import contribute_to_goal

        uid = uuid4()
        gid = uuid4()
        goal = SimpleNamespace(id=gid, user_id=uid, current_amount=1000, target_amount=5000, status="active")
        executed_stmts = []

        session = _fake_session()

        async def _execute(stmt):
            executed_stmts.append(stmt)
            res = MagicMock()
            res.scalar_one_or_none.return_value = goal
            return res

        session.execute = _execute
        await contribute_to_goal(session, uid, gid, 500)

        select_sql = str(executed_stmts[0])
        assert "FOR UPDATE" in select_sql.upper()

    @pytest.mark.asyncio
    async def test_record_stock_transaction_locks_holding_for_update(self):
        from app.services.investment_service import record_stock_transaction

        uid = uuid4()
        pid = uuid4()
        portfolio = SimpleNamespace(id=pid, user_id=uid)
        holding = SimpleNamespace(id=uuid4(), quantity=10, avg_buy_price=10000, broker=None, notes=None)
        executed_stmts = []

        session = _fake_session()
        call_idx = 0

        async def _execute(stmt):
            nonlocal call_idx
            call_idx += 1
            executed_stmts.append(stmt)
            res = MagicMock()
            res.scalar_one_or_none.return_value = portfolio if call_idx == 1 else holding
            return res

        session.execute = _execute
        session.add = MagicMock()
        session.flush = AsyncMock()

        with patch(
            "app.services.investment_service.sharehub_service.get_stock_by_symbol",
            AsyncMock(return_value=None),
        ):
            await record_stock_transaction(
                session,
                uid,
                {"portfolio_id": pid, "symbol": "NABIL", "type": "buy", "quantity": 5, "price": 12000},
            )

        assert any("FOR UPDATE" in str(s).upper() for s in executed_stmts)

    @pytest.mark.asyncio
    async def test_budget_read_does_not_open_write_session_local(self):
        from app.services import budget_service

        assert not hasattr(budget_service, "SessionLocal")
        mock_ro_ctx = AsyncMock()
        mock_ro_sess = AsyncMock()
        mock_ro_res = MagicMock()
        mock_ro_res.all.return_value = []
        mock_ro_sess.execute = AsyncMock(return_value=mock_ro_res)
        mock_ro_ctx.__aenter__.return_value = mock_ro_sess
        with (
            patch(
                "app.services.budget_service.read_parallel",
                AsyncMock(return_value=([], None)),
            ),
            patch("app.services.budget_service.ReadonlySessionLocal", return_value=mock_ro_ctx) as ro_factory,
        ):
            budgets = await budget_service.list_budgets_with_spent(uuid4())
        assert budgets == []
        ro_factory.assert_called_once()
