"""Financial kernel utilities (parity ports of src/lib/*.ts)."""

from app.utils.csv_sanitize import escape_csv_field, parse_csv
from app.utils.dates import get_utc_month_range, parse_date_input
from app.utils.money import (
    MAX_AMOUNT,
    calculate_budget_remaining,
    calculate_goal_progress,
    calculate_savings_rate,
    calculate_transaction_amount,
    calculate_transfer_amount,
    from_minor_units,
    parse_user_amount,
    to_minor_units,
)
from app.utils.nepse_wac import (
    DP_FEE_PAISA,
    calculate_broker_commission_paisa,
    calculate_day_pnl,
    calculate_holding_after_sell,
    calculate_new_wac,
    calculate_realized_pnl,
    calculate_sebon_fee_paisa,
    calculate_total_transaction_fees_paisa,
    calculate_unrealized_pnl,
)
from app.utils.recurring import calculate_next_recurring_date

__all__ = [
    "DP_FEE_PAISA",
    "MAX_AMOUNT",
    "calculate_broker_commission_paisa",
    "calculate_budget_remaining",
    "calculate_day_pnl",
    "calculate_goal_progress",
    "calculate_holding_after_sell",
    "calculate_new_wac",
    "calculate_next_recurring_date",
    "calculate_realized_pnl",
    "calculate_savings_rate",
    "calculate_sebon_fee_paisa",
    "calculate_total_transaction_fees_paisa",
    "calculate_transaction_amount",
    "calculate_transfer_amount",
    "calculate_unrealized_pnl",
    "escape_csv_field",
    "from_minor_units",
    "get_utc_month_range",
    "parse_csv",
    "parse_date_input",
    "parse_user_amount",
    "to_minor_units",
]
