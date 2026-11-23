"""JavaScript arithmetic compatibility helpers.

Python's built-in round() uses banker's rounding (ties to even). JavaScript's
Math.round() rounds ties toward +infinity, i.e. Math.round(x) === Math.floor(x + 0.5)
for finite x. The financial kernel is a parity port of the TypeScript code, so every
Math.round call site uses js_round to produce identical results.

Similarly, Number(x.toFixed(digits)) picks the closest decimal representation of the
underlying binary double and resolves EXACT ties by picking the larger candidate
(toward +infinity) — that is ROUND_HALF_UP for x >= 0 and ROUND_HALF_DOWN (toward
zero) for x < 0 on the exact Decimal expansion of the double.
"""

import math
from decimal import ROUND_HALF_DOWN, ROUND_HALF_UP, Decimal


def js_round(x: float) -> int:
    """Math.round(x) parity: ties round toward +infinity."""
    return math.floor(x + 0.5)


def js_fixed(x: float, digits: int) -> float:
    """Number(x.toFixed(digits)) parity: ties toward +infinity on the exact binary value."""
    d = Decimal(x)  # exact binary expansion of the double
    quantum = Decimal(1).scaleb(-digits)
    rounding = ROUND_HALF_UP if x >= 0 else ROUND_HALF_DOWN
    return float(d.quantize(quantum, rounding=rounding))
