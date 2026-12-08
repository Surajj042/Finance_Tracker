import { describe, expect, it } from "vitest";
import parityVectors from "../../../tests/golden/parity-vectors.json";
import {
  calculateBudgetRemaining,
  calculateGoalProgress,
  calculateNextRecurringDate,
  calculateSavingsRate,
  calculateTransactionAmount,
  calculateTransferAmount,
  parseUserAmount,
  toMinorUnits,
} from "../financial";
import { getCycleFor } from "../budget-cycle";
import {
  calculateBrokerCommissionPaisa,
  calculateDayPnl,
  calculateNewWac,
  calculateRealizedPnl,
  calculateSebonFeePaisa,
  calculateTotalTransactionFeesPaisa,
  calculateUnrealizedPnl,
} from "../nepse-wac";

describe("AUD Parity Vectors & Money Primitives (TS)", () => {
  it("matches toMinorUnits parity vectors with exact integer equality", () => {
    for (const vec of parityVectors.toMinorUnits) {
      expect(toMinorUnits(vec.input)).toBe(vec.expected);
    }
    expect(toMinorUnits(Number.NaN)).toBe(0);
    expect(toMinorUnits(Number.POSITIVE_INFINITY)).toBe(0);
  });

  it("matches parseUserAmount parity vectors", () => {
    for (const vec of parityVectors.parseUserAmount) {
      expect(parseUserAmount(vec.input)).toBe(vec.expected);
    }
  });

  it("handles parsing edge cases deterministically", () => {
    expect(parseUserAmount("1,50")).toBe(1.5);
    expect(parseUserAmount("1.000")).toBe(1);
    expect(parseUserAmount("1\t000")).toBe(1000);
    expect(parseUserAmount("Infinity")).toBeNaN();
    expect(parseUserAmount("NaN")).toBeNaN();
  });

  it("AUD-022: rejects scientific notation '1e3' as literal user money input", () => {
    expect(parseUserAmount("1e3")).toBeNaN();
  });

  it("AUD-022: parses negative currency-prefixed '-$200' cleanly", () => {
    expect(parseUserAmount("-$200")).toBe(-200);
    expect(parseUserAmount("$-200")).toBe(-200);
  });

  it("AUD-022: parses space-grouped European decimal '1 234,56'", () => {
    expect(parseUserAmount("1 234,56")).toBe(1234.56);
  });

  it("AUD-022: calculateTransactionAmount normalizes sign for transfer instead of trusting raw sign", () => {
    expect(calculateTransactionAmount(-100, "transfer")).toBe(10000);
  });

  it("matches calculateSavingsRate parity vectors (DECISION-02: clamp behavior)", () => {
    for (const vec of parityVectors.savingsRate) {
      expect(calculateSavingsRate(vec.income, vec.expense, vec.clamp)).toBe(vec.expected);
    }
  });

  it("matches calculateBudgetRemaining parity vectors (DECISION-03: overspend clamp)", () => {
    for (const vec of parityVectors.budgetRemaining) {
      expect(calculateBudgetRemaining(vec.budget, vec.spent)).toEqual(vec.expected);
    }
  });

  it("matches calculateGoalProgress parity vectors", () => {
    for (const vec of parityVectors.goalProgress) {
      expect(calculateGoalProgress(vec.target, vec.current)).toEqual(vec.expected);
    }
  });

  it("matches calculateNextRecurringDate parity vectors", () => {
    for (const vec of parityVectors.nextRecurringDate) {
      const actual = calculateNextRecurringDate(
        new Date(vec.current),
        vec.frequency,
        new Date(vec.start)
      );
      expect(actual.toISOString()).toBe(vec.expected);
    }
  });

  it("matches getCycleFor parity vectors", () => {
    for (const vec of parityVectors.cycleForDate) {
      const actual = getCycleFor(vec.date, {
        cycleStartDay: vec.cycleStartDay,
        shiftWeekendToFriday: vec.shiftWeekendToFriday,
      });
      expect(actual.start).toBe(vec.expectedStart);
      expect(actual.end).toBe(vec.expectedEnd);
    }
  });

  it("matches NEPSE WAC & fees parity vectors with exact integer/decimal equality", () => {
    for (const f of parityVectors.nepseWac.fees) {
      if (f.expectedCommission !== undefined) {
        expect(calculateBrokerCommissionPaisa(f.amountPaisa)).toBe(f.expectedCommission);
      }
      if (f.expectedSebon !== undefined) {
        expect(calculateSebonFeePaisa(f.amountPaisa)).toBe(f.expectedSebon);
      }
      expect(calculateTotalTransactionFeesPaisa(f.amountPaisa)).toBe(f.expectedTotal);
    }

    for (const w of parityVectors.nepseWac.newWac) {
      expect(
        calculateNewWac(w.currentQty, w.currentWacPaisa, w.newQty, w.newPricePaisa)
      ).toBe(w.expectedWac);
    }

    for (const r of parityVectors.nepseWac.realizedPnl) {
      expect(
        calculateRealizedPnl(r.sellQty, r.sellPricePaisa, r.wacPaisa, r.feesPaisa)
      ).toBe(r.expectedPnl);
    }

    for (const u of parityVectors.nepseWac.unrealizedPnl) {
      const res = calculateUnrealizedPnl(u.qty, u.wacPaisa, u.ltpPaisa);
      expect(res.unrealizedPnlPaisa).toBe(u.expectedPnl);
      expect(res.returnPercentage).toBe(u.expectedPct);
    }

    for (const d of parityVectors.nepseWac.dayPnl) {
      const res = calculateDayPnl(d.qty, d.ltpPaisa, d.prevClosePaisa);
      expect(res.dayPnlPaisa).toBe(d.expectedPnl);
      expect(res.dayReturnPercentage).toBe(d.expectedPct);
    }
  });

  it("verifies transfer legs sum to zero", () => {
    const src = calculateTransferAmount(1234.56, "source");
    const dst = calculateTransferAmount(1234.56, "destination");
    expect(src).toBe(-123456);
    expect(dst).toBe(123456);
    expect(src + dst).toBe(0);
  });

  it("AUD-033 / 2.A: calculateSavingsRate defaults to unclamped negative rates", () => {
    expect(calculateSavingsRate(200000, 300000)).toBe(-50.0);
    expect(calculateSavingsRate(100000, 250000)).toBe(-150.0);
  });
});
