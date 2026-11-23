"""NEPSE securities cost basis & SEBON accounting — parity port of src/lib/nepse-wac.ts.

All monetary amounts are integer minor units (paisa: Rs 1 = 100 paisa).
Quantities are whole integer lots. Commission/fee math uses js_round for
Math.round parity.
"""

from dataclasses import dataclass

from app.utils.jscompat import js_fixed, js_round

# DP fee per transaction in paisa (NPR 25 = 2500 paisa)
DP_FEE_PAISA = 2500

# SEBON regulatory fee: 0.015%
SEBON_FEE_RATE = 0.00015

# Broker commission slabs in paisa (upper-exclusive boundaries) -> rate
_SLABS: list[tuple[int, float]] = [
    (1_000_000_000, 0.0027),   # > Rs 10,000,000 -> 0.27%
    (200_000_000, 0.0030),     # > Rs 2,000,000  -> 0.30%
    (50_000_000, 0.0034),      # > Rs 500,000    -> 0.34%
    (5_000_000, 0.0037),       # > Rs 50,000     -> 0.37%
]


def calculate_broker_commission_paisa(amount_paisa: int) -> int:
    """Broker commission in paisa based on SEBON slab rates (0.40% below Rs 50,000)."""
    if amount_paisa <= 0:
        return 0
    rate = 0.0040
    for threshold, slab_rate in _SLABS:
        if amount_paisa > threshold:
            rate = slab_rate
            break
    return js_round(amount_paisa * rate)


def calculate_sebon_fee_paisa(amount_paisa: int) -> int:
    """SEBON regulatory fee in paisa (0.015%)."""
    if amount_paisa <= 0:
        return 0
    return js_round(amount_paisa * SEBON_FEE_RATE)


def calculate_total_transaction_fees_paisa(amount_paisa: int) -> int:
    """Broker commission + SEBON fee + DP fee."""
    if amount_paisa <= 0:
        return 0
    return (
        calculate_broker_commission_paisa(amount_paisa)
        + calculate_sebon_fee_paisa(amount_paisa)
        + DP_FEE_PAISA
    )


def calculate_new_wac(
    current_qty: int, current_wac_paisa: int, new_qty: int, new_buy_price_paisa: int
) -> int:
    """Weighted Average Cost after an additional buy:
    ((currentQty * currentWAC) + (newQty * newBuyPrice)) / (currentQty + newQty)."""
    if new_qty <= 0:
        return current_wac_paisa
    if current_qty <= 0:
        return new_buy_price_paisa
    total_value = current_qty * current_wac_paisa + new_qty * new_buy_price_paisa
    total_qty = current_qty + new_qty
    return js_round(total_value / total_qty)


def calculate_realized_pnl(
    sell_qty: int, sell_price_paisa: int, current_wac_paisa: int, fees_paisa: int = 0
) -> int:
    """Realized P&L on a partial/full sale: sellQty * (sellPrice - WAC) - fees."""
    if sell_qty <= 0:
        return 0
    gross_proceeds = sell_qty * sell_price_paisa
    cost_basis = sell_qty * current_wac_paisa
    return gross_proceeds - cost_basis - fees_paisa


@dataclass(frozen=True)
class HoldingAfterSell:
    remaining_qty: int
    wac_paisa: int


def calculate_holding_after_sell(
    current_qty: int, current_wac_paisa: int, sell_qty: int
) -> HoldingAfterSell:
    """Remaining quantity + WAC after a sell. A sell does NOT alter the WAC of
    remaining shares (SEBON / standard accounting)."""
    remaining = max(0, current_qty - sell_qty)
    wac = current_wac_paisa if remaining > 0 else 0
    return HoldingAfterSell(remaining_qty=remaining, wac_paisa=wac)


@dataclass(frozen=True)
class UnrealizedPnl:
    unrealized_pnl_paisa: int
    return_percentage: float


def calculate_unrealized_pnl(
    quantity: int, avg_buy_price_paisa: int, current_ltp_paisa: int
) -> UnrealizedPnl:
    """Unrealized P&L for a holding against the live LTP."""
    if quantity <= 0 or avg_buy_price_paisa <= 0:
        return UnrealizedPnl(0, 0.0)
    total_invested = quantity * avg_buy_price_paisa
    current_valuation = quantity * current_ltp_paisa
    pnl = current_valuation - total_invested
    return_percentage = js_fixed((pnl / total_invested) * 100, 2)
    return UnrealizedPnl(pnl, return_percentage)


@dataclass(frozen=True)
class DayPnl:
    day_pnl_paisa: int
    day_return_percentage: float


def calculate_day_pnl(
    quantity: int, current_ltp_paisa: int, previous_close_paisa: int
) -> DayPnl:
    """Day's P&L based on the LTP change relative to the previous close."""
    if quantity <= 0 or previous_close_paisa <= 0:
        return DayPnl(0, 0.0)
    delta_per_share = current_ltp_paisa - previous_close_paisa
    pnl = quantity * delta_per_share
    return_percentage = js_fixed((delta_per_share / previous_close_paisa) * 100, 2)
    return DayPnl(pnl, return_percentage)
