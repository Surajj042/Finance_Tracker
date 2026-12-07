"""Symmetric half-away-from-zero numeric rounding helpers (DECISION-01 / 1.A).

Standardizes both integer and fixed-decimal rounding on symmetric half-away-from-zero
(ROUND_HALF_UP on magnitude) so negative ties match positive ties identically
across Python and TypeScript.
"""

import math
from decimal import ROUND_HALF_UP, Decimal


def js_round(x: float) -> int:
    """Symmetric half-away-from-zero integer rounding (DECISION-01 / 1.A)."""
    if not math.isfinite(x) or x == 0:
        return 0
    return (-1 if x < 0 else 1) * math.floor(abs(x) + 0.5)


def js_fixed(x: float, digits: int) -> float:
    """Symmetric half-away-from-zero fixed-decimal rounding (DECISION-01 / 1.A)."""
    if not math.isfinite(x):
        return 0.0
    d = Decimal(x)  # exact binary expansion of the double
    quantum = Decimal(1).scaleb(-digits)
    val = float(d.quantize(quantum, rounding=ROUND_HALF_UP))
    return 0.0 if val == 0 else val
