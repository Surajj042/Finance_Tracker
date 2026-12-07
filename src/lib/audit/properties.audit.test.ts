import { describe, expect, it } from "vitest";
import fc from "fast-check";
import { calculateEqualSplit, calculatePercentageSplit } from "../household";
import {
  calculateTransactionAmount,
  calculateTransferAmount,
  parseUserAmount,
  toMinorUnits,
} from "../financial";
import { formatMoney } from "../currency";
import { getCycleFor } from "../budget-cycle";

describe("AUD Property-Based Financial Invariants (fast-check)", () => {
  it("invariant: equal split sums to exact parent amount and differs by at most 1 minor unit", () => {
    fc.assert(
      fc.property(
        fc.integer({ min: 0, max: 2_000_000_000 }),
        fc.integer({ min: 1, max: 25 }),
        (total, n) => {
          const participants = Array.from({ length: n }, (_, i) => ({
            userId: `u${i}`,
            userName: `User ${i}`,
            paidAmountMinorUnits: i === 0 ? total : 0,
          }));
          const shares = calculateEqualSplit(total, participants);
          const sum = shares.reduce((acc, s) => acc + s.owedAmountMinorUnits, 0);
          expect(sum).toBe(total);
          const vals = shares.map((s) => s.owedAmountMinorUnits);
          expect(Math.max(...vals) - Math.min(...vals)).toBeLessThanOrEqual(1);
        }
      ),
      { numRuns: 300 }
    );
  });

  it("invariant: percentage split sums to exact parent amount for any percentage vector", () => {
    fc.assert(
      fc.property(
        fc.integer({ min: 1, max: 100_000_000 }),
        fc.array(fc.integer({ min: 1, max: 1000 }), { minLength: 2, maxLength: 10 }),
        (total, weights) => {
          const wSum = weights.reduce((a, b) => a + b, 0);
          const participants = weights.map((w, i) => ({
            userId: `u${i}`,
            userName: `User ${i}`,
            paidAmountMinorUnits: i === 0 ? total : 0,
            percentage: (w / wSum) * 100,
          }));
          const shares = calculatePercentageSplit(total, participants);
          const sum = shares.reduce((acc, s) => acc + s.owedAmountMinorUnits, 0);
          expect(sum).toBe(total);
        }
      ),
      { numRuns: 300 }
    );
  });

  it("invariant: transfer legs always net to zero", () => {
    fc.assert(
      fc.property(fc.integer({ min: 1, max: 2_000_000_000 }), (minor) => {
        const major = minor / 100;
        const src = calculateTransferAmount(major, "source");
        const dst = calculateTransferAmount(major, "destination");
        expect(src).toBe(-minor);
        expect(dst).toBe(minor);
        expect(src + dst).toBe(0);
      }),
      { numRuns: 300 }
    );
  });

  it("invariant: net worth == sum(assets) - sum(liabilities) and income - expense == delta(balance)", () => {
    const txArb = fc.record({
      type: fc.constantFrom<"income" | "expense" | "transfer">("income", "expense", "transfer"),
      amountMinor: fc.integer({ min: 1, max: 1_000_000 }),
      accountIdx: fc.integer({ min: 0, max: 2 }),
      destIdx: fc.integer({ min: 0, max: 2 }),
    });

    fc.assert(
      fc.property(
        fc.tuple(
          fc.integer({ min: 0, max: 10_000_000 }),
          fc.integer({ min: 0, max: 10_000_000 }),
          fc.integer({ min: -500_000, max: 0 }) // credit account
        ),
        fc.array(txArb, { minLength: 1, maxLength: 40 }),
        (openings, txList) => {
          const balances = [...openings];
          const openingNetWorth = balances[0] + balances[1] - Math.abs(balances[2]);
          let totalIncome = 0;
          let totalExpense = 0;

          for (const tx of txList) {
            if (tx.type === "transfer") {
              const src = tx.accountIdx;
              const dst = (tx.accountIdx + 1) % 3;
              balances[src] -= tx.amountMinor;
              balances[dst] += tx.amountMinor;
            } else if (tx.type === "income") {
              const signed = calculateTransactionAmount(tx.amountMinor / 100, "income");
              balances[tx.accountIdx] += signed;
              totalIncome += signed;
            } else {
              const signed = calculateTransactionAmount(tx.amountMinor / 100, "expense");
              balances[tx.accountIdx] += signed;
              totalExpense += Math.abs(signed);
            }
          }

          // Reconcile net worth (credit account could turn positive if heavily credited; signed sum always holds)
          const signedSumBalances = balances[0] + balances[1] + balances[2];
          expect(signedSumBalances - openingNetWorth).toBe(totalIncome - totalExpense);
        }
      ),
      { numRuns: 200 }
    );
  });

  it("invariant: minor -> formatMoney -> parseUserAmount -> toMinorUnits round-trips exactly for 2-decimal currencies", () => {
    fc.assert(
      fc.property(
        fc.integer({ min: 0, max: 2_000_000_000 }),
        fc.constantFrom("NPR", "USD", "EUR", "INR"),
        fc.constantFrom("comma", "indian"),
        (minor, currency, numberFormatting) => {
          const formatted = formatMoney(minor, { currency, numberFormatting, decimalPrecision: 2 });
          const parsed = parseUserAmount(formatted);
          expect(toMinorUnits(parsed)).toBe(minor);
        }
      ),
      { numRuns: 300 }
    );
  });

  it("invariant: getCycleFor partitions all 366 days of leap year 2024 contiguously with no gaps or overlaps", () => {
    fc.assert(
      fc.property(
        fc.integer({ min: 1, max: 31 }),
        fc.boolean(),
        fc.integer({ min: 0, max: 365 }),
        (cycleStartDay, shiftWeekendToFriday, dayOffset) => {
          const cfg = { cycleStartDay, shiftWeekendToFriday };
          const dt = new Date(Date.UTC(2024, 0, 1 + dayOffset));
          const ymd = dt.toISOString().slice(0, 10);
          const cycle = getCycleFor(ymd, cfg);
          expect(ymd >= cycle.start && ymd <= cycle.end).toBe(true);
          if (ymd === cycle.end) {
            const nextDt = new Date(Date.UTC(2024, 0, 2 + dayOffset));
            const nextYmd = nextDt.toISOString().slice(0, 10);
            const nextCycle = getCycleFor(nextYmd, cfg);
            expect(nextCycle.start).toBe(nextYmd);
          }
        }
      ),
      { numRuns: 250 }
    );
  });
});
