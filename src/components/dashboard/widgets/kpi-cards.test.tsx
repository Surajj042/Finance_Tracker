import { describe, it, expect, vi } from "vitest";
import "@testing-library/jest-dom/vitest";
import React from "react";
import { render, renderHook, screen } from "@testing-library/react";
import { NetWorthWidget, useKpiCalculations } from "@/components/dashboard/widgets";
import { WidgetSizeProvider } from "@/components/dashboard/widget-size-context";

vi.mock("@/components/providers/preferences-provider", () => ({
  usePreferences: () => ({
    formatCurrency: (cents: number) => `$${(cents / 100).toFixed(2)}`,
    currencySymbol: "$",
  }),
}));

describe("useKpiCalculations & NetWorthWidget", () => {
  const currentPeriod = {
    type: "month",
    month: 10,
    year: 2026,
    label: "November 2026",
  };

  it("returns '—' and hasPriorBalanceData=false when account was created in current month and there are no prior transactions", () => {
    const accounts = [
      {
        id: "acc-1",
        name: "Main Checking",
        balance: 1171716,
        isArchived: false,
        createdAt: "2026-11-02T10:00:00.000Z",
      },
    ];

    const currentMonthTransactions = [
      {
        id: "tx-1",
        accountId: "acc-1",
        amount: -4706,
        type: "expense",
        date: "2026-11-03T14:00:00.000Z",
      },
    ];

    const { result } = renderHook(() =>
      useKpiCalculations(accounts, currentMonthTransactions, currentMonthTransactions, currentPeriod)
    );

    expect(result.current.totalBalance).toBe(11717.16);
    expect(result.current.hasPriorData).toBe(false);
    expect(result.current.hasPriorBalanceData).toBe(false);
    expect(result.current.balanceTrend).toBe("—");
    expect(result.current.hasPriorExpenseData).toBe(false);
    expect(result.current.expenseTrend).toBe("—");
  });

  it("calculates real trend and hasPriorBalanceData=true when account was created before current month", () => {
    const accounts = [
      {
        id: "acc-1",
        name: "Main Checking",
        balance: 1171716,
        isArchived: false,
        createdAt: "2026-10-15T10:00:00.000Z",
      },
    ];

    const transactions = [
      {
        id: "tx-1",
        accountId: "acc-1",
        amount: -4706,
        type: "expense",
        date: "2026-11-03T14:00:00.000Z",
      },
    ];

    const { result } = renderHook(() =>
      useKpiCalculations(accounts, transactions, transactions, currentPeriod)
    );

    expect(result.current.totalBalance).toBe(11717.16);
    expect(result.current.hasPriorData).toBe(true);
    expect(result.current.hasPriorBalanceData).toBe(true);
    expect(result.current.balanceTrend).toBe("-0.4%");
    expect(result.current.isBalanceUp).toBe(false);
  });

  it("uses SQL aggregates when the 150-row transaction fetch is incomplete", () => {
    const accounts = [
      {
        id: "acc-1",
        name: "Main Checking",
        balance: 1000000,
        isArchived: false,
        createdAt: "2025-01-01T12:00:00.000Z",
      },
    ];

    const aggregates = {
      monthlyFlows: [
        { year: 2026, month: 10, incomeCents: 100000, expenseCents: 40000 },
        { year: 2026, month: 9, incomeCents: 80000, expenseCents: 20000 },
      ],
      investmentFlows: [],
      dailyFlows: [],
      earliestTransactionDate: "2025-01-01T12:00:00.000Z",
    };

    const { result } = renderHook(() =>
      useKpiCalculations(accounts, [], [], currentPeriod, aggregates)
    );

    expect(result.current.hasPriorData).toBe(true);
    expect(result.current.currentExpense).toBe(400);
    expect(result.current.expenseTrend).toBe("+100.0%");
    expect(result.current.isExpenseDown).toBe(false);
  });

  it("subtracts liabilities correctly from total balance and NetWorthWidget", () => {
    const accounts = [
      { id: "acc-1", name: "Bank", type: "Bank Account", balance: 100000, isArchived: false, createdAt: "2026-10-01T00:00:00.000Z" },
      { id: "acc-2", name: "Credit Card", type: "Credit Card", balance: 30000, isArchived: false, createdAt: "2026-10-01T00:00:00.000Z" },
    ];

    const { result } = renderHook(() =>
      useKpiCalculations(accounts, [], [], currentPeriod)
    );
    expect(result.current.totalBalance).toBe(700);

    render(
      <WidgetSizeProvider widgetType="net-worth" w={4} h={2} breakpoint="desktop" containerEl={null} overrideTier="S">
        <NetWorthWidget accounts={accounts} transactions={[]} selectedPeriod={currentPeriod} />
      </WidgetSizeProvider>
    );
    expect(screen.getByText("$700.00")).toBeInTheDocument();
  });
});
