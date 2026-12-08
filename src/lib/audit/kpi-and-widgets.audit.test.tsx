import { describe, expect, it, vi } from "vitest";
import React from "react";
import { fireEvent, render, renderHook, screen } from "@testing-library/react";
import { act } from "react";
import golden from "../../../tests/golden/golden-ledger.json";
import { useDashboardData } from "@/app/(workspace)/dashboard/use-dashboard-data";
import { useKpiCalculations } from "@/components/dashboard/widgets/kpi-calculations";
import { BudgetProgressWidget } from "@/components/dashboard/widgets/safe-to-spend-and-budget-widgets";
import { CategorySpendingWidget, CashFlowWidget } from "@/components/dashboard/widgets/cash-flow-and-spending-widgets";
import { MonthlyRecapWidget } from "@/components/dashboard/widgets/goals-wealth-insights-widgets";
import { ForecastSection } from "@/components/reports/forecast-section";
import { GoalCardItem } from "@/components/goals/goal-card-item";
import { WidgetSizeProvider } from "@/components/dashboard/widget-size-context";
import { PreferencesProvider } from "@/components/providers/preferences-provider";

const AnyWidgetSizeProvider = WidgetSizeProvider as React.ComponentType<any>;

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }),
}));

const mockForecastPayload = {
  history: [{ month: "2026-10", income: 0, expense: 50000 }], // Rs. 500.00
  forecast: {
    month: "2026-11",
    amount: 50000,
    method: "wma",
    confidence: "medium",
    perCategory: [],
  },
  pace: {
    daysElapsed: 10,
    daysInMonth: 30,
    spentSoFar: 20000,
    projectedTotal: 60000,
    budgetAlerts: [],
  },
  narrative: "Steady.",
  aiAvailable: false,
};

vi.mock("@/app/(workspace)/dashboard/actions/ai-actions", () => ({
  getForecast: vi.fn(async () => mockForecastPayload),
}));

// Render Recharts YAxis tickFormatter directly in JSDOM so tick formatting is verified deterministically
vi.mock("recharts", async () => {
  const actual = await vi.importActual<typeof import("recharts")>("recharts");
  return {
    ...actual,
    ResponsiveContainer: ({ children }: { children: React.ReactElement<{ width?: number; height?: number }> }) =>
      React.createElement(
        "div",
        { style: { width: 500, height: 300 } },
        React.isValidElement(children)
          ? React.cloneElement(children, { width: 500, height: 300 })
          : children
      ),
    YAxis: ({ tickFormatter }: { tickFormatter?: (val: number) => string }) =>
      React.createElement(
        "span",
        { "data-testid": "yaxis-tick" },
        tickFormatter ? tickFormatter(50000) : ""
      ),
  };
});

describe("AUD KPI Calculations & Widgets against Golden Ledger", () => {
  const accounts = golden.accounts.map((a) => ({
    id: a.id,
    name: a.name,
    type: a.type,
    balance: golden.expected.endingBalances[a.id as keyof typeof golden.expected.endingBalances].value,
    isArchived: a.isArchived,
    creditLimit: a.creditLimit,
    createdAt: "2026-01-01T12:00:00",
  }));

  const transactions = golden.transactions.map((t) => ({
    id: t.id,
    accountId: t.account,
    categoryId: t.category,
    type: t.type,
    amount: t.amount,
    date: t.date,
    merchant: t.merchant,
    transferGroupId: t.transferGroupId,
  }));

  it("matches golden Net Worth, Oct/Nov calendar flows, and custom cycle 25 flows", () => {
    const wrapper = ({ children }: { children: React.ReactNode }) =>
      React.createElement(PreferencesProvider, null, children);

    const { result: novStd } = renderHook(
      () =>
        useKpiCalculations(accounts, transactions, transactions, {
          type: "month",
          year: 2026,
          month: 10, // 0-indexed Nov
          cycleConfig: { cycleStartDay: 1, shiftWeekendToFriday: false },
        }),
      { wrapper }
    );

    expect(Math.round(novStd.current.totalBalance * 100)).toBe(
      golden.expected.netWorth.netWorth.value
    );
    expect(Math.round(novStd.current.currentIncome * 100)).toBe(
      golden.expected.calendarMonths["2026-11"].income.value
    );
    expect(Math.round(novStd.current.currentExpense * 100)).toBe(
      golden.expected.calendarMonths["2026-11"].expense.value
    );

    const { result: novCustom } = renderHook(
      () =>
        useKpiCalculations(accounts, transactions, transactions, {
          type: "cycle",
          year: 2026,
          month: 10,
          cycleConfig: golden.cycleConfig,
        }),
      { wrapper }
    );

    expect(Math.round(novCustom.current.currentIncome * 100)).toBe(
      golden.expected.customCycle_2026_10_25_to_2026_11_24.income.value
    );
    expect(Math.round(novCustom.current.currentExpense * 100)).toBe(
      golden.expected.customCycle_2026_10_25_to_2026_11_24.expense.value
    );
  });

  it("AUD-018: useKpiCalculations investmentTrend excludes savings account flows when investmentValue only counts invest accounts", () => {
    const invAccounts = [
      { id: "inv-1", name: "NEPSE Broker", type: "investment", balance: 500_000, isArchived: false, createdAt: "2026-01-01T12:00:00" },
      { id: "sav-1", name: "Savings", type: "savings", balance: 500_000, isArchived: false, createdAt: "2026-01-01T12:00:00" },
    ];
    const savTx = [
      { id: "tx-sav", accountId: "sav-1", type: "income", amount: 200_000, date: "2026-11-10T12:00:00Z" },
    ];
    const aggregates = {
      monthlyFlows: [{ year: 2026, month: 10, incomeCents: 200_000, expenseCents: 0 }],
      investmentFlows: [],
      dailyFlows: [],
      monthlyBreakdowns: [{ year: 2026, month: 10, accountId: "sav-1", categoryId: null, incomeCents: 200_000, expenseCents: 0 }],
      earliestTransactionDate: "2026-01-01T12:00:00Z",
    };
    const wrapper = ({ children }: { children: React.ReactNode }) =>
      React.createElement(PreferencesProvider, null, children);

    const { result: fromAggs } = renderHook(
      () =>
        useKpiCalculations(invAccounts, savTx, savTx, { type: "month", year: 2026, month: 10 }, aggregates),
      { wrapper }
    );
    expect(fromAggs.current.investmentTrend).toBe("+0.0%");

    const { result: fromFallback } = renderHook(
      () =>
        useKpiCalculations(invAccounts, savTx, savTx, { type: "month", year: 2026, month: 10 }, null),
      { wrapper }
    );
    expect(fromFallback.current.investmentTrend).toBe("+0.0%");
  });

  it("AUD-024: useKpiCalculations honors 'all', 'ytd', and 'last30days' periods instead of falling back to getCurrentCycle", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-11-20T12:00:00Z"));
    try {
      const wrapper = ({ children }: { children: React.ReactNode }) =>
        React.createElement(PreferencesProvider, null, children);

      const { result: allRes } = renderHook(
        () =>
          useKpiCalculations(accounts, transactions, transactions, {
            type: "all",
            label: "All Time",
          }),
        { wrapper }
      );
      expect(Math.round(allRes.current.currentIncome * 100)).toBe(
        golden.expected.allTime.income.value
      );
      expect(allRes.current.hasPriorData).toBe(false);

      const { result: ytdRes } = renderHook(
        () =>
          useKpiCalculations(accounts, transactions, transactions, {
            type: "ytd",
            year: 2026,
            month: 10,
            label: "YTD 2026",
          }),
        { wrapper }
      );
      expect(Math.round(ytdRes.current.currentIncome * 100)).toBe(
        golden.expected.allTime.income.value
      );

      const { result: last30Res } = renderHook(
        () =>
          useKpiCalculations(accounts, transactions, transactions, {
            type: "last30days",
            year: 2026,
            month: 10,
            label: "Last 30 Days",
          }),
        { wrapper }
      );
      // Nov 20 minus 30 days = Oct 21 .. Nov 20 (excludes Oct 1..20, includes Oct 25+ & Nov txns <= Nov 20)
      expect(last30Res.current.currentExpense).toBeGreaterThan(0);
      expect(Math.round(last30Res.current.currentIncome * 100)).toBeLessThanOrEqual(
        golden.expected.allTime.income.value
      );
    } finally {
      vi.useRealTimers();
    }
  });

  it("AUD-002: ForecastSection YAxis formats minor units as Rs. 500 (not रू50k) for 50000 minor units", async () => {
    render(
      React.createElement(
        PreferencesProvider,
        null,
        React.createElement(ForecastSection)
      )
    );

    fireEvent.click(screen.getByRole("button", { name: /compute forecast/i }));
    const tick = await screen.findByTestId("yaxis-tick");
    // 50000 minor units = Rs. 500; buggy formatter produces "रू50k"
    expect(tick.textContent).toBe("Rs. 500");
  });

  it("AUD-023: BudgetProgressWidget Tier S does not render double-negative '-Rs. 50.00 over budget' and shows uncapped 125%", () => {
    render(
      React.createElement(
        PreferencesProvider,
        null,
        React.createElement(
          AnyWidgetSizeProvider,
          { widgetType: "budget-progress", w: 2, h: 2, breakpoint: "desktop", containerEl: null, overrideTier: "S" },
          React.createElement(BudgetProgressWidget as React.ComponentType<Record<string, unknown>>, {
            budgets: [{ id: "b1", categoryId: "dining", amount: 20000, spent: 25000, period: "monthly" }],
            categories: [{ id: "dining", name: "Dining", type: "expense" }],
            transactions: [
              { id: "t1", categoryId: "dining", type: "expense", amount: -25000, date: "2026-11-10T12:00:00" },
            ],
            selectedPeriod: {
              type: "cycle",
              year: 2026,
              month: 10,
              start: "2026-11-01",
              end: "2026-11-30",
            },
          })
        )
      )
    );

    expect(document.body.textContent).not.toContain("-Rs. 50.00");
    expect(document.body.textContent).toContain("Rs. 50.00");
    expect(document.body.textContent).toContain("125% spent");
  });

  it("AUD-025: GoalCardItem does not render uncompleted 99.65% goal as '100%'", () => {
    render(
      React.createElement(
        PreferencesProvider,
        null,
        React.createElement(GoalCardItem, {
          index: 0,
          goal: {
            id: "g1",
            name: "Emergency Fund",
            categoryName: "Savings",
            targetAmount: 2000000,
            currentAmount: 1993000,
            saved: 19930,
            target: 20000,
            remaining: 70,
            percent: 99.65,
            computedStatus: "Active",
          },
          onEdit: () => {},
          onDelete: () => {},
          onAddMoney: () => {},
        })
      )
    );

    expect(screen.queryByText("100%")).toBeNull();
    expect(screen.getByText("99%")).toBeTruthy();
  });

  it("AUD-008: BudgetProgressWidget does not mix current-cycle b.spent when viewing a prior cycle with zero transactions", () => {
    render(
      React.createElement(
        PreferencesProvider,
        null,
        React.createElement(
          AnyWidgetSizeProvider,
          { widgetType: "budget-progress", w: 4, h: 3, breakpoint: "desktop", containerEl: null, overrideTier: "M" },
          React.createElement(BudgetProgressWidget as React.ComponentType<Record<string, unknown>>, {
            // b.spent = 25000 is from current cycle, but selectedPeriod is a historical month with 0 txns
            budgets: [{ id: "b1", categoryId: "dining", amount: 20000, spent: 25000, period: "monthly" }],
            categories: [{ id: "dining", name: "Dining", type: "expense" }],
            transactions: [],
            selectedPeriod: {
              type: "cycle",
              year: 2026,
              month: 0,
              start: "2026-01-01",
              end: "2026-01-31",
            },
          })
        )
      )
    );

    // Expect Rs. 0.00 spent in Jan 2026, NOT Rs. 250.00 from b.spent!
    expect(document.body.textContent).not.toContain("Rs. 250.00");
  });

  it("AUD-008: CategorySpendingWidget uses aggregates.dailyBreakdowns when transactions slice omits older cycle rows", () => {
    render(
      React.createElement(
        PreferencesProvider,
        null,
        React.createElement(
          AnyWidgetSizeProvider,
          { widgetType: "category-spending", w: 4, h: 3, breakpoint: "desktop", containerEl: null, overrideTier: "M" },
          React.createElement(CategorySpendingWidget as React.ComponentType<Record<string, unknown>>, {
            transactions: [],
            categories: [{ id: "groceries", name: "Groceries", type: "expense", color: "#22c55e" }],
            selectedPeriod: {
              type: "cycle",
              year: 2026,
              month: 10,
              start: "2026-11-01",
              end: "2026-11-30",
              label: "Nov 2026",
            },
            aggregates: {
              monthlyFlows: [{ year: 2026, month: 10, incomeCents: 0, expenseCents: 75000 }],
              investmentFlows: [],
              dailyFlows: [{ date: "2026-11-05", incomeCents: 0, expenseCents: 75000 }],
              dailyBreakdowns: [
                { date: "2026-11-05", accountId: "a1", categoryId: "groceries", incomeCents: 0, expenseCents: 75000 },
              ],
              monthlyBreakdowns: [
                { year: 2026, month: 10, accountId: "a1", categoryId: "groceries", incomeCents: 0, expenseCents: 75000 },
              ],
              dailyWindowStart: "2025-10-01",
              earliestTransactionDate: "2026-11-05T12:00:00Z",
            },
          })
        )
      )
    );

    expect(document.body.textContent).toContain("Groceries");
    expect(document.body.textContent).toContain("Rs. 750.00");
  });

  it("AUD-008: MonthlyRecapWidget topCategory uses aggregates.dailyBreakdowns beyond 150-row slice", () => {
    render(
      React.createElement(
        PreferencesProvider,
        null,
        React.createElement(
          AnyWidgetSizeProvider,
          { widgetType: "monthly-recap", w: 4, h: 3, breakpoint: "desktop", containerEl: null, overrideTier: "M" },
          React.createElement(MonthlyRecapWidget as React.ComponentType<Record<string, unknown>>, {
            transactions: [],
            categories: [{ id: "groceries", name: "Groceries", type: "expense" }],
            selectedPeriod: {
              type: "cycle",
              year: 2026,
              month: 10,
              start: "2026-11-01",
              end: "2026-11-30",
              label: "Nov 2026",
            },
            aggregates: {
              monthlyFlows: [{ year: 2026, month: 9, incomeCents: 100000, expenseCents: 75000 }],
              investmentFlows: [],
              dailyFlows: [{ date: "2026-10-12", incomeCents: 100000, expenseCents: 75000 }],
              dailyBreakdowns: [
                { date: "2026-10-12", accountId: "a1", categoryId: "groceries", incomeCents: 0, expenseCents: 75000 },
              ],
              monthlyBreakdowns: [
                { year: 2026, month: 9, accountId: "a1", categoryId: "groceries", incomeCents: 0, expenseCents: 75000 },
              ],
              dailyWindowStart: "2025-10-01",
              earliestTransactionDate: "2026-10-12T12:00:00Z",
            },
          })
        )
      )
    );

    expect(document.body.textContent).toContain("Groceries");
  });

  it("AUD-008: useDashboardData keeps scopedAggregates & categoryScopedAggregates populated via breakdowns", () => {
    const wrapper = ({ children }: { children: React.ReactNode }) =>
      React.createElement(PreferencesProvider, null, children);

    const { result } = renderHook(
      () =>
        useDashboardData({
          accounts: [
            { id: "a1", type: "checking" },
            { id: "a2", type: "savings" },
          ],
          transactions: [],
          profile: { preferences: { defaultAccountFilter: "account:a2" } },
          aggregates: {
            monthlyFlows: [{ year: 2026, month: 10, incomeCents: 100000, expenseCents: 60000 }],
            investmentFlows: [{ year: 2026, month: 10, incomeCents: 30000, expenseCents: 10000 }],
            dailyFlows: [{ date: "2026-11-10", incomeCents: 100000, expenseCents: 60000 }],
            monthlyBreakdowns: [
              { year: 2026, month: 10, accountId: "a1", categoryId: "dining", incomeCents: 70000, expenseCents: 50000 },
              { year: 2026, month: 10, accountId: "a2", categoryId: "groceries", incomeCents: 30000, expenseCents: 10000 },
            ],
            dailyBreakdowns: [
              { date: "2026-11-10", accountId: "a1", categoryId: "dining", incomeCents: 70000, expenseCents: 50000 },
              { date: "2026-11-10", accountId: "a2", categoryId: "groceries", incomeCents: 30000, expenseCents: 10000 },
            ],
            accountEarliestDates: { a1: "2025-01-01T12:00:00Z", a2: "2026-11-05T12:00:00Z" },
            dailyWindowStart: "2025-10-01",
            earliestTransactionDate: "2025-01-01T12:00:00Z",
          },
        }),
      { wrapper }
    );

    expect(result.current.scopedAggregates?.monthlyFlows).toEqual([
      { year: 2026, month: 10, incomeCents: 30000, expenseCents: 10000 },
    ]);
    expect(result.current.scopedAggregates?.earliestTransactionDate).toBe("2026-11-05T12:00:00Z");

    act(() => {
      result.current.toggleCategoryFilter("dining");
    });
    expect(result.current.categoryScopedAggregates?.dailyFlows).toEqual([]);
  });

  it("AUD-011: BudgetProgressWidget scopes weekly budgets to trailing 7-day week window", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-11-20T12:00:00Z"));
    try {
      render(
        React.createElement(
          PreferencesProvider,
          null,
          React.createElement(
            AnyWidgetSizeProvider,
            { widgetType: "budget-progress", w: 4, h: 3, breakpoint: "desktop", containerEl: null, overrideTier: "M" },
            React.createElement(BudgetProgressWidget as React.ComponentType<Record<string, unknown>>, {
              budgets: [{ id: "b-w", categoryId: "coffee", amount: 5000, period: "weekly", spent: 4000 }],
              categories: [{ id: "coffee", name: "Coffee", type: "expense" }],
              transactions: [
                { id: "t-w1", categoryId: "coffee", type: "expense", amount: -4000, date: "2026-11-02T12:00:00Z" },
                { id: "t-w3", categoryId: "coffee", type: "expense", amount: -4000, date: "2026-11-20T12:00:00Z" },
              ],
              selectedPeriod: {
                type: "cycle",
                year: 2026,
                month: 10,
                start: "2026-11-01",
                end: "2026-11-30",
              },
            })
          )
        )
      );

      // Week 1 (Nov 2) + Week 3 (Nov 20) would be Rs. 80.00 under monthly scan; 7-day week ending Nov 20 is Rs. 40.00!
      expect(document.body.textContent).toContain("Rs. 40.00");
      expect(document.body.textContent).not.toContain("Rs. 80.00");
      expect(document.body.textContent).toContain("Weekly");
    } finally {
      vi.useRealTimers();
    }
  });

  it("AUD-017: useKpiCalculations returns 0 on an empty cycle instead of leaking prior transactions", () => {
    const wrapper = ({ children }: { children: React.ReactNode }) =>
      React.createElement(PreferencesProvider, null, children);
    const oldTx = [
      { id: "old-1", type: "income", amount: 500_000, date: "2026-01-05T12:00:00Z" },
      { id: "old-2", type: "expense", amount: -100_000, date: "2026-01-06T12:00:00Z" },
    ];
    const { result } = renderHook(
      () =>
        useKpiCalculations(accounts, oldTx, oldTx, { type: "month", year: 2026, month: 6 }),
      { wrapper }
    );
    expect(result.current.currentIncome).toBe(0);
    expect(result.current.currentExpense).toBe(0);
  });

  it("AUD-033 / 2.A: CashFlowWidget preserves unclamped negative savings rates below -100%", () => {
    const negTx = [
      { id: "cf-1", type: "income", amount: 100_000, date: "2026-11-10T12:00:00Z" },
      { id: "cf-2", type: "expense", amount: -250_000, date: "2026-11-11T12:00:00Z" },
    ];
    render(
      React.createElement(
        PreferencesProvider,
        null,
        React.createElement(
          AnyWidgetSizeProvider,
          { widgetType: "cash-flow", w: 6, h: 4, breakpoint: "desktop", containerEl: null, overrideTier: "L" },
          React.createElement(CashFlowWidget as React.ComponentType<Record<string, unknown>>, {
            transactions: negTx,
            periodTransactions: negTx,
          })
        )
      )
    );
    expect(document.body.textContent).toContain("-150.0%");
  });
});
