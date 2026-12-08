import { describe, it, expect, vi } from "vitest";
import "@testing-library/jest-dom/vitest";
import React from "react";
import { fireEvent, render, screen } from "@testing-library/react";
import {
  AccountsOverviewWidget,
  BudgetProgressWidget,
  CategorySpendingWidget,
  IouSummaryWidget,
  RecentTransactionsWidget,
  SafeToSpendWidget,
  SavingsGoalsWidget,
  UpcomingBillsWidget,
} from "./index";
import { WidgetSizeProvider } from "@/components/dashboard/widget-size-context";
import { AddWidgetDrawer } from "@/app/(workspace)/dashboard/components/add-widget-drawer";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }),
}));

vi.mock("@/components/providers/preferences-provider", () => ({
  usePreferences: () => ({
    formatCurrency: (cents: number) => `$${(cents / 100).toFixed(2)}`,
    currency: "USD",
    currencySymbol: "$",
    numberFormatting: "comma",
    decimalPrecision: "2",
    preferences: { currency: "USD", numberFormatting: "comma", decimalPrecision: "2" },
  }),
}));

vi.mock("@/components/layout/nav-shell", () => ({
  useQuickActions: () => ({ openAddGoal: vi.fn(), openAddTransaction: vi.fn() }),
  useNavPlacement: () => ({ navPlacement: "side" }),
}));

describe("Dashboard v2 Widgets & Size Tiers", () => {
  const categories = [
    { id: "cat-1", name: "Groceries", color: "#10B981", type: "expense" },
    { id: "cat-2", name: "Utilities", color: "#3B82F6", type: "expense" },
  ];

  it("renders SavingsGoalsWidget with camelCase and snake_case goals", () => {
    const { rerender } = render(
      <WidgetSizeProvider widgetType="savings-goals" w={6} h={3} breakpoint="desktop" containerEl={null} overrideTier="M">
        <SavingsGoalsWidget
          goals={[
            {
              id: "goal-1",
              name: "Emergency Fund",
              targetAmount: 500000,
              currentAmount: 150000,
              status: "active",
            },
          ]}
        />
      </WidgetSizeProvider>
    );

    expect(screen.getByText("Emergency Fund")).toBeInTheDocument();
    expect(screen.getByText("$1500.00")).toBeInTheDocument();
    expect(screen.getByText("$5000.00")).toBeInTheDocument();

    rerender(
      <WidgetSizeProvider widgetType="savings-goals" w={6} h={3} breakpoint="desktop" containerEl={null} overrideTier="M">
        <SavingsGoalsWidget
          goals={[
            {
              id: "goal-2",
              name: "Vacation",
              target_amount: 300000,
              current_amount: 100000,
              status: "active",
            },
          ]}
        />
      </WidgetSizeProvider>
    );

    expect(screen.getByText("Vacation")).toBeInTheDocument();
    expect(screen.getByText("$1000.00")).toBeInTheDocument();
  });

  it("adapts CategorySpendingWidget across XS and M tiers", () => {
    const transactions = [
      { id: "tx-1", type: "expense", amount: -8500, categoryId: "cat-1" },
      { id: "tx-2", type: "expense", amount: -4500, category_id: "cat-2" },
    ];

    const { rerender } = render(
      <WidgetSizeProvider widgetType="category-spending" w={3} h={1} breakpoint="desktop" containerEl={null} overrideTier="XS">
        <CategorySpendingWidget transactions={transactions} categories={categories} />
      </WidgetSizeProvider>
    );

    expect(screen.getByText("$85.00")).toBeInTheDocument();
    expect(screen.getByText(/Groceries \(65% of spend\)/)).toBeInTheDocument();

    rerender(
      <WidgetSizeProvider widgetType="category-spending" w={6} h={3} breakpoint="desktop" containerEl={null} overrideTier="M">
        <CategorySpendingWidget transactions={transactions} categories={categories} />
      </WidgetSizeProvider>
    );

    expect(screen.getAllByText("Groceries").length).toBeGreaterThan(0);
    expect(screen.getByText("Utilities")).toBeInTheDocument();
  });

  it("renders BudgetProgressWidget overspend state and UpcomingBillsWidget overdue state", () => {
    render(
      <>
        <WidgetSizeProvider widgetType="budget-progress" w={4} h={3} breakpoint="desktop" containerEl={null} overrideTier="M">
          <BudgetProgressWidget
            budgets={[{ id: "b1", userId: "u1", categoryId: "cat-1", amount: 5000, period: "monthly", createdAt: "", updatedAt: "", spent: 7500 }]}
            categories={categories}
            transactions={[]}
          />
        </WidgetSizeProvider>
        <WidgetSizeProvider widgetType="upcoming-bills" w={4} h={3} breakpoint="desktop" containerEl={null} overrideTier="M">
          <UpcomingBillsWidget
            recurring={[
              {
                id: "r1",
                userId: "u1",
                accountId: "a1",
                amount: 1999,
                type: "expense",
                frequency: "monthly",
                startDate: "2026-01-01",
                nextDate: "2020-01-01",
                status: "active",
                merchant: "Netflix",
                createdAt: "",
                updatedAt: "",
              },
            ]}
          />
        </WidgetSizeProvider>
      </>
    );

    expect(screen.getByText("1 overspent")).toBeInTheDocument();
    expect(screen.getByText("Netflix")).toBeInTheDocument();
    expect(screen.getByText("1 overdue")).toBeInTheDocument();
  });

  it("exposes search and category filter chips in RecentTransactionsWidget at L/XL tier", () => {
    const transactions = [
      { id: "1", merchant: "Blue Bottle", amount: -650, type: "expense", categoryId: "cat-1", date: "2026-11-10" },
      { id: "2", merchant: "City Power", amount: -9200, type: "expense", categoryId: "cat-2", date: "2026-11-09" },
    ];

    render(
      <WidgetSizeProvider widgetType="recent-transactions" w={8} h={4} breakpoint="desktop" containerEl={null} overrideTier="XL">
        <RecentTransactionsWidget transactions={transactions} categories={categories} />
      </WidgetSizeProvider>
    );

    const search = screen.getByLabelText("Filter recent transactions");
    fireEvent.change(search, { target: { value: "Power" } });
    expect(screen.getByText("City Power")).toBeInTheDocument();
    expect(screen.queryByText("Blue Bottle")).not.toBeInTheDocument();
  });

  it("renders SafeToSpendWidget, AccountsOverviewWidget, IouSummaryWidget empty states cleanly", () => {
    render(
      <>
        <SafeToSpendWidget accounts={[]} transactions={[]} budgets={[]} goals={[]} />
        <AccountsOverviewWidget accounts={[]} />
        <IouSummaryWidget ious={[]} />
      </>
    );

    expect(screen.getByText("Set up safe-to-spend")).toBeInTheDocument();
    expect(screen.getByText("No active accounts")).toBeInTheDocument();
    expect(screen.getByText("No open IOUs")).toBeInTheDocument();
  });

  it("lists unplaced widgets with live preview and triggers onAddWidget in AddWidgetDrawer", () => {
    const onAddWidget = vi.fn();
    render(
      <AddWidgetDrawer
        open={true}
        onOpenChange={() => {}}
        breakpoint="desktop"
        placedTypes={new Set(["net-worth"])}
        onAddWidget={onAddWidget}
        widgetData={{
          accounts: [],
          categories: [],
          transactions: [],
          filteredAccounts: [],
          filteredTransactions: [],
          accountScopedTransactions: [],
          scopedAggregates: null,
          aggregates: null,
          selectedPeriod: { type: "month", month: 10, year: 2026, label: "Nov 2026" },
          effectiveBudgetCycle: { cycleStartDay: 1, shiftWeekendToFriday: false },
          goals: [],
          budgets: [],
          recurring: [],
          ious: [],
          anomalies: [],
          holdings: [],
          nepseMarket: null,
          dismissedSuggestions: [],
        }}
      />
    );

    expect(screen.getByText("Live Preview")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Add Quick Add" }));
    expect(onAddWidget).toHaveBeenCalledWith("quick-add");
  });
});
