"""Parity tests for the minor-unit money engine (mirror of src/lib/financial.test.ts)."""

import math

from app.utils.money import (
    calculate_budget_remaining,
    calculate_goal_progress,
    calculate_savings_rate,
    calculate_transaction_amount,
    calculate_transfer_amount,
    from_minor_units,
    parse_user_amount,
    to_minor_units,
)


class TestMinorUnitMath:
    def test_to_minor_units_avoids_floating_point_errors(self):
        assert to_minor_units(10.99) == 1099
        assert to_minor_units(0.1) == 10
        assert to_minor_units(0.2) == 20
        assert to_minor_units(0.1 + 0.2) == 30  # raw IEEE 754: 0.30000000000000004
        assert to_minor_units(19.99) == 1999
        # Epsilon precision: 1.005 * 100 is 100.49999... in raw IEEE 754
        assert to_minor_units(1.005) == 101
        assert to_minor_units(1.004) == 100
        assert to_minor_units(-1.005) == -101
        assert to_minor_units(0) == 0

    def test_to_minor_units_rejects_non_finite(self):
        assert to_minor_units(float("nan")) == 0
        assert to_minor_units(float("inf")) == 0
        assert to_minor_units(float("-inf")) == 0

    def test_from_minor_units(self):
        assert from_minor_units(1099) == 10.99
        assert from_minor_units(30) == 0.3
        assert from_minor_units(0) == 0
        assert from_minor_units(-500) == -5.0

    def test_transaction_amount_signs(self):
        assert calculate_transaction_amount(50.55, "expense") == -5055
        assert calculate_transaction_amount(50.55, "income") == 5055
        assert calculate_transaction_amount(50.55, "transfer") == 5055

    def test_transfer_amount_leg_signs(self):
        assert calculate_transfer_amount(100, "source") == -10000
        assert calculate_transfer_amount(100, "destination") == 10000

    def test_max_amount_allows_multi_million_balances(self):
        from app.schemas.ledger import AccountSave
        # 1,000,000.00 major units (7 characters: 10 Lakhs / $1M) = 100,000,000 minor units
        acc = AccountSave(name="Large Savings", type="Savings", balance=100_000_000)
        assert acc.balance == 100_000_000

        # Boundary test: up to 20,000,000.00 major units = 2,000,000,000 minor units
        acc_max = AccountSave(name="Max Account", type="Bank Account", balance=2_000_000_000)
        assert acc_max.balance == 2_000_000_000


class TestParseUserAmount:
    def test_standard_numbers(self):
        assert parse_user_amount(1234.56) == 1234.56
        assert parse_user_amount("1234.56") == 1234.56
        assert parse_user_amount("500") == 500

    def test_thousands_separators_without_truncation(self):
        assert parse_user_amount("1,234.56") == 1234.56
        assert parse_user_amount("12,34,567.89") == 1234567.89  # Indian/Nepali lakh
        assert parse_user_amount("25,000") == 25000

    def test_currency_prefixes(self):
        assert parse_user_amount("$1,500.00") == 1500.00
        assert parse_user_amount("Rs. 50,000") == 50000
        assert parse_user_amount("Rs 1,000") == 1000
        assert parse_user_amount("€99.99") == 99.99
        assert parse_user_amount("₹15,000") == 15000
        assert parse_user_amount("£250.50") == 250.50

    def test_european_comma_decimals(self):
        assert parse_user_amount("1.234,56") == 1234.56
        assert parse_user_amount("123,45") == 123.45

    def test_empty_null_whitespace(self):
        assert parse_user_amount("") == 0
        assert parse_user_amount("   ") == 0
        assert parse_user_amount(None) == 0

    def test_unparsable_returns_nan(self):
        assert math.isnan(parse_user_amount("abc"))


class TestSavingsRateAndBudgets:
    def test_savings_rate(self):
        assert calculate_savings_rate(500000, 300000) == 40.0
        assert calculate_savings_rate(0, 100000) == 0  # zero income
        assert calculate_savings_rate(200000, 300000, True) == 0  # negative flow clamped
        assert calculate_savings_rate(200000, 300000, False) == -50.0
        assert calculate_savings_rate(-100, 200) == 0  # NaN/Infinity protection

    def test_budget_remaining(self):
        b1 = calculate_budget_remaining(100000, 65000)
        assert b1["remainingCents"] == 35000
        assert b1["overspentCents"] == 0
        assert b1["percentSpent"] == 65
        assert b1["isOverBudget"] is False

        b2 = calculate_budget_remaining(50000, 60000)
        assert b2["remainingCents"] == -10000
        assert b2["overspentCents"] == 10000
        assert b2["percentSpent"] == 120
        assert b2["isOverBudget"] is True

        b3 = calculate_budget_remaining(0, 10000)
        assert b3["remainingCents"] == -10000
        assert b3["overspentCents"] == 10000
        assert b3["percentSpent"] == 0
        assert b3["isOverBudget"] is True

    def test_goal_progress(self):
        g1 = calculate_goal_progress(1000000, 450000)
        assert g1["percent"] == 45
        assert g1["remainingCents"] == 550000
        assert g1["isCompleted"] is False

        g2 = calculate_goal_progress(500000, 500000)
        assert g2["percent"] == 100
        assert g2["remainingCents"] == 0
        assert g2["isCompleted"] is True

        g3 = calculate_goal_progress(500000, 600000)
        assert g3["percent"] == 100
        assert g3["remainingCents"] == 0
        assert g3["isCompleted"] is True


class TestJsRoundingParity:
    """Guard the Math.round parity primitive that the kernel depends on."""

    def test_js_round_matches_math_round(self):
        from app.utils.jscompat import js_round

        assert js_round(0.5) == 1        # Python round() would give 0 (banker's)
        assert js_round(1.5) == 2        # Python round() would give 2 — same, but by even rule
        assert js_round(2.5) == 3        # Python round() would give 2 — differs!
        assert js_round(-0.5) == 0
        assert js_round(-1.2) == -1
        assert js_round(53333.333) == 53333

    def test_to_fixed_parity(self):
        from app.utils.jscompat import js_fixed

        assert js_fixed(20.0, 2) == 20.0
        # Ground truth from Node: (-10.005).toFixed(2) === "-10.01" — the tie rule
        # operates on the exact binary value, not the decimal string.
        assert js_fixed(-10.005, 2) == -10.01
        assert js_fixed(0.125, 2) == 0.13     # exact binary tie -> JS picks the larger
        assert js_fixed(-1.005, 2) == -1.0    # binary value is -1.004999... -> nearest wins
        assert round(0.125, 2) == 0.12        # Python banker's rounding differs — hence js_fixed
