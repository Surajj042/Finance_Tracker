"""Hypothesis property-based financial invariants for Python backend utilities."""

from datetime import date, timedelta

from hypothesis import given, settings
from hypothesis import strategies as st

from app.services.iou_service import (
    compute_outstanding,
    derive_iou_status,
    validate_repayment,
)
from app.utils.dates import BudgetCycleConfig, get_cycle_for
from app.utils.money import (
    calculate_budget_remaining,
    calculate_transfer_amount,
    from_minor_units,
    to_minor_units,
)
from app.utils.nepse_wac import (
    calculate_new_wac,
    calculate_realized_pnl,
    calculate_total_transaction_fees_paisa,
)


@given(minor=st.integers(min_value=-2_000_000_000, max_value=2_000_000_000))
@settings(max_examples=200)
def test_minor_major_round_trip(minor: int):
    assert to_minor_units(from_minor_units(minor)) == minor


@given(minor=st.integers(min_value=1, max_value=2_000_000_000))
@settings(max_examples=200)
def test_transfer_legs_always_net_zero(minor: int):
    major = minor / 100
    assert calculate_transfer_amount(major, "source") + calculate_transfer_amount(major, "destination") == 0


@given(
    cycle_start_day=st.integers(min_value=1, max_value=31),
    shift_friday=st.booleans(),
    day_offset=st.integers(min_value=0, max_value=365),
)
@settings(max_examples=250)
def test_cycle_partition_leap_year_2024_contiguous(
    cycle_start_day: int, shift_friday: bool, day_offset: int
):
    cfg = BudgetCycleConfig(cycle_start_day=cycle_start_day, shift_weekend_to_friday=shift_friday)
    d = date(2024, 1, 1) + timedelta(days=day_offset)
    c = get_cycle_for(d, cfg)
    assert c["start"] <= d <= c["end"]
    if d == c["end"]:
        nxt = get_cycle_for(d + timedelta(days=1), cfg)
        assert nxt["start"] == d + timedelta(days=1)


@given(
    principal=st.integers(min_value=1, max_value=10_000_000),
    paid=st.integers(min_value=0, max_value=10_000_000),
    payment=st.integers(min_value=1, max_value=10_000_000),
)
@settings(max_examples=200)
def test_iou_repayment_never_creates_negative_outstanding(principal: int, paid: int, payment: int):
    paid_clamped = min(paid, principal)
    outstanding = compute_outstanding(principal, paid_clamped)
    status = derive_iou_status(principal, paid_clamped, "open")
    if payment <= outstanding and status not in ("settled", "forgiven"):
        new_paid, new_status = validate_repayment(principal, paid_clamped, status, payment)
        assert new_paid <= principal
        assert compute_outstanding(principal, new_paid) == principal - new_paid
        assert new_status in ("partial", "settled")


@given(
    budget=st.integers(min_value=0, max_value=100_000_000),
    spent=st.integers(min_value=0, max_value=100_000_000),
)
@settings(max_examples=200)
def test_budget_remaining_invariants(budget: int, spent: int):
    res = calculate_budget_remaining(budget, spent)
    assert res["percentSpent"] >= 0
    assert res["remainingCents"] == budget - spent
    assert res["overspentCents"] == max(0, spent - budget)
    assert res["isOverBudget"] is (spent > budget)


@given(
    qty1=st.integers(min_value=1, max_value=10_000),
    p1=st.integers(min_value=100, max_value=1_000_000),
    qty2=st.integers(min_value=1, max_value=10_000),
    p2=st.integers(min_value=100, max_value=1_000_000),
)
@settings(max_examples=200)
def test_nepse_wac_bounded_between_buy_prices(qty1: int, p1: int, qty2: int, p2: int):
    wac = calculate_new_wac(qty1, p1, qty2, p2)
    assert min(p1, p2) <= wac <= max(p1, p2)
    fees = calculate_total_transaction_fees_paisa(qty2 * p2)
    pnl = calculate_realized_pnl(qty2, p2, p2, fees)
    assert pnl == -fees
