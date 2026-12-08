"""Cross-layer parity & money primitive audit tests against shared golden vectors."""

import json
import math
from datetime import datetime
from pathlib import Path

import pytest

from app.utils.dates import BudgetCycleConfig, get_cycle_for
from app.utils.jscompat import js_fixed
from app.utils.money import (
    calculate_budget_remaining,
    calculate_goal_progress,
    calculate_savings_rate,
    calculate_transaction_amount,
    calculate_transfer_amount,
    from_minor_units,
    get_currency_minor_scale,
    parse_user_amount,
    to_minor_units,
)
from app.utils.nepse_wac import (
    calculate_broker_commission_paisa,
    calculate_day_pnl,
    calculate_new_wac,
    calculate_realized_pnl,
    calculate_sebon_fee_paisa,
    calculate_total_transaction_fees_paisa,
    calculate_unrealized_pnl,
)
from app.utils.recurring import calculate_next_recurring_date

PARITY_PATH = Path(__file__).resolve().parents[3] / "tests" / "golden" / "parity-vectors.json"
PARITY = json.loads(PARITY_PATH.read_text(encoding="utf-8"))


def test_to_minor_units_parity():
    for vec in PARITY["toMinorUnits"]:
        assert to_minor_units(vec["input"]) == vec["expected"]
    assert to_minor_units(float("nan")) == 0
    assert to_minor_units(float("inf")) == 0
    assert get_currency_minor_scale("BHD") == 1000
    assert to_minor_units(1.234, "BHD") == 1234
    assert from_minor_units(1234, "BHD") == 1.234


def test_parse_user_amount_parity():
    for vec in PARITY["parseUserAmount"]:
        assert parse_user_amount(vec["input"]) == vec["expected"]


def test_parse_user_amount_matrix_edge_cases():
    assert math.isnan(parse_user_amount("1e3"))
    assert parse_user_amount("1,50") == 1.5
    assert parse_user_amount("-$200") == -200.0
    assert parse_user_amount("$-200") == -200.0
    assert parse_user_amount("1 234,56") == 1234.56
    assert parse_user_amount("1.000") == 1.0
    assert math.isnan(parse_user_amount("Infinity"))


def test_parse_user_amount_tab_separator_parity():
    assert parse_user_amount("1\t000") == 1000.0


def test_calculate_transaction_amount_transfer_sign():
    assert calculate_transaction_amount(-100, "transfer") == 10000


def test_js_fixed_negative_tie_matches_js_to_fixed():
    # DECISION-01 (1.A): symmetric half-away-from-zero
    assert js_fixed(-0.125, 2) == -0.13
    from app.utils.jscompat import js_round
    assert js_round(-10.5) == -11


def test_savings_rate_parity():
    for vec in PARITY["savingsRate"]:
        assert calculate_savings_rate(vec["income"], vec["expense"], vec["clamp"]) == vec["expected"]


def test_budget_remaining_parity():
    for vec in PARITY["budgetRemaining"]:
        assert calculate_budget_remaining(vec["budget"], vec["spent"]) == vec["expected"]


def test_goal_progress_parity():
    for vec in PARITY["goalProgress"]:
        assert calculate_goal_progress(vec["target"], vec["current"]) == vec["expected"]


def test_next_recurring_date_parity():
    for vec in PARITY["nextRecurringDate"]:
        cur = datetime.fromisoformat(vec["current"].replace("Z", "+00:00"))
        start = datetime.fromisoformat(vec["start"].replace("Z", "+00:00"))
        nxt = calculate_next_recurring_date(cur, vec["frequency"], start)
        assert nxt.strftime("%Y-%m-%dT%H:%M:%S.000Z") == vec["expected"]


def test_cycle_for_date_parity():
    for vec in PARITY["cycleForDate"]:
        cfg = BudgetCycleConfig(
            cycle_start_day=vec["cycleStartDay"],
            shift_weekend_to_friday=vec["shiftWeekendToFriday"],
        )
        c = get_cycle_for(vec["date"], cfg)
        assert c["startStr"] == vec["expectedStart"]
        assert c["endStr"] == vec["expectedEnd"]


def test_nepse_wac_parity():
    for f in PARITY["nepseWac"]["fees"]:
        if "expectedCommission" in f:
            assert calculate_broker_commission_paisa(f["amountPaisa"]) == f["expectedCommission"]
        if "expectedSebon" in f:
            assert calculate_sebon_fee_paisa(f["amountPaisa"]) == f["expectedSebon"]
        assert calculate_total_transaction_fees_paisa(f["amountPaisa"]) == f["expectedTotal"]

    for w in PARITY["nepseWac"]["newWac"]:
        assert (
            calculate_new_wac(
                w["currentQty"], w["currentWacPaisa"], w["newQty"], w["newPricePaisa"]
            )
            == w["expectedWac"]
        )

    for r in PARITY["nepseWac"]["realizedPnl"]:
        assert (
            calculate_realized_pnl(
                r["sellQty"], r["sellPricePaisa"], r["wacPaisa"], r["feesPaisa"]
            )
            == r["expectedPnl"]
        )

    for u in PARITY["nepseWac"]["unrealizedPnl"]:
        res = calculate_unrealized_pnl(u["qty"], u["wacPaisa"], u["ltpPaisa"])
        assert res.unrealized_pnl_paisa == u["expectedPnl"]
        assert res.return_percentage == u["expectedPct"]

    for d in PARITY["nepseWac"]["dayPnl"]:
        res = calculate_day_pnl(d["qty"], d["ltpPaisa"], d["prevClosePaisa"])
        assert res.day_pnl_paisa == d["expectedPnl"]
        assert res.day_return_percentage == d["expectedPct"]


def test_transfer_legs_net_zero():
    src = calculate_transfer_amount(1234.56, "source")
    dst = calculate_transfer_amount(1234.56, "destination")
    assert src == -123456
    assert dst == 123456
    assert src + dst == 0


def test_savings_rate_defaults_unclamped_decision_02():
    assert calculate_savings_rate(200000, 300000) == -50.0
    assert calculate_savings_rate(100000, 250000) == -150.0
