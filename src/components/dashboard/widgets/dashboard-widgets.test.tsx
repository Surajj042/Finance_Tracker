import { describe, it, expect, vi } from "vitest";
import "@testing-library/jest-dom/vitest";
import React from "react";
import { fireEvent, render, screen } from "@testing-library/react";
import { GoalsWidget, GoalCardWidget } from "./goal-widget";
import { CategorySpendingWidget } from "./category-spending-widget";
import { WidgetLibraryDialog } from "@/app/dashboard/components/widget-library-dialog";
import { DEFAULT_LAYOUT } from "@/components/dashboard/types";

vi.mock("@/components/providers/preferences-provider", () => ({
  usePreferences: () => ({
    formatCurrency: (cents: number) => `$${(cents / 100).toFixed(2)}`,
    currencySymbol: "$",
    numberFormatting: "standard",
    decimalPrecision: "2",
  }),
}));

describe("Dashboard Widgets Data Binding", () => {
  const categories = [
    { id: "cat-1", name: "Groceries", color: "#10B981", type: "expense" },
    { id: "cat-2", name: "Utilities", color: "#3B82F6", type: "expense" },
  ];

  it("renders GoalsWidget with camelCase goals", () => {
    const goals = [
      {
        id: "goal-1",
        name: "Emergency Fund",
        targetAmount: 500000,
        currentAmount: 150000,
        status: "active",
      },
    ];

    render(
      <GoalsWidget
        widget={{ id: "g-1", type: "active-goals", size: "medium", title: "Savings Goals" } as any}
        goals={goals}
      />
    );

    expect(screen.getByText("Emergency Fund")).toBeInTheDocument();
    expect(screen.getByText(/\$1500\.00/)).toBeInTheDocument();
    expect(screen.getByText(/\$5000\.00/)).toBeInTheDocument();
    expect(screen.queryByText("No active goals")).not.toBeInTheDocument();
  });

  it("renders GoalsWidget with snake_case goals", () => {
    const goals = [
      {
        id: "goal-2",
        name: "Vacation",
        target_amount: 300000,
        current_amount: 100000,
        status: "active",
      },
    ];

    render(
      <GoalsWidget
        widget={{ id: "g-2", type: "active-goals", size: "medium", title: "Savings Goals" } as any}
        goals={goals}
      />
    );

    expect(screen.getByText("Vacation")).toBeInTheDocument();
    expect(screen.getByText(/\$1000\.00/)).toBeInTheDocument();
    expect(screen.getByText(/\$3000\.00/)).toBeInTheDocument();
    expect(screen.queryByText("No active goals")).not.toBeInTheDocument();
  });

  it("renders CategorySpendingWidget with camelCase transactions", () => {
    const transactions = [
      {
        id: "tx-1",
        type: "expense",
        amount: -8500,
        categoryId: "cat-1",
      },
    ];

    render(
      <CategorySpendingWidget
        widget={{ id: "cat-w", type: "category-spending", size: "medium", title: "Category Breakdown" } as any}
        transactions={transactions}
        categories={categories}
      />
    );

    expect(screen.getByText("Groceries")).toBeInTheDocument();
    expect(screen.getAllByText("$85.00").length).toBeGreaterThan(0);
    expect(screen.queryByText("No expenses found")).not.toBeInTheDocument();
  });

  it("renders CategorySpendingWidget with snake_case transactions", () => {
    const transactions = [
      {
        id: "tx-2",
        type: "expense",
        amount: -4500,
        category_id: "cat-2",
      },
    ];

    render(
      <CategorySpendingWidget
        widget={{ id: "cat-w-2", type: "category-spending", size: "medium", title: "Category Breakdown" } as any}
        transactions={transactions}
        categories={categories}
      />
    );

    expect(screen.getByText("Utilities")).toBeInTheDocument();
    expect(screen.getAllByText("$45.00").length).toBeGreaterThan(0);
    expect(screen.queryByText("No expenses found")).not.toBeInTheDocument();
  });

  it("offers quick-add, one-tap-presets, and cycle-progress in WidgetLibraryDialog", () => {
    const onAddWidget = vi.fn();
    render(
      <WidgetLibraryDialog
        open={true}
        onOpenChange={() => {}}
        goals={[]}
        layout={DEFAULT_LAYOUT}
        onAddWidget={onAddWidget}
      />
    );

    fireEvent.click(screen.getByText("Quick Add Transaction Bar"));
    fireEvent.click(screen.getByText("One-Tap Presets"));
    fireEvent.click(screen.getByText("Budget Cycle Pace"));

    expect(onAddWidget).toHaveBeenNthCalledWith(
      1,
      "quick-add",
      "full",
      "Quick Add Transaction Bar",
      undefined
    );
    expect(onAddWidget).toHaveBeenNthCalledWith(
      2,
      "one-tap-presets",
      "full",
      "One-Tap Presets",
      undefined
    );
    expect(onAddWidget).toHaveBeenNthCalledWith(
      3,
      "cycle-progress",
      "full",
      "Budget Cycle Pace",
      undefined
    );
  });
});
