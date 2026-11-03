import { describe, it, expect } from 'vitest';
import {
  calculateNewWac,
  calculateRealizedPnl,
  calculateHoldingAfterSell,
  calculateBrokerCommissionPaisa,
  calculateSebonFeePaisa,
  calculateTotalTransactionFeesPaisa,
  calculateUnrealizedPnl,
  calculateDayPnl,
  DP_FEE_PAISA
} from './nepse-wac';

describe('NEPSE Cost Basis & WAC Engine', () => {
  describe('calculateNewWac', () => {
    it('returns new buy price when initial quantity is 0', () => {
      const wac = calculateNewWac(0, 0, 100, 50000); // 100 shares @ Rs 500
      expect(wac).toBe(50000);
    });

    it('returns current WAC when new quantity is 0', () => {
      const wac = calculateNewWac(100, 50000, 0, 60000);
      expect(wac).toBe(50000);
    });

    it('accurately computes weighted average price across multiple buys', () => {
      // 100 shares @ Rs 500 (50,000 paisa)
      // + 50 shares @ Rs 650 (65,000 paisa)
      // Total value = 5,000,000 + 3,250,000 = 8,250,000
      // Total qty = 150
      // Expected WAC = 8,250,000 / 150 = 55,000 paisa (Rs 550.00)
      const wac = calculateNewWac(100, 50000, 50, 65000);
      expect(wac).toBe(55000);
    });

    it('handles rounding to nearest paisa', () => {
      // 100 shares @ 50,000 + 50 shares @ 60,000
      // Total = 8,000,000 / 150 = 53333.333 -> rounds to 53333
      const wac = calculateNewWac(100, 50000, 50, 60000);
      expect(wac).toBe(53333);
    });
  });

  describe('calculateRealizedPnl', () => {
    it('calculates realized profit on partial sale correctly', () => {
      // Sell 50 shares @ Rs 700 (70,000 paisa), WAC was Rs 550 (55,000 paisa), fees = 1,000 paisa
      // Gross = 50 * 70,000 = 3,500,000
      // Cost Basis = 50 * 55,000 = 2,750,000
      // P&L = 3,500,000 - 2,750,000 - 1,000 = 749,000 paisa (Rs 7,490)
      const pnl = calculateRealizedPnl(50, 70000, 55000, 1000);
      expect(pnl).toBe(749000);
    });

    it('calculates realized loss on sale below WAC', () => {
      // Sell 100 shares @ Rs 400 (40,000 paisa), WAC was Rs 500 (50,000 paisa), fees = 2,000 paisa
      // Gross = 4,000,000
      // Cost = 5,000,000
      // P&L = 4,000,000 - 5,000,000 - 2,000 = -1,002,000 paisa
      const pnl = calculateRealizedPnl(100, 40000, 50000, 2000);
      expect(pnl).toBe(-1002000);
    });

    it('returns 0 when selling 0 shares', () => {
      const pnl = calculateRealizedPnl(0, 50000, 40000, 500);
      expect(pnl).toBe(0);
    });
  });

  describe('calculateHoldingAfterSell', () => {
    it('reduces quantity while keeping the same WAC on partial sell', () => {
      const result = calculateHoldingAfterSell(100, 55000, 40);
      expect(result.remainingQty).toBe(60);
      expect(result.wacPaisa).toBe(55000);
    });

    it('zeros out quantity and WAC on 100% full liquidation', () => {
      const result = calculateHoldingAfterSell(100, 55000, 100);
      expect(result.remainingQty).toBe(0);
      expect(result.wacPaisa).toBe(0);
    });

    it('never produces negative quantity if over-sold', () => {
      const result = calculateHoldingAfterSell(100, 55000, 120);
      expect(result.remainingQty).toBe(0);
      expect(result.wacPaisa).toBe(0);
    });
  });

  describe('SEBON & Broker Fees', () => {
    it('calculates broker commission based on transaction slabs', () => {
      // Rs 40,000 transaction (4,000,000 paisa) -> 0.40% -> 16,000 paisa (Rs 160)
      const comm1 = calculateBrokerCommissionPaisa(4000000);
      expect(comm1).toBe(16000);

      // Rs 200,000 transaction (20,000,000 paisa) -> 0.37% -> 74,000 paisa (Rs 740)
      const comm2 = calculateBrokerCommissionPaisa(20000000);
      expect(comm2).toBe(74000);
    });

    it('calculates SEBON 0.015% regulatory fee', () => {
      // Rs 100,000 (10,000,000 paisa) -> 0.015% = 1,500 paisa (Rs 15)
      const sebon = calculateSebonFeePaisa(10000000);
      expect(sebon).toBe(1500);
    });

    it('combines broker commission, SEBON fee, and DP fee', () => {
      const amount = 5000000; // Rs 50,000
      const totalFees = calculateTotalTransactionFeesPaisa(amount);
      const expected = calculateBrokerCommissionPaisa(amount) + calculateSebonFeePaisa(amount) + DP_FEE_PAISA;
      expect(totalFees).toBe(expected);
      expect(totalFees).toBeGreaterThan(DP_FEE_PAISA);
    });
  });

  describe('Unrealized & Day P&L', () => {
    it('computes positive unrealized return percentage accurately', () => {
      // 100 shares, WAC Rs 500 (50,000 paisa), current LTP Rs 600 (60,000 paisa)
      // Invested = 5,000,000 paisa, Value = 6,000,000 paisa, Unrealized = +1,000,000 paisa (+20.00%)
      const { unrealizedPnlPaisa, returnPercentage } = calculateUnrealizedPnl(100, 50000, 60000);
      expect(unrealizedPnlPaisa).toBe(1000000);
      expect(returnPercentage).toBe(20.0);
    });

    it('computes negative unrealized return percentage accurately', () => {
      // 100 shares, WAC Rs 500 (50,000 paisa), current LTP Rs 450 (45,000 paisa)
      // Invested = 5,000,000, Value = 4,500,000, Unrealized = -500,000 (-10.00%)
      const { unrealizedPnlPaisa, returnPercentage } = calculateUnrealizedPnl(100, 50000, 45000);
      expect(unrealizedPnlPaisa).toBe(-500000);
      expect(returnPercentage).toBe(-10.0);
    });

    it('computes day gain based on previous close', () => {
      // 200 shares, LTP Rs 520 (52,000 paisa), Previous close Rs 500 (50,000 paisa)
      // Delta = +2,000 paisa per share. Total day gain = 400,000 paisa (Rs 4,000)
      const { dayPnlPaisa, dayReturnPercentage } = calculateDayPnl(200, 52000, 50000);
      expect(dayPnlPaisa).toBe(400000);
      expect(dayReturnPercentage).toBe(4.0);
    });
  });
});

