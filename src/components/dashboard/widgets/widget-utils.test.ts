import { describe, it, expect } from "vitest";
import { buildDailySeries, buildMonthlySeries } from "./widget-utils";
import type { DashboardAggregates } from "@/lib/data/dashboard-aggregates";

const now = new Date(Date.UTC(2026, 10, 15, 12)); // Nov 15, 2026

function aggregates(overrides: Partial<DashboardAggregates> = {}): DashboardAggregates {
  return {
    monthlyFlows: [],
    investmentFlows: [],
    dailyFlows: [],
    earliestTransactionDate: null,
    ...overrides,
  };
}

describe("buildMonthlySeries", () => {
  it("seeds 12 UTC months ending with the current month", () => {
    const series = buildMonthlySeries([], null, 12, now);
    expect(series).toHaveLength(12);
    expect(series[0]).toMatchObject({ year: 2025, month: 11, monthName: "Dec" });
    expect(series[11]).toMatchObject({ year: 2026, month: 10, monthName: "Nov" });
  });

  it("falls back to transactions and excludes transfers", () => {
    const series = buildMonthlySeries(
      [
        { type: "income", amount: 500000, date: "2026-11-02T12:00:00.000Z" },
        { type: "expense", amount: -12000, date: "2026-11-03T12:00:00.000Z" },
        { type: "transfer", amount: -9900, date: "2026-11-04T12:00:00.000Z" },
        { type: "expense", amount: -5000, date: "2026-11-05T12:00:00.000Z", transferGroupId: "g1" },
      ],
      null,
      12,
      now
    );
    expect(series[11]).toMatchObject({ incomeCents: 500000, expenseCents: 12000 });
  });

  it("prefers SQL aggregates so rows beyond the transaction fetch are counted", () => {
    const series = buildMonthlySeries(
      [{ type: "income", amount: 100, date: "2026-11-02T12:00:00.000Z" }],
      aggregates({
        monthlyFlows: [
          { year: 2026, month: 10, incomeCents: 999999, expenseCents: 222 },
          { year: 2026, month: 9, incomeCents: 111, expenseCents: 333 },
        ],
      }),
      12,
      now
    );
    expect(series[11]).toMatchObject({ incomeCents: 999999, expenseCents: 222 });
    expect(series[10]).toMatchObject({ incomeCents: 111, expenseCents: 333 });
  });

  it("labels prior-year months when requested", () => {
    const series = buildMonthlySeries([], null, 12, now, true);
    expect(series[0].monthName).toBe("Dec '25");
  });
});

describe("buildDailySeries", () => {
  it("seeds the requested number of days ending today", () => {
    const series = buildDailySeries([], null, 30, now);
    expect(series).toHaveLength(30);
    expect(series[29]).toMatchObject({ date: "2026-11-15", name: "Nov 15" });
  });

  it("uses daily aggregates and excludes transfers from the fallback", () => {
    const fromAggregates = buildDailySeries(
      [],
      aggregates({ dailyFlows: [{ date: "2026-11-15", incomeCents: 700, expenseCents: 300 }] }),
      30,
      now
    );
    expect(fromAggregates[29]).toMatchObject({ incomeCents: 700, expenseCents: 300 });

    const fromTransactions = buildDailySeries(
      [
        { type: "income", amount: 700, date: "2026-11-15T12:00:00.000Z" },
        { type: "transfer", amount: -300, date: "2026-11-15T13:00:00.000Z" },
      ],
      null,
      30,
      now
    );
    expect(fromTransactions[29]).toMatchObject({ incomeCents: 700, expenseCents: 0 });
  });
});
