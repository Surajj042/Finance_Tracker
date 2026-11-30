"""Unit and service tests for custom budget cycle computation, boundary handling,
preference validation, budgets, reports, and AI period resolution."""

from datetime import date, datetime, timedelta
from types import SimpleNamespace
from unittest.mock import AsyncMock, MagicMock, patch
from uuid import uuid4

import pytest
from pydantic import ValidationError

from app.ai.chat import ChatIntent, resolve_date_range
from app.ai.reports import resolve_period
from app.models import Account, Budget, Transaction
from app.schemas.profile import ProfilePreferencesPatchIn
from app.services import budget_service, report_service
from app.utils.dates import (
    BudgetCycleConfig,
    cycle_naive_utc_bounds,
    get_current_cycle,
    get_cycle_for,
    get_previous_cycles,
    parse_budget_cycle_config,
)


class TestBudgetCycleDateMath:
    def test_day_25_cycle_boundaries_nov24_vs_nov25(self):
        cfg = BudgetCycleConfig(cycle_start_day=25, shift_weekend_to_friday=False)
        nov24 = get_cycle_for("2026-11-24", cfg)
        nov25 = get_cycle_for("2026-11-25", cfg)

        assert nov24["start"] == date(2026, 10, 25)
        assert nov24["end"] == date(2026, 11, 24)
        assert nov24["label"] == "25 Oct - 24 Nov"

        assert nov25["start"] == date(2026, 11, 25)
        assert nov25["end"] == date(2026, 12, 24)
        assert nov25["label"] == "25 Nov - 24 Dec"

    def test_year_boundary_and_february_leap_years(self):
        cfg = BudgetCycleConfig(cycle_start_day=29, shift_weekend_to_friday=False)
        # Non-leap Feb 2025 -> clamps to Feb 28
        c_jan_25 = get_cycle_for("2025-02-20", cfg)
        assert c_jan_25["start"] == date(2025, 1, 29)
        assert c_jan_25["end"] == date(2025, 2, 27)

        c_feb_25 = get_cycle_for("2025-02-28", cfg)
        assert c_feb_25["start"] == date(2025, 2, 28)
        assert c_feb_25["end"] == date(2025, 3, 28)

        # Leap Feb 2024 -> starts Feb 29
        c_feb_24 = get_cycle_for("2024-02-29", cfg)
        assert c_feb_24["start"] == date(2024, 2, 29)
        assert c_feb_24["end"] == date(2024, 3, 28)

        # Year crossing for day 25
        dec = get_cycle_for("2025-12-30", 25)
        assert dec["start"] == date(2025, 12, 25)
        assert dec["end"] == date(2026, 1, 24)
        assert dec["label"] == "25 Dec 2025 - 24 Jan 2026"

    def test_start_day_31_clamps_to_month_end_contiguously(self):
        cfg = BudgetCycleConfig(cycle_start_day=31, shift_weekend_to_friday=False)
        cycles = get_previous_cycles(6, cfg, "2026-06-30")
        assert len(cycles) == 6
        for idx in range(len(cycles) - 1):
            assert cycles[idx]["end"] + timedelta(days=1) == cycles[idx + 1]["start"]
        # April 2026 has 30 days -> April cycle starts Apr 30
        apr = next(c for c in cycles if c["anchorMonth"] == 4)
        assert apr["start"] == date(2026, 4, 30)
        assert apr["end"] == date(2026, 5, 30)

    def test_weekend_shift_to_friday(self):
        cfg = BudgetCycleConfig(cycle_start_day=25, shift_weekend_to_friday=True)
        # 2026-10-25 is Sunday -> Fri 2026-10-23
        c_oct = get_cycle_for("2026-10-24", cfg)
        assert c_oct["start"] == date(2026, 10, 23)
        assert c_oct["end"] == date(2026, 11, 24)

        # 2026-10-22 still belongs to Sep cycle ending Oct 22
        c_sep = get_cycle_for("2026-10-22", cfg)
        assert c_sep["end"] == date(2026, 10, 22)

    def test_naive_utc_bounds_cover_full_last_day(self):
        cfg = parse_budget_cycle_config({"budgetCycle": {"cycleStartDay": 25}})
        cycle = get_cycle_for("2026-11-24", cfg)
        s_dt, e_dt = cycle_naive_utc_bounds(cycle)
        assert s_dt == datetime(2026, 10, 25, 0, 0, 0, 0)
        assert e_dt == datetime(2026, 11, 24, 23, 59, 59, 999999)


class TestBudgetCyclePreferencesAndAI:
    def test_profile_preferences_validates_budget_cycle(self):
        parsed = ProfilePreferencesPatchIn.model_validate(
            {"preferences": {"budgetCycle": {"cycleStartDay": 25, "shiftWeekendToFriday": True}}}
        )
        assert parsed.preferences["budgetCycle"] == {
            "cycleStartDay": 25,
            "shiftWeekendToFriday": True,
        }

        with pytest.raises(ValidationError):
            ProfilePreferencesPatchIn.model_validate(
                {"preferences": {"budgetCycle": {"cycleStartDay": 0}}}
            )
        with pytest.raises(ValidationError):
            ProfilePreferencesPatchIn.model_validate(
                {"preferences": {"budgetCycle": {"cycleStartDay": 32}}}
            )

    def test_ai_resolve_period_and_chat_respect_custom_cycle(self):
        cfg = BudgetCycleConfig(cycle_start_day=25, shift_weekend_to_friday=False)
        start, end = resolve_period("monthly", None, None, budget_cycle=cfg)
        assert start.day == 25
        assert end.day == 24
        assert end < get_current_cycle(cfg)["start"]

        intent = ChatIntent(
            query_type="aggregate",
            aggregation="sum",
            target="expense",
            period_hint="last_month",
        )
        chat_start, chat_end = resolve_date_range(intent, budget_cycle=cfg)
        assert chat_start == start
        assert chat_end == end


@pytest.mark.asyncio
async def test_report_service_uses_custom_cycle_buckets():
    user_id = uuid4()
    now = datetime.now()
    cfg = BudgetCycleConfig(cycle_start_day=25, shift_weekend_to_friday=False)
    cur_cycle = get_current_cycle(cfg, now.date())
    prev_cycle = get_previous_cycles(2, cfg, now.date())[0]

    account = Account(
        id=uuid4(),
        user_id=user_id,
        name="Checking",
        balance=500000,
        is_archived=False,
    )
    # Tx on last day of previous cycle + tx on first day of current cycle
    tx_prev = Transaction(
        id=uuid4(),
        user_id=user_id,
        amount=-10000,
        type="expense",
        date=datetime(prev_cycle["end"].year, prev_cycle["end"].month, prev_cycle["end"].day, 12, 0),
        category_id=None,
        transfer_group_id=None,
    )
    tx_curr = Transaction(
        id=uuid4(),
        user_id=user_id,
        amount=-25000,
        type="expense",
        date=datetime(cur_cycle["start"].year, cur_cycle["start"].month, cur_cycle["start"].day, 12, 0),
        category_id=None,
        transfer_group_id=None,
    )

    async def mock_read_parallel(tasks):
        return [
            [account],
            [tx_prev, tx_curr],
            [],
            {"budgetCycle": {"cycleStartDay": 25, "shiftWeekendToFriday": False}},
        ]

    with patch("app.services.report_service.read_parallel", side_effect=mock_read_parallel):
        report = await report_service.get_report(user_id)

    assert report["isCustomCycle"] is True
    assert report["cycleStartDay"] == 25
    assert report["yearlyData"][-2]["expense"] == 100.0
    assert report["yearlyData"][-1]["expense"] == 250.0


@pytest.mark.asyncio
async def test_budget_service_uses_profile_cycle_bounds():
    user_id = uuid4()
    cat_id = uuid4()
    budget = Budget(
        id=uuid4(),
        user_id=user_id,
        category_id=cat_id,
        amount=100000,
        period="monthly",
        created_at=datetime.now(),
        updated_at=datetime.now(),
    )

    captured_params = {}

    async def mock_read_parallel(tasks):
        return [
            [budget],
            {"budgetCycle": {"cycleStartDay": 25, "shiftWeekendToFriday": False}},
        ]

    mock_session = MagicMock()

    async def mock_execute(stmt):
        compiled = stmt.compile()
        captured_params.update(compiled.params)
        res = MagicMock()
        res.all.return_value = [SimpleNamespace(category_id=cat_id, spent=4200)]
        return res

    mock_session.execute = AsyncMock(side_effect=mock_execute)
    mock_session.__aenter__ = AsyncMock(return_value=mock_session)
    mock_session.__aexit__ = AsyncMock(return_value=False)

    with (
        patch("app.services.budget_service.read_parallel", side_effect=mock_read_parallel),
        patch("app.services.budget_service.ReadonlySessionLocal", return_value=mock_session),
    ):
        rows = await budget_service.list_budgets_with_spent(user_id)

    assert len(rows) == 1
    assert rows[0].spent == 4200
    date_params = sorted(v for v in captured_params.values() if isinstance(v, datetime))
    assert date_params[0].day == 25
    assert date_params[1].day == 24
