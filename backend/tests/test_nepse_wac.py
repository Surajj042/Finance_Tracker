"""Parity tests for the NEPSE WAC & SEBON fee engine
(mirror of src/lib/nepse-wac.test.ts)."""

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


class TestNewWac:
    def test_new_buy_price_when_initial_qty_zero(self):
        assert calculate_new_wac(0, 0, 100, 50000) == 50000  # 100 shares @ Rs 500

    def test_current_wac_when_new_qty_zero(self):
        assert calculate_new_wac(100, 50000, 0, 60000) == 50000

    def test_weighted_average_across_buys(self):
        # (100*50000 + 50*65000) / 150 = 8,250,000 / 150 = 55000 paisa
        assert calculate_new_wac(100, 50000, 50, 65000) == 55000

    def test_rounds_to_nearest_paisa(self):
        # 8,000,000 / 150 = 53333.333 -> 53333
        assert calculate_new_wac(100, 50000, 50, 60000) == 53333


class TestRealizedPnl:
    def test_partial_sale_profit(self):
        # Sell 50 @ 70000, WAC 55000, fees 1000 -> 3,500,000 - 2,750,000 - 1,000
        assert calculate_realized_pnl(50, 70000, 55000, 1000) == 749000

    def test_sale_below_wac_loses(self):
        # Sell 100 @ 40000, WAC 50000, fees 2000 -> 4,000,000 - 5,000,000 - 2,000
        assert calculate_realized_pnl(100, 40000, 50000, 2000) == -1002000

    def test_zero_qty_is_zero(self):
        assert calculate_realized_pnl(0, 50000, 40000, 500) == 0


class TestHoldingAfterSell:
    def test_partial_sell_keeps_wac(self):
        result = calculate_holding_after_sell(100, 55000, 40)
        assert result.remaining_qty == 60
        assert result.wac_paisa == 55000

    def test_full_liquidation_zeroes_everything(self):
        result = calculate_holding_after_sell(100, 55000, 100)
        assert result.remaining_qty == 0
        assert result.wac_paisa == 0

    def test_oversell_never_negative(self):
        result = calculate_holding_after_sell(100, 55000, 120)
        assert result.remaining_qty == 0
        assert result.wac_paisa == 0


class TestSebonFees:
    def test_broker_commission_slabs(self):
        # Rs 40,000 -> 0.40% -> 16,000 paisa
        assert calculate_broker_commission_paisa(4_000_000) == 16000
        # Rs 200,000 -> 0.37% -> 74,000 paisa
        assert calculate_broker_commission_paisa(20_000_000) == 74000

    def test_sebon_regulatory_fee(self):
        # Rs 100,000 -> 0.015% -> 1,500 paisa
        assert calculate_sebon_fee_paisa(10_000_000) == 1500

    def test_total_fees_combination(self):
        amount = 5_000_000  # Rs 50,000
        total = calculate_total_transaction_fees_paisa(amount)
        expected = (
            calculate_broker_commission_paisa(amount)
            + calculate_sebon_fee_paisa(amount)
            + DP_FEE_PAISA
        )
        assert total == expected
        assert total > DP_FEE_PAISA


class TestUnrealizedAndDayPnl:
    def test_positive_unrealized_return(self):
        result = calculate_unrealized_pnl(100, 50000, 60000)
        assert result.unrealized_pnl_paisa == 1_000_000
        assert result.return_percentage == 20.0

    def test_negative_unrealized_return(self):
        result = calculate_unrealized_pnl(100, 50000, 45000)
        assert result.unrealized_pnl_paisa == -500_000
        assert result.return_percentage == -10.0

    def test_day_gain_vs_previous_close(self):
        result = calculate_day_pnl(200, 52000, 50000)
        assert result.day_pnl_paisa == 400_000
        assert result.day_return_percentage == 4.0

    def test_zero_quantity_guards(self):
        assert calculate_unrealized_pnl(0, 50000, 60000).unrealized_pnl_paisa == 0
        assert calculate_day_pnl(200, 52000, 0).day_pnl_paisa == 0
