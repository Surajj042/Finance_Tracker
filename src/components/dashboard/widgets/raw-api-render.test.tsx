import { describe, it, expect, vi } from "vitest";
import "@testing-library/jest-dom/vitest";
import React from "react";
import { render, screen } from "@testing-library/react";

// Regression: dashboard widgets must render the EXACT raw JSON shapes the
// FastAPI backend returns (embedded account/category objects, ISO date
// strings) — the pre-migration crash was a Category object rendered as a
// React child in RecentTransactionsWidget.

vi.mock("@/components/providers/preferences-provider", () => ({
  usePreferences: () => ({
    formatCurrency: (cents: number) => `$${(cents / 100).toFixed(2)}`,
    currencySymbol: "$",
    numberFormatting: "standard",
    decimalPrecision: "2",
  }),
}));

import { RecentTransactionsWidget } from "./recent-transactions-widget";
import { SummaryWidget } from "./summary-widget";
import { CashFlowWidget } from "./cash-flow-widget";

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
        widget={{ id: "recent-1", type: "recent-transactions", size: "medium", title: "Recent Activity" } as never}
        transactions={rawApiTransactions}
        categories={rawApiCategories}
      />
    );
    expect(screen.getByText(/Whole Foods/)).toBeInTheDocument();
    // Category resolves via the embedded object -> must NOT throw as a React child
    expect(screen.getByText(/Groceries & Food/)).toBeInTheDocument();
  });

  it("renders SummaryWidget with raw API rows", () => {
    render(
      <SummaryWidget
        widget={{ id: "summary-1", type: "summary", size: "large", title: "Summary" } as never}
        transactions={rawApiTransactions}
        accounts={[]}
      />
    );
    // The point is: raw API rows (embedded objects) render without the
    // "Objects are not valid as a React child" crash.
    expect(document.querySelector("a[href='/dashboard/accounts']")).not.toBeNull();
  });

  it("renders CashFlowWidget with raw API rows and aggregates", () => {
    render(
      <CashFlowWidget
        widget={{ id: "cash-1", type: "cash-flow", size: "large", title: "Cash Flow" } as never}
        transactions={rawApiTransactions}
        aggregates={{
          monthlyFlows: [{ year: 2026, month: 10, incomeCents: 500000, expenseCents: 4250 }],
          investmentFlows: [],
          dailyFlows: [{ date: "2026-11-20", incomeCents: 0, expenseCents: 4250 }],
          earliestTransactionDate: "2026-11-19T12:00:00",
        }}
      />
    );
    // The widget no longer renders its own "Cash Flow" title (the dashboard
    // card wrapper owns it to avoid a duplicated heading) — assert the
    // subtitle that always renders inside the widget itself.
    expect(screen.getByText(/Net cash generated over time/i)).toBeInTheDocument();
  });
});
