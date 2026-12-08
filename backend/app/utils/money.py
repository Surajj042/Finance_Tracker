"""Minor-unit money math — parity port of src/lib/financial.ts.

All monetary amounts are computed strictly in integer minor units
(cents / paisa: 1.00 = 100). Python `int` only for stored values; float is
confined to the input-parsing boundary and never persisted.

Parity note: JavaScript Math.round(x) is floor(x + 0.5) (ties toward +infinity),
NOT Python's banker's round(). Every port of a Math.round call goes through
js_round from app.utils.jscompat so results match the TypeScript code exactly.
"""

import math
import re

from app.utils.jscompat import js_round

# Max Rs/$ 20,000,000 in major units = 2,000,000,000 in integer minor units (cents/paisa).
# Prevents 32-bit signed integer overflow in PostgreSQL minor unit columns.
MAX_AMOUNT = 2_000_000_000

# Number.EPSILON — identical IEEE 754 double epsilon in CPython.
_EPSILON = 2.220446049250313e-16

# Minor units per major unit (1000 for 3-decimal currencies; 100 for 0/2-decimal storage).
CURRENCY_MINOR_SCALE: dict[str, int] = {
    "BHD": 1000,
    "KWD": 1000,
}


def get_currency_minor_scale(currency: str | None = None) -> int:
    """Return minor units per major unit for a currency code (1000 for BHD/KWD, else 100)."""
    if not currency:
        return 100
    return CURRENCY_MINOR_SCALE.get(currency.strip().upper(), 100)


def to_minor_units(amount: float, currency: str | None = None) -> int:
    """Convert a major-unit float to integer minor units (JS toMinorUnits)."""
    if not math.isfinite(amount):
        return 0
    scale = get_currency_minor_scale(currency)
    sign = -1 if amount < 0 else 1
    # (Math.abs(amount) + Number.EPSILON) * scale then round
    return sign * js_round((abs(amount) + _EPSILON) * scale)


def from_minor_units(minor: int, currency: str | None = None) -> float:
    """Convert integer minor units back to a major-unit float (presentation only)."""
    return minor / get_currency_minor_scale(currency)


def parse_user_amount(value: str | float | None) -> float:
    """Robustly parse user-entered monetary strings into a finite float.

    Handles thousands separators ("1,234.56"), Indian/Nepali lakh-crore grouping
    ("12,34,567.89"), European decimals ("1.234,56", "1 234,56"), currency prefixes
    ("Rs. 25,000", "-$200"), spaces/tabs, and empty input -> 0.
    Rejects scientific notation ("1e3") and returns float('nan') for unparsable input.
    """
    if value is None:
        return 0
    if isinstance(value, (int, float)):
        return value if math.isfinite(value) else 0

    clean = str(value).strip()
    if not clean:
        return 0

    sign = 1
    if clean[0] in ("-", "+"):
        if clean[0] == "-":
            sign = -1
        clean = clean[1:].strip()

    # Strip leading currency symbols or 3-letter codes ($, Rs., CA$, A$, NPR, USD, etc.)
    clean = re.sub(
        r"^(?:Rs\.?|CA\$|A\$|[$€£¥₹]|(?:NPR|USD|EUR|GBP|INR|CAD|AUD|JPY|BHD|KWD)\b)\s*",
        "",
        clean,
        flags=re.IGNORECASE,
    ).strip()

    if clean and clean[0] in ("-", "+"):
        if clean[0] == "-":
            sign *= -1
        clean = clean[1:].strip()
    if not clean:
        return float("nan")

    clean = re.sub(r"\s+", "", clean)

    if "," in clean and "." in clean:
        if clean.rfind(",") > clean.rfind("."):
            clean = clean.replace(".", "").replace(",", ".", 1)
        else:
            clean = clean.replace(",", "")
    elif "," in clean and "." not in clean:
        parts = clean.split(",")
        if len(parts) == 2 and len(parts[1]) <= 2:
            clean = parts[0] + "." + parts[1]
        else:
            clean = clean.replace(",", "")

    if not re.fullmatch(r"(?:\d+(?:\.\d+)?|\.\d+)", clean):
        return float("nan")

    try:
        parsed = float(clean)
    except ValueError:
        return float("nan")
    if not math.isfinite(parsed):
        return float("nan")
    return 0.0 if parsed == 0 else sign * parsed


def calculate_transaction_amount(amount: float, txn_type: str) -> int:
    """Sign a transaction's minor units by type: expense negative, income/transfer positive."""
    minor = to_minor_units(amount)
    if txn_type == "expense":
        return -abs(minor)
    return abs(minor)


def calculate_transfer_amount(amount: float, leg: str) -> int:
    """Signed minor units for a transfer leg ('source' debit / 'destination' credit)."""
    minor = to_minor_units(amount)
    return -abs(minor) if leg == "source" else abs(minor)


def calculate_savings_rate(income_minor: int, expense_minor: int, clamp: bool = False) -> float:
    """Savings rate percentage from minor units; zero-income safe (JS parity)."""
    if income_minor <= 0:
        return 0
    raw_rate = ((income_minor - expense_minor) / income_minor) * 100
    if not math.isfinite(raw_rate):
        return 0
    rounded = js_round(raw_rate * 10) / 10
    if clamp:
        return max(0.0, min(100.0, rounded))
    return rounded


def calculate_budget_remaining(budget_minor: int, spent_minor: int) -> dict[str, int | bool]:
    """Remaining budget, overspend, and uncapped spent percentage in integer minor units.

    Keys mirror the TS helper (calculateBudgetRemaining in financial.ts).
    """
    safe_budget = max(0, budget_minor)
    safe_spent = max(0, spent_minor)
    remaining = safe_budget - safe_spent
    overspent = max(0, safe_spent - safe_budget)
    percent = js_round((safe_spent / safe_budget) * 100) if safe_budget > 0 else 0
    return {
        "remainingCents": remaining,
        "overspentCents": overspent,
        "percentSpent": percent,
        "isOverBudget": safe_spent > safe_budget,
    }


def calculate_goal_progress(target_minor: int, current_minor: int) -> dict[str, int | bool]:
    """Savings-goal progress + completion state in integer minor units
    (keys mirror the TS calculateGoalProgress helper)."""
    target = max(0, target_minor)
    saved = max(0, current_minor)
    remaining = max(0, target - saved)
    is_completed = saved >= target > 0
    percent = (
        0
        if target <= 0
        else (100 if is_completed else min(99, js_round((saved / target) * 100)))
    )
    return {
        "percent": percent,
        "remainingCents": remaining,
        "isCompleted": is_completed,
    }


def is_liability_account(acc_type: str | None) -> bool:
    """Return True for credit, loan, or liability account types (matches TS)."""
    t = (acc_type or "").lower()
    return "credit" in t or "loan" in t or "liab" in t


def signed_account_balance(acc_type: str | None, balance_minor: int) -> int:
    """Normalize account balance sign for net worth (liabilities always negative)."""
    bal = int(balance_minor or 0)
    return -abs(bal) if is_liability_account(acc_type) else bal
