import { describe, it, expect, vi } from "vitest";
import "@testing-library/jest-dom/vitest";
import React from "react";
import { render, screen } from "@testing-library/react";
import { renderHook } from "@testing-library/react";
import { useKpiCalculations, SingleKpiWidget, KpiCardsWidget } from "./kpi-cards";

vi.mock("@/components/providers/preferences-provider", () => ({
  usePreferences: () => ({
    formatCurrency: (cents: number) => `$${(cents / 100).toFixed(2)}`,
    currencySymbol: "$",
  }),
}));

describe("useKpiCalculations & KPI Widgets", () => {
  const currentPeriod = {
    type: "month",
    month: 10, // November (0-indexed)
    year: 2026,
    label: "November 2026",
  };

  it("returns '—' and hasPriorBalanceData=false when account was created in current month and there are no prior transactions", () => {
    // User scenario: Account created on Nov 2, 2026 with $11,764.22
    // Deduction of $47.06 on Nov 3, 2026 -> balance = $11,717.16 (1171716 cents)
    const accounts = [
      {
        id: "acc-1",
        name: "Main Checking",
        balance: 1171716, // $11,717.16
        isArchived: false,
        createdAt: "2026-11-02T10:00:00.000Z",
      },
    ];

    const currentMonthTransactions = [
      {
        id: "tx-1",
        accountId: "acc-1",
        amount: -4706, // -$47.06 expense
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
    // Established account created on October 15, 2026
    const accounts = [
      {
        id: "acc-1",
        name: "Main Checking",
        balance: 1171716, // $11,717.16
        isArchived: false,
        createdAt: "2026-10-15T10:00:00.000Z",
      },
    ];

    const transactions = [
      {
        id: "tx-1",
        accountId: "acc-1",
        amount: -4706, // -$47.06 expense in Nov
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
    // Net change = -$47.06, baseline = 11717.16 - (-47.06) = 11764.22
    // pct = -47.06 / 11764.22 * 100 = -0.4%
    expect(result.current.balanceTrend).toBe("-0.4%");
    expect(result.current.isBalanceUp).toBe(false);
  });

  it("hasPriorData=true when historical transactions exist before the current month", () => {
    const accounts = [
      {
        id: "acc-1",
        name: "Main Checking",
        balance: 500000,
        isArchived: false,
        createdAt: "2026-11-01T12:00:00.000Z",
      },
    ];

    const allTransactions = [
      {
        id: "tx-old",
        accountId: "acc-1",
        amount: 200000,
        type: "income",
        date: "2026-09-15T12:00:00.000Z", // September transaction
      },
      {
        id: "tx-curr",
        accountId: "acc-1",
        amount: -5000,
        type: "expense",
        date: "2026-11-02T12:00:00.000Z",
      },
    ];

    const { result } = renderHook(() =>
      useKpiCalculations(accounts, [allTransactions[1]], allTransactions, currentPeriod)
    );

    expect(result.current.hasPriorData).toBe(true);
    expect(result.current.hasPriorBalanceData).toBe(true);
  });

  it("renders 'No prior data' instead of 'vs last month' in SingleKpiWidget when no prior data exists", () => {
    const accounts = [
      {
        id: "acc-1",
        name: "Main Checking",
        balance: 1171716,
        isArchived: false,
        createdAt: "2026-11-02T10:00:00.000Z",
      },
    ];

    render(
      <SingleKpiWidget
        type="balance"
        widget={{ id: "w-1", type: "single-kpi", size: "small", title: "Total Balance" }}
        accounts={accounts}
        transactions={[]}
        allTransactions={[]}
        selectedPeriod={currentPeriod}
      />
    );

    expect(screen.getByText("Total Balance")).toBeInTheDocument();
    expect(screen.getByText("$11717.16")).toBeInTheDocument();
    expect(screen.getByText("No prior data")).toBeInTheDocument();
    expect(screen.queryByText("vs last month")).not.toBeInTheDocument();
    expect(screen.queryByText("-0.4%")).not.toBeInTheDocument();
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

  it("renders 'No prior data' in KpiCardsWidget for newly created accounts", () => {
    const accounts = [
      {
        id: "acc-1",
        name: "Main Checking",
        balance: 1171716,
        isArchived: false,
        createdAt: "2026-11-02T10:00:00.000Z",
      },
    ];

    render(
      <KpiCardsWidget
        accounts={accounts}
        transactions={[]}
        allTransactions={[]}
        selectedPeriod={currentPeriod}
      />
    );

    expect(screen.getByText("Total Balance")).toBeInTheDocument();
    expect(screen.getByText("Monthly Spending")).toBeInTheDocument();
    // All 3 cards should show "No prior data" when there is no prior data
    const noPriorBadges = screen.getAllByText("No prior data");
    expect(noPriorBadges.length).toBe(3);
    expect(screen.queryByText("vs last month")).not.toBeInTheDocument();
  });

  it("SingleKpiWidget type='income' shows monthly income even when user has savings accounts", () => {
    const accounts = [
      { id: "acc-1", name: "Savings", type: "Savings", balance: 5000000, isArchived: false, createdAt: "2026-10-01T00:00:00.000Z" },
    ];
    const transactions = [
      { id: "tx-inc", accountId: "acc-1", amount: 120000, type: "income", date: "2026-11-10T10:00:00.000Z" },
    ];

    render(
      <SingleKpiWidget
        type="income"
        widget={{ id: "w-inc", type: "kpi-income", size: "small", title: "Monthly Income" }}
        accounts={accounts}
        transactions={transactions}
        allTransactions={transactions}
        selectedPeriod={currentPeriod}
      />
    );

    expect(screen.getByText("Monthly Income")).toBeInTheDocument();
    expect(screen.getByText("$1200.00")).toBeInTheDocument();
  });

  it("subtracts liabilities correctly from total balance", () => {
    const accounts = [
      { id: "acc-1", name: "Bank", type: "Bank Account", balance: 100000, isArchived: false, createdAt: "2026-10-01T00:00:00.000Z" },
      { id: "acc-2", name: "Credit Card", type: "Credit Card", balance: 30000, isArchived: false, createdAt: "2026-10-01T00:00:00.000Z" },
    ];

    const { result } = renderHook(() =>
      useKpiCalculations(accounts, [], [], currentPeriod)
    );

    // $1,000 asset - $300 liability = $700 net total balance
    expect(result.current.totalBalance).toBe(700);
  });

  it("SingleKpiWidget type='investments' correctly renders formatted investment value instead of default $0.00", () => {
    const accounts = [
      { id: "acc-inv", name: "Brokerage", type: "Investment Account", balance: 500000, isArchived: false, createdAt: "2026-10-01T00:00:00.000Z" },
    ];

    render(
      <SingleKpiWidget
        type="investments"
        widget={{ id: "w-inv", type: "single-kpi", size: "small" } as never}
        accounts={accounts}
        transactions={[]}
        selectedPeriod={currentPeriod}
      />
    );

    expect(screen.getAllByText("Investments").length).toBeGreaterThan(0);
    expect(screen.getByText("$5000.00")).toBeInTheDocument();
  });
});
