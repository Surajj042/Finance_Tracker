"""Phase 2: Deep boundary, encoding, timezone, precision, state, and crypto unit tests."""

import base64
from datetime import UTC, date, datetime, timedelta
from unittest.mock import AsyncMock, MagicMock, patch
from uuid import uuid4

import httpx
import pytest
from cryptography.exceptions import InvalidTag

from app.ai import forecasting, ocr
from app.core.cache import TTLCache
from app.core.errors import ServiceUnavailableError, ValidationError
from app.schemas.ai import ReceiptExtraction
from app.schemas.ious import IouOut
from app.services import ai_service, cron_service, plaid_service
from app.utils.csv_sanitize import escape_csv_field, parse_csv
from app.utils.dates import BudgetCycleConfig, get_cycle_for, normalize_cycle_start_day
from app.utils.money import MAX_AMOUNT, from_minor_units, parse_user_amount, to_minor_units
from app.utils.nepse_wac import (
    DP_FEE_PAISA,
    calculate_broker_commission_paisa,
    calculate_day_pnl,
    calculate_holding_after_sell,
    calculate_new_wac,
    calculate_realized_pnl,
    calculate_total_transaction_fees_paisa,
    calculate_unrealized_pnl,
)
from app.utils.recurring import calculate_next_recurring_date


class TestMoneyAndCsvBoundaries:
    @pytest.mark.parametrize(
        ("val", "expected"),
        [
            (0.0, 0),
            (-0.0, 0),
            (0.01, 1),
            (-0.01, -1),
            (1.005, 101),
            (19.99, 1999),
            (float("nan"), 0),
            (float("inf"), 0),
            (float("-inf"), 0),
            (20_000_000.0, MAX_AMOUNT),
        ],
    )
    def test_to_minor_units_boundaries(self, val: float, expected: int):
        assert to_minor_units(val) == expected
        assert from_minor_units(expected) == expected / 100

    def test_parse_user_amount_encodings_and_adversarial(self):
        assert parse_user_amount(None) == 0
        assert parse_user_amount("") == 0
        assert parse_user_amount("   \t\n  ") == 0
        assert parse_user_amount("Rs. 12,34,567.89") == 1234567.89
        assert parse_user_amount("1.234,56") == 1234.56
        assert parse_user_amount("€ 99,50") == 99.5
        assert parse_user_amount("CA$1 234.50") == 1234.5
        assert str(parse_user_amount("مرحبا 🍕")) == "nan"
        assert str(parse_user_amount("'; DROP TABLE transactions;--")) == "nan"

    def test_csv_injection_unicode_rtl_and_quotes(self):
        for payload in ("=CMD|'/C calc'!A0", "+1+1", "-2+3", "@SUM(1,1)", "\t=1", "\r=1"):
            escaped = escape_csv_field(payload)
            assert escaped.startswith('"\''), f"Failed to neutralize {payload!r}: {escaped!r}"

        rtl_emoji = 'مقهى ☕ "VIP", line'
        roundtrip = parse_csv(f'{escape_csv_field(rtl_emoji)},100\r\n\r\n  ,  \n')
        assert roundtrip == [[rtl_emoji, "100"]]


class TestDateCycleAndRecurringBoundaries:
    def test_cycle_leap_year_month_end_and_weekend_shift(self):
        assert normalize_cycle_start_day(0) == 1
        assert normalize_cycle_start_day(-9) == 1
        assert normalize_cycle_start_day(99) == 31
        assert normalize_cycle_start_day("bad") == 1

        # Day 31 clamped to Feb 29 in leap year 2024 and Feb 28 in 2025
        c_leap = get_cycle_for("2024-02-29", BudgetCycleConfig(cycle_start_day=31))
        assert c_leap["startStr"] == "2024-02-29"
        c_nonleap = get_cycle_for("2025-02-28", BudgetCycleConfig(cycle_start_day=31))
        assert c_nonleap["startStr"] == "2025-02-28"

        # 2025-02-01 is Saturday; shifting weekend to Friday crosses back into Jan 31!
        c_shift = get_cycle_for(
            "2025-01-31",
            BudgetCycleConfig(cycle_start_day=1, shift_weekend_to_friday=True),
        )
        assert c_shift["startStr"] == "2025-01-31"

    def test_recurring_leap_day_and_anchor_preservation(self):
        jan31 = datetime(2024, 1, 31, 9, 30, tzinfo=UTC)
        feb_leap = calculate_next_recurring_date(jan31, "monthly", jan31)
        assert feb_leap == datetime(2024, 2, 29, 9, 30, tzinfo=UTC)
        mar = calculate_next_recurring_date(feb_leap, "monthly", jan31)
        assert mar == datetime(2024, 3, 31, 9, 30, tzinfo=UTC)

        feb29_start = datetime(2024, 2, 29, 8, 0, tzinfo=UTC)
        next_yr = calculate_next_recurring_date(feb29_start, "yearly", feb29_start)
        assert next_yr == datetime(2025, 2, 28, 8, 0, tzinfo=UTC)
        assert calculate_next_recurring_date(jan31, "unknown", jan31) == jan31


class TestNepseWacAndCacheBoundaries:
    def test_slab_boundaries_and_zero_guards(self):
        assert calculate_broker_commission_paisa(0) == 0
        assert calculate_total_transaction_fees_paisa(-100) == 0
        # Boundary Rs 50,000 = 5_000_000 paisa (0.40%) vs 5_000_001 (0.37%)
        assert calculate_broker_commission_paisa(5_000_000) == 20_000
        assert calculate_broker_commission_paisa(5_000_100) == 18_500
        assert calculate_total_transaction_fees_paisa(5_000_000) > DP_FEE_PAISA

        assert calculate_new_wac(0, 0, 10, 50_000) == 50_000
        assert calculate_new_wac(10, 50_000, 0, 99_000) == 50_000
        assert calculate_realized_pnl(0, 60_000, 50_000, 100) == 0
        sold_all = calculate_holding_after_sell(10, 50_000, 10)
        assert sold_all.remaining_qty == 0 and sold_all.wac_paisa == 0
        assert calculate_unrealized_pnl(0, 50_000, 60_000).unrealized_pnl_paisa == 0
        assert calculate_day_pnl(10, 55_000, 0).day_pnl_paisa == 0

    def test_ttl_cache_expiry_and_eviction(self):
        cache = TTLCache(maxsize=2)
        cache.set("a", 1, ttl_seconds=60)
        cache.set("b", 2, ttl_seconds=-1)  # already expired
        assert cache.get("b") is None
        cache.set("b", 2, ttl_seconds=60)
        cache.set("c", 3, ttl_seconds=60)  # evicts oldest "a"
        assert cache.get("a") is None
        assert cache.get("c") == 3
        cache.invalidate_prefix("c")
        assert cache.get("c") is None


class TestPlaidCryptoAndHttpFailureModes:
    def test_encrypt_decrypt_roundtrip_and_tamper(self, monkeypatch):
        key_b64 = base64.b64encode(b"0123456789abcdef0123456789abcdef").decode()
        monkeypatch.setattr(plaid_service.settings, "plaid_token_encryption_key", key_b64)

        token = plaid_service.encrypt_token("access-sandbox-secret-123")
        assert token.startswith("v1:")
        assert plaid_service.decrypt_token(token) == "access-sandbox-secret-123"

        parts = token.split(":")
        tampered = ":".join([parts[0], parts[1], parts[2], base64.b64encode(b"tampered").decode()])
        with pytest.raises(InvalidTag):
            plaid_service.decrypt_token(tampered)

        with pytest.raises(ValidationError):
            plaid_service.decrypt_token("bad-format")

        monkeypatch.setattr(plaid_service.settings, "plaid_token_encryption_key", "c2hvcnQ=")
        with pytest.raises(ValidationError, match="32 bytes"):
            plaid_service.encrypt_token("x")

    @pytest.mark.asyncio
    @pytest.mark.parametrize("status_code", [429, 500])
    async def test_plaid_post_handles_upstream_failures(self, monkeypatch, status_code: int):
        monkeypatch.setattr(plaid_service.settings, "plaid_client_id", "cid")
        monkeypatch.setattr(plaid_service.settings, "plaid_secret", "sec")

        def handler(_request: httpx.Request):
            return httpx.Response(status_code, json={"error_message": f"upstream {status_code}"})

        mock_client = httpx.AsyncClient(transport=httpx.MockTransport(handler))
        with patch("app.services.plaid_service.httpx.AsyncClient", return_value=mock_client):
            with pytest.raises(ServiceUnavailableError, match=f"upstream {status_code}"):
                await plaid_service.create_link_token(str(uuid4()))


class TestAiUtilitiesAndSchemaRegression:
    def test_iou_out_date_types_not_shadowed(self):
        now = datetime.now(UTC)
        iou = IouOut(
            id=uuid4(),
            user_id=uuid4(),
            person_id=uuid4(),
            direction="lent",
            principal_minor=1000,
            currency="USD",
            date=now,
            due_date=date(2026, 12, 1),
            status="open",
            snoozed_until=date(2026, 11, 30),
            created_at=now,
            updated_at=now,
            person={
                "id": uuid4(),
                "user_id": uuid4(),
                "name": "Alice",
                "avatar_color": "#5B8CFF",
                "created_at": now,
                "updated_at": now,
            },
        )
        assert iou.due_date == date(2026, 12, 1)
        assert iou.snoozed_until == date(2026, 11, 30)

    def test_ai_forecast_and_anomaly_handle_naive_orm_datetimes(self):
        # ORM Transaction.date is naive UTC; integrations.py /ai/copilot passes it directly!
        now_naive = datetime.now(UTC).replace(tzinfo=None)
        txns = [
            {"id": "1", "merchant": "Coffee", "amount": -5000, "date": now_naive, "type": "expense"},
            {
                "id": "2",
                "merchant": "Coffee",
                "amount": -5000,
                "date": now_naive - timedelta(hours=1),
                "type": "expense",
            },
            {
                "id": "3",
                "merchant": "Salary",
                "amount": 50000,
                "date": now_naive.isoformat() + "Z",
                "type": "income",
            },
        ]
        fc = ai_service.forecast_cash_flow(txns, 100_000)
        assert fc["projectedExpenseCents"] == 10_000
        assert fc["projectedIncomeCents"] == 50_000

        anoms = ai_service.detect_spending_anomalies(txns)
        assert any(a["anomalyType"] == "duplicate_subscription" for a in anoms)

    @pytest.mark.asyncio
    async def test_cron_log_execution_handles_retry_conflict_idempotently(self):
        session = AsyncMock()
        begin_cm = AsyncMock()
        begin_cm.__aenter__ = AsyncMock(return_value=None)
        begin_cm.__aexit__ = AsyncMock(return_value=False)
        session.begin = MagicMock(return_value=begin_cm)

        locked = MagicMock(
            id=uuid4(),
            user_id=uuid4(),
            account_id=uuid4(),
            category_id=None,
            amount=-1000,
            type="expense",
            merchant="Netflix",
            notes=None,
            frequency="monthly",
            next_date=datetime(2026, 11, 1, 12, 0),
            start_date=datetime(2026, 10, 1, 12, 0),
            end_date=None,
        )
        res = MagicMock()
        res.scalar_one_or_none.return_value = locked
        session.execute = AsyncMock(return_value=res)
        session.add = MagicMock()

        mock_exec = AsyncMock()
        session.execute = mock_exec
        await cron_service._log_execution(
            session, locked.id, "success", None, locked.next_date, ignore_conflicts=False
        )
        compiled_sql = str(mock_exec.call_args.args[0])
        assert "ON CONFLICT" in compiled_sql.upper()
        assert "DO UPDATE" in compiled_sql.upper()

    def test_forecasting_and_ocr_guards(self):
        assert forecasting.forecast_next_month([]) == (0.0, "insufficient-history")
        assert forecasting.forecast_next_month([1000, 2000])[1] == "simple-avg"
        assert forecasting.forecast_next_month([1000, 2000, 3000])[1] == "weighted-avg"
        val, method = forecasting.forecast_next_month([5000, 4000, 3000, 2000, 1000, 100])
        assert val >= 0.0 and method == "trend+weighted-avg"
        months = {"2026-01": 100, "2026-02": 100, "2026-03": 100, "2026-04": 200, "2026-05": 200, "2026-06": 200}
        assert forecasting._trend_label(months) == "up"

        with pytest.raises(ValidationError, match="Could not read PDF"):
            ocr._pdf_text(b"not-a-pdf")

    @pytest.mark.asyncio
    async def test_ocr_rejects_non_receipt_and_oversized_totals(self):
        sess = AsyncMock()
        with (
            patch("app.ai.ocr.load_categories", AsyncMock(return_value=[])),
            patch(
                "app.ai.ocr._extract",
                AsyncMock(return_value=ReceiptExtraction(is_receipt=False, total_amount=None)),
            ),
        ):
            with pytest.raises(ValidationError, match="Could not detect"):
                await ocr.scan_receipt(sess, uuid4(), "image/png", b"img")

        with (
            patch("app.ai.ocr.load_categories", AsyncMock(return_value=[])),
            patch(
                "app.ai.ocr._extract",
                AsyncMock(return_value=ReceiptExtraction(is_receipt=True, total_amount=999_999_999.0)),
            ),
        ):
            with pytest.raises(ValidationError, match="allowed amount range"):
                await ocr.scan_receipt(sess, uuid4(), "image/png", b"img")
