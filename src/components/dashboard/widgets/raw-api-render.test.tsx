import { describe, it, expect, vi } from "vitest";
import "@testing-library/jest-dom/vitest";
import React from "react";
import { render, screen } from "@testing-library/react";

vi.mock("@/components/providers/preferences-provider", () => ({
  usePreferences: () => ({
    formatCurrency: (cents: number) => `$${(cents / 100).toFixed(2)}`,
    currencySymbol: "$",
    numberFormatting: "standard",
    decimalPrecision: "2",
  }),
}));

import {
  RecentTransactionsWidget,
  NetWorthWidget,
  CashFlowWidget,
} from "@/components/dashboard/widgets";

const rawApiTransactions = [
  {
    id: "11111111-1111-1111-1111-111111111111",
    userId: "00000000-0000-0000-0000-000000000000",
    accountId: "22222222-2222-2222-2222-222222222222",
    categoryId: "33333333-3333-3333-3333-333333333333",
    amount: -4250,
    type: "expense",
    date: "2026-11-20T12:00:00",
    merchant: "Whole Foods",
    notes: null,
    status: "completed",
    transferGroupId: null,
    recurringId: null,
    plaidTransactionId: null,
    createdAt: "2026-11-20T12:00:00",
    updatedAt: "2026-11-20T12:00:00",
    account: { id: "22222222-2222-2222-2222-222222222222", name: "Main Checking", type: "checking" },
    category: { id: "33333333-3333-3333-3333-333333333333", name: "Groceries & Food", type: "expense", icon: "Coffee", color: "#38BDF8" },
  },
  {
    id: "44444444-4444-4444-4444-444444444444",
    userId: "00000000-0000-0000-0000-000000000000",
    accountId: "22222222-2222-2222-2222-222222222222",
    categoryId: null,
    amount: 500000,
    type: "income",
    date: "2026-11-19T12:00:00",
    merchant: "Salary",
    notes: null,
    status: "completed",
    transferGroupId: null,
    recurringId: null,
    plaidTransactionId: null,
    createdAt: "2026-11-19T12:00:00",
    updatedAt: "2026-11-19T12:00:00",
    account: { id: "22222222-2222-2222-2222-222222222222", name: "Main Checking", type: "checking" },
    category: null,
  },
  {
    id: "55555555-5555-5555-5555-555555555555",
    userId: "00000000-0000-0000-0000-000000000000",
    accountId: "22222222-2222-2222-2222-222222222222",
    categoryId: null,
    amount: -10000,
    type: "transfer",
    date: "2026-11-18T12:00:00",
    merchant: "Transfer to Savings",
    notes: null,
    status: "completed",
    transferGroupId: "66666666-6666-6666-6666-666666666666",
    recurringId: null,
    plaidTransactionId: null,
    createdAt: "2026-11-18T12:00:00",
    updatedAt: "2026-11-18T12:00:00",
    account: { id: "22222222-2222-2222-2222-222222222222", name: "Main Checking", type: "checking" },
    category: null,
  },
];

const rawApiCategories = [
  { id: "33333333-3333-3333-3333-333333333333", userId: "00000000-0000-0000-0000-000000000000", name: "Groceries & Food", type: "expense", icon: "Coffee", color: "#38BDF8", createdAt: "2026-11-01T00:00:00" },
];

describe("Raw FastAPI JSON render parity (dashboard widgets)", () => {
  it("renders RecentTransactionsWidget with embedded category/account objects", () => {
    render(
      <RecentTransactionsWidget
        transactions={rawApiTransactions}
        categories={rawApiCategories}
      />
    );
    expect(screen.getByText(/Whole Foods/)).toBeInTheDocument();
    expect(screen.getByText(/Groceries & Food/)).toBeInTheDocument();
  });

  it("renders NetWorthWidget with raw API rows and accounts", () => {
    render(
      <NetWorthWidget
        transactions={rawApiTransactions}
        accounts={[
          { id: "22222222-2222-2222-2222-222222222222", name: "Main Checking", type: "checking", balance: 495750, isArchived: false },
        ]}
      />
    );
    expect(screen.getByText("$4957.50")).toBeInTheDocument();
  });

  it("renders CashFlowWidget with raw API rows and aggregates", () => {
    render(
      <CashFlowWidget
        transactions={rawApiTransactions}
        periodTransactions={rawApiTransactions}
        aggregates={{
          monthlyFlows: [{ year: 2026, month: 10, incomeCents: 500000, expenseCents: 4250 }],
          investmentFlows: [],
          dailyFlows: [{ date: "2026-11-20", incomeCents: 0, expenseCents: 4250 }],
          earliestTransactionDate: "2026-11-19T12:00:00",
        }}
      />
    );
    expect(screen.getByText("$4957.50")).toBeInTheDocument();
    expect(screen.getByText("$5000.00")).toBeInTheDocument();
    expect(screen.getByText("$42.50")).toBeInTheDocument();
  });
});
