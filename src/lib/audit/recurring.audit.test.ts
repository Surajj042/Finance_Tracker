import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import React from "react";
import { parseISO } from "date-fns";
import { render, screen } from "@testing-library/react";
import { calculateNextRecurringDate, expandRecurringDueDates } from "../financial";
import { RecurringTransactionsGrid } from "@/components/transactions/recurring-transactions-grid";
import { UpcomingBillsWidget } from "@/components/dashboard/widgets/activity-and-bills-widgets";
import { SafeToSpendWidget } from "@/components/dashboard/widgets/safe-to-spend-and-budget-widgets";
import { WidgetSizeProvider } from "@/components/dashboard/widget-size-context";
import { PreferencesProvider } from "@/components/providers/preferences-provider";

const AnyPreferencesProvider = PreferencesProvider as React.ComponentType<any>;
const AnyWidgetSizeProvider = WidgetSizeProvider as React.ComponentType<any>;

// Mock next/navigation for widget tests
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }),
}));

describe("AUD Recurring & Upcoming Bills", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-11-01T12:00:00Z"));
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("recovers 31st and leap day Feb 29 across months and years", () => {
    const start31 = new Date("2024-01-31T12:00:00Z");
    const feb29 = calculateNextRecurringDate(start31, "monthly", start31);
    expect(feb29.toISOString()).toBe("2024-02-29T12:00:00.000Z");
    const mar31 = calculateNextRecurringDate(feb29, "monthly", start31);
    expect(mar31.toISOString()).toBe("2024-03-31T12:00:00.000Z");

    const leapStart = new Date("2024-02-29T12:00:00Z");
    const y2025 = calculateNextRecurringDate(leapStart, "yearly", leapStart);
    expect(y2025.toISOString()).toBe("2025-02-28T12:00:00.000Z");
    const y2028 = calculateNextRecurringDate(
      new Date("2027-02-28T12:00:00Z"),
      "yearly",
      leapStart
    );
    expect(y2028.toISOString()).toBe("2028-02-29T12:00:00.000Z");
  });

  it("AUD-016: UpcomingBillsWidget counts all weekly occurrences within 30 days and separates overdue from upcoming", () => {
    // Weekly bill of Rs. 100 (10000 minor) due tomorrow (2026-11-02) occurs 5 times in 30 days
    // (Nov 2, 9, 16, 23, 30) = Rs. 500, not Rs. 100!
    // Plus an overdue bill of Rs. 200 due 2026-10-29 should not inflate dueWeekCents/dueMonthCents.
    const recurring = [
      {
        id: "rec-weekly",
        userId: "u1",
        accountId: "a1",
        categoryId: "c1",
        amount: -10000,
        type: "expense",
        merchant: "Weekly Milk",
        frequency: "weekly",
        startDate: "2026-10-01T12:00:00",
        nextDate: "2026-11-02T12:00:00",
        status: "active",
      },
      {
        id: "rec-overdue",
        userId: "u1",
        accountId: "a1",
        categoryId: "c1",
        amount: -20000,
        type: "expense",
        merchant: "Overdue Rent",
        frequency: "monthly",
        startDate: "2026-09-29T12:00:00",
        nextDate: "2026-10-29T12:00:00",
        status: "active",
      },
    ];

    render(
      React.createElement(
        PreferencesProvider,
        null,
        React.createElement(
          AnyWidgetSizeProvider,
          { widgetType: "upcoming-bills", w: 4, h: 3, breakpoint: "desktop", containerEl: null, overrideTier: "M" },
          React.createElement(UpcomingBillsWidget as React.ComponentType<Record<string, unknown>>, {
            recurring,
            categories: [{ id: "c1", name: "Bills", type: "expense" }],
          })
        )
      )
    );

    // Now UpcomingBillsWidget shows 5 weekly hits (Rs. 500.00) and keeps Rs. 200 overdue separate
    const body = document.body.textContent || "";
    expect(body).toContain("Rs. 500.00");
    expect(body).not.toContain("Rs. 300.00");

    // SafeToSpendWidget agrees with all 5 weekly occurrences remaining inside November cycle
    expect(
      expandRecurringDueDates(recurring[0], "2026-11-01", "2026-11-30")
    ).toEqual(["2026-11-02", "2026-11-09", "2026-11-16", "2026-11-23", "2026-11-30"]);
    const { container } = render(
      React.createElement(
        PreferencesProvider,
        null,
        React.createElement(
          AnyWidgetSizeProvider,
          { widgetType: "safe-to-spend", w: 4, h: 3, breakpoint: "desktop", containerEl: null, overrideTier: "M" },
          React.createElement(SafeToSpendWidget as React.ComponentType<Record<string, unknown>>, {
            accounts: [{ id: "a1", name: "Cash", type: "checking", balance: 100000, isArchived: false }],
            transactions: [],
            budgets: [{ id: "b1", userId: "u1", categoryId: "c1", amount: 100000, period: "monthly", createdAt: "", updatedAt: "", spent: 0 }],
            goals: [],
            recurring,
          })
        )
      )
    );
    // 100000 budget - 5 * 10000 upcoming weekly bills = 50000 (Rs. 500.00 safe to spend)
    expect(container.textContent || "").toContain("Rs. 500.00");
  });

  it("AUD-034: RecurringTransactionsGrid interprets naive-UTC nextDate in user timezone", () => {
    const recurring = [
      {
        id: "r-tz",
        merchant: "Tokyo Hosting",
        categoryId: "c1",
        frequency: "monthly",
        status: "active",
        type: "expense",
        amount: -10000,
        nextDate: "2026-11-30T20:00:00",
      },
    ];
    const { container } = render(
      React.createElement(
        AnyPreferencesProvider,
        { initialPreferences: { timezone: "Asia/Kathmandu" } },
        React.createElement(RecurringTransactionsGrid, {
          recurringTransactions: recurring,
          categories: [{ id: "c1", name: "Bills" }],
          onSelectRecurring: vi.fn(),
        })
      )
    );
    const dec1Text = parseISO("2026-12-01").toLocaleDateString();
    expect(container.textContent || "").toContain(dec1Text);
  });
});
