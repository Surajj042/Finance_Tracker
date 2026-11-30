"""Targeted unit tests for auth JWKS fallback, AI pure logic, reporting, forecasting, and Plaid."""

from __future__ import annotations

from datetime import UTC, datetime, timedelta
from unittest.mock import AsyncMock, MagicMock, patch
from uuid import uuid4

import httpx
import jwt
import pytest
from cryptography.hazmat.primitives.asymmetric import ec
from jwt import InvalidTokenError, PyJWK, PyJWKClientError

from app.ai import anomaly, chat, forecasting, reports
from app.core import security
from app.core.errors import ValidationError
from app.schemas.ai import ChatIntent
from app.services import plaid_service
from app.utils.dates import BudgetCycleConfig


class TestSecurityAsymmetricAndJwks:
    def test_es256_valid_and_kidless_single_jwk_fallback(self):
        priv = ec.generate_private_key(ec.SECP256R1())
        pub = priv.public_key()
        jwk_obj = PyJWK.from_json(
            jwt.algorithms.ECAlgorithm.to_jwk(pub, as_dict=False)  # type: ignore[arg-type]
        )

        now = datetime.now(UTC)
        token = jwt.encode(
            {
                "sub": "es-user-1",
                "email": "es@example.com",
                "aud": security.settings.supabase_audience,
                "exp": int((now + timedelta(minutes=10)).timestamp()),
            },
            priv,
            algorithm="ES256",
        )

        mock_jwk_set = MagicMock()
        mock_jwk_set.keys = [jwk_obj]
        with (
            patch.object(
                security._jwks_client,
                "get_signing_key_from_jwt",
                side_effect=PyJWKClientError("no kid in token"),
            ),
            patch.object(
                security._jwks_client,
                "get_jwk_set",
                return_value=mock_jwk_set,
            ),
        ):
            user = security.verify_supabase_token(token)
            assert user.id == "es-user-1"
            assert user.email == "es@example.com"

        # Multiple keys in JWKS without kid -> must still fail closed with InvalidTokenError
        mock_jwk_set_multi = MagicMock()
        mock_jwk_set_multi.keys = [jwk_obj, jwk_obj]
        with (
            patch.object(
                security._jwks_client,
                "get_signing_key_from_jwt",
                side_effect=PyJWKClientError("no kid"),
            ),
            patch.object(
                security._jwks_client,
                "get_jwk_set",
                return_value=mock_jwk_set_multi,
            ),
            pytest.raises(InvalidTokenError),
        ):
            security.verify_supabase_token(token)


class TestAiPurePipelines:
    def test_anomaly_detectors_outlier_spike_and_duplicate(self):
        cat_id = uuid4()
        now = datetime.now(UTC).replace(tzinfo=None)
        txns = [
            {
                "id": uuid4(),
                "merchant": "Grocery",
                "amount": 1000 + i * 20,
                "category_id": cat_id,
                "date": now - timedelta(days=30 - i),
                "type": "expense",
            }
            for i in range(8)
        ]
        # Huge outlier
        txns.append(
            {
                "id": uuid4(),
                "merchant": "Luxury Watch",
                "amount": 500_000,
                "category_id": cat_id,
                "date": now - timedelta(hours=12),
                "type": "expense",
            }
        )
        outliers = anomaly.detect_amount_outliers(txns)
        assert any(o["anomaly_type"] == "amount_outlier" and o["amount"] == 500_000 for o in outliers)

        # Frequency spike: >=4 recent events vs low weekly baseline
        spike_txns = [
            {
                "id": uuid4(),
                "merchant": "Ride",
                "amount": 500,
                "category_id": cat_id,
                "date": now - timedelta(days=40),
                "type": "expense",
            }
        ] + [
            {
                "id": uuid4(),
                "merchant": "Ride",
                "amount": 500,
                "category_id": cat_id,
                "date": now - timedelta(hours=i + 1),
                "type": "expense",
            }
            for i in range(5)
        ]
        spikes = anomaly.detect_frequency_spikes(spike_txns)
        assert len(spikes) >= 1

        # Duplicate charge within 24h
        dups = anomaly.detect_duplicate_charges(
            [
                {
                    "id": uuid4(),
                    "merchant": "Cafe",
                    "amount": 450,
                    "category_id": cat_id,
                    "date": now - timedelta(hours=3),
                    "type": "expense",
                },
                {
                    "id": uuid4(),
                    "merchant": "Cafe",
                    "amount": 450,
                    "category_id": cat_id,
                    "date": now - timedelta(hours=1),
                    "type": "expense",
                },
            ]
        )
        assert len(dups) == 1

    def test_reports_resolve_period_markdown_and_pdf(self):
        s_m, e_m = reports.resolve_period("monthly", None, None)
        assert s_m <= e_m

        custom_cycle = BudgetCycleConfig(cycle_start_day=15)
        s_mc, e_mc = reports.resolve_period("monthly", None, None, custom_cycle)
        assert s_mc <= e_mc

        s_q, e_q = reports.resolve_period("quarterly", None, None)
        assert s_q < e_q

        s_c, e_c = reports.resolve_period("custom", "2026-01-01", "2026-01-31")
        assert (s_c.isoformat(), e_c.isoformat()) == ("2026-01-01", "2026-01-31")
        ps, pe = reports._previous_period(s_c, e_c)
        assert (pe - ps).days == 30

        with pytest.raises(ValidationError):
            reports.resolve_period("custom", "2026-02-01", "2026-01-01")
        with pytest.raises(ValidationError):
            reports.resolve_period("weekly", None, None)

        metrics = {
            "periodStart": s_c.isoformat(),
            "periodEnd": e_c.isoformat(),
            "totalIncome": 500_000,
            "totalExpenses": 300_000,
            "netSavings": 200_000,
            "savingsRate": 40.0,
            "momIncomeChangePct": 5.0,
            "momExpenseChangePct": -2.0,
            "topCategories": [{"name": "Groceries", "amount": 100_000, "share": 33.3}],
            "topMerchants": [{"name": "Market", "amount": 100_000, "count": 4}],
            "transactionCount": 12,
        }
        sec = reports._fallback_sections(metrics, "USD")
        md = reports.compose_markdown(sec, metrics, "USD")
        assert "Groceries" in md
        pdf_bytes = reports.report_to_pdf("January Report", md)
        assert pdf_bytes.startswith(b"%PDF")

    def test_chat_date_ranges_and_forecasting_helpers(self):
        for hint in ("this_month", "last_month", "last_30_days", "last_90_days", "this_year", "last_year"):
            assert chat.resolve_date_range(ChatIntent(query_type="aggregate", period_hint=hint)) != (None, None)
        assert chat.resolve_date_range(ChatIntent(query_type="aggregate", period_hint="all")) == (None, None)
        assert forecasting._next_month_key(datetime(2026, 12, 1)) == "2027-01"
        assert forecasting._linear_trend([100.0, 200.0, 300.0]) > 200.0


class TestPlaidHelpers:
    @pytest.mark.asyncio
    async def test_plaid_mapping_and_http_wrappers(self):
        assert plaid_service.map_plaid_account_type("depository", "checking") == "checking"
        assert plaid_service.map_plaid_account_type("depository", "savings") == "savings"
        assert plaid_service.map_plaid_account_type("credit", "credit card") == "credit"
        assert plaid_service.map_plaid_account_type("investment", "401k") == "investment"
        assert plaid_service.map_plaid_account_type("loan", "student") == "cash"
        assert plaid_service.map_plaid_account_type("other", None) == "cash"

        uid = uuid4()
        acc_id = uuid4()
        tx = plaid_service.map_plaid_transaction_to_ledger(
            uid,
            acc_id,
            {
                "transaction_id": "ptx-1",
                "amount": 25.50,  # Plaid positive = outflow
                "date": "2026-11-28",
                "merchant_name": "Roastery",
                "name": "ROASTERY COFFEE",
                "pending": False,
            },
        )
        assert tx["amount"] == -2550
        assert tx["type"] == "expense"

        mock_resp = httpx.Response(
            200,
            json={"link_token": "link-sandbox-123"},
            request=httpx.Request("POST", "https://sandbox.plaid.com/link/token/create"),
        )
        with (
            patch.object(plaid_service.settings, "plaid_client_id", "cid"),
            patch.object(plaid_service.settings, "plaid_secret", "sec"),
            patch("app.services.plaid_service.httpx.AsyncClient") as mock_cli,
        ):
            cli_inst = AsyncMock()
            cli_inst.post = AsyncMock(return_value=mock_resp)
            mock_cli.return_value.__aenter__ = AsyncMock(return_value=cli_inst)
            mock_cli.return_value.__aexit__ = AsyncMock(return_value=False)
            link = await plaid_service.create_link_token(str(uid))
            assert link["linkToken"] == "link-sandbox-123"
