"""Pure-function tests for the AI copilot and market normalization services
(no DB / network required)."""

from uuid import uuid4

import pytest

from app.services.ai_service import parse_natural_language_query
from app.services.market import sharehub_service


class TestNaturalLanguageQuery:
    def test_nepse_navigation(self):
        result = parse_natural_language_query("how is nepse doing")
        assert result["actionType"] == "navigate"
        assert result["targetUrl"] == "/dashboard/investments"

    def test_budget_navigation(self):
        result = parse_natural_language_query("check my budget envelope")
        assert result["targetUrl"] == "/dashboard/budgets"

    def test_goal_navigation(self):
        result = parse_natural_language_query("savings target progress")
        assert result["targetUrl"] == "/dashboard/goals"

    def test_default_transaction_filter(self):
        result = parse_natural_language_query("coffee shop spending")
        assert result["actionType"] == "filter"
        assert "/dashboard/transactions?q=" in result["targetUrl"]


class TestShareHubNormalization:
    def test_market_hours_npt(self):
        from datetime import datetime

        npt = sharehub_service._NPT
        # Thursday 12:00 NPT (constructed in NPT) = open
        open_time = datetime(2026, 11, 19, 12, 0, tzinfo=npt)
        assert sharehub_service.is_nepse_market_open(open_time) is True
        # Saturday (weekend in Nepal) = closed
        sat = datetime(2026, 11, 21, 12, 0, tzinfo=npt)
        assert sharehub_service.is_nepse_market_open(sat) is False
        # Thursday 10:00 NPT (before open) = closed
        early = datetime(2026, 11, 19, 10, 0, tzinfo=npt)
        assert sharehub_service.is_nepse_market_open(early) is False

    def test_normalize_public_home_payload(self):
        raw = {
            "marketStatus": {"status": "OPEN", "nepseIndex": "2700.5", "pointChange": "15.2",
                             "percentageChange": "0.57"},
            "topGainers": [{"symbol": "NABIL", "lastTradedPrice": "585", "change": "6.5"}],
            "topLosers": [{"symbol": "SHIVM", "lastTradedPrice": "520", "change": "-8.5"}],
            "liveCompanyData": [
                {"symbol": "NABIL", "lastTradedPrice": "585", "change": "6.5",
                 "previousClose": "578.5", "name": "Nabil Bank Limited"},
            ],
            "marketSummary": [{"name": "Total Turnover", "value": "123456789"}],
            "stockSummary": {"advanced": 100, "declined": 60, "unchanged": 8},
        }
        data = sharehub_service._normalize_home_page_data(raw)
        assert data["marketStatus"]["status"] == "OPEN"
        assert data["marketStatus"]["nepseIndex"] == 2700.5
        assert data["summary"]["turnover"] == 123456789
        assert data["summary"]["advancers"] == 100
        assert data["gainers"][0]["symbol"] == "NABIL"
        assert data["gainers"][0]["ltp"] == 585
        assert data["gainers"][0]["logoUrl"].endswith("/NABIL.png")

    def test_percent_change_derivation(self):
        raw = {
            "topGainers": [{"symbol": "X", "lastTradedPrice": "110", "previousClose": "100"}],
        }
        # No change fields -> derived from ltp vs previousClose
        data = sharehub_service._normalize_home_page_data(raw)
        assert data["gainers"][0]["percentageChange"] == 10.0

    def test_seed_fallback_shape(self):
        data = sharehub_service._seed_fallback()
        assert len(data["allStocks"]) == 14
        assert len(data["subIndices"]) == 9
        assert data["marketStatus"]["status"] in ("OPEN", "CLOSED")


class TestTransactionSaveValidation:
    def test_transaction_save_accepts_optional_or_omitted_merchant(self):
        from uuid import uuid4

        from app.schemas.ledger import TransactionSave

        # Omitted merchant defaults to None
        payload = {
            "amount": 50000,
            "type": "expense",
            "account_id": uuid4(),
            "date": "2026-11-24",
        }
        tx = TransactionSave(**payload)
        assert tx.merchant is None

        # None explicitly provided
        tx_none = TransactionSave(**payload, merchant=None)
        assert tx_none.merchant is None

        # String merchant
        tx_str = TransactionSave(**payload, merchant="Supermarket")
        assert tx_str.merchant == "Supermarket"


class TestGoalAndBudgetPlanningValidation:
    def test_savings_goal_out_camel_case_serialization(self):
        from datetime import datetime
        from uuid import uuid4

        from app.routers.planning import SavingsGoalOut

        gid = uuid4()
        uid = uuid4()
        now = datetime(2026, 11, 24, 12, 0, 0)
        goal = SavingsGoalOut(
            id=gid,
            user_id=uid,
            category_id=None,
            name="Emergency Fund",
            target_amount=10000000,
            current_amount=2500000,
            deadline=now,
            status="active",
            created_at=now,
            updated_at=now,
        )
        dumped = goal.model_dump(by_alias=True)
        assert dumped["targetAmount"] == 10000000
        assert dumped["currentAmount"] == 2500000
        assert dumped["userId"] == uid
        assert dumped["createdAt"] == now

    def test_goal_date_and_uuid_parsing(self):
        from uuid import UUID, uuid4

        from app.utils.dates import parse_date_input
        from app.utils.naive import to_naive_utc

        raw_deadline = "2026-12-31"
        deadline = to_naive_utc(parse_date_input(raw_deadline))
        assert deadline.year == 2026
        assert deadline.month == 12
        assert deadline.day == 31

        cat_id_str = str(uuid4())
        parsed_uuid = UUID(cat_id_str)
        assert isinstance(parsed_uuid, UUID)

    @pytest.mark.asyncio
    async def test_budget_validation_missing_category(self):
        from unittest.mock import AsyncMock

        import pytest

        from app.core.errors import ValidationError
        from app.services.budget_service import save_budget

        mock_session = AsyncMock()
        with pytest.raises(ValidationError, match="Category is required"):
            await save_budget(mock_session, uuid4(), {"amount": 1000})

    @pytest.mark.asyncio
    async def test_goal_validation_positive_target(self):
        from unittest.mock import AsyncMock

        import pytest

        from app.core.errors import ValidationError
        from app.services.goal_service import contribute_to_goal

        mock_session = AsyncMock()
        with pytest.raises(ValidationError, match="positive number"):
            await contribute_to_goal(mock_session, uuid4(), uuid4(), 0)


class TestCategoryDefaultsAndTransferValidation:
    def test_default_categories_cover_all_required_types(self):
        from app.services.category_service import (
            DEFAULT_CATEGORIES,
            REQUIRED_CATEGORY_TYPES,
            _missing_default_categories,
        )

        types_present = {c["type"] for c in DEFAULT_CATEGORIES}
        for req_type in REQUIRED_CATEGORY_TYPES:
            assert req_type in types_present

        missing_for_legacy = _missing_default_categories({"income", "expense"})
        assert [c["type"] for c in missing_for_legacy] == ["transfer"]

    def test_category_save_accepts_transfer_and_transfer_save_accepts_category(self):
        from pydantic import ValidationError as PydanticValidationError

        from app.schemas.ledger import CategorySave, TransferSave

        cat = CategorySave(name="Account Transfer", type="transfer")
        assert cat.type == "transfer"

        with pytest.raises(PydanticValidationError):
            CategorySave(name="Invalid", type="other")

        cat_id = uuid4()
        transfer = TransferSave(
            amount=1000,
            source_account_id=uuid4(),
            destination_account_id=uuid4(),
            category_id=cat_id,
            date="2026-11-26",
        )
        assert transfer.category_id == cat_id

    @pytest.mark.asyncio
    async def test_delete_last_category_of_type_is_blocked(self):
        from types import SimpleNamespace
        from unittest.mock import AsyncMock, MagicMock

        from app.core.errors import ValidationError
        from app.services.category_service import delete_category

        cat = SimpleNamespace(id=uuid4(), type="transfer")
        first_res = MagicMock()
        first_res.scalar_one_or_none.return_value = cat
        count_res = MagicMock()
        count_res.scalar_one.return_value = 1

        session = MagicMock()
        session.begin.return_value.__aenter__ = AsyncMock(return_value=None)
        session.begin.return_value.__aexit__ = AsyncMock(return_value=False)
        session.execute = AsyncMock(side_effect=[first_res, count_res])

        with pytest.raises(ValidationError, match="At least one transfer category is required"):
            await delete_category(session, uuid4(), cat.id)

