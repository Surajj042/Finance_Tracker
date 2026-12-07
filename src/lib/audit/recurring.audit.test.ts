import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import React from "react";
import { render, screen } from "@testing-library/react";
import { calculateNextRecurringDate } from "../financial";
import { UpcomingBillsWidget } from "@/components/dashboard/widgets/activity-and-bills-widgets";
import { WidgetSizeContext } from "@/components/dashboard/widget-primitives";
import { PreferencesProvider } from "@/components/providers/preferences-provider";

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

  it.fails("AUD-016: UpcomingBillsWidget counts all weekly occurrences within 30 days and separates overdue from upcoming", () => {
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
          WidgetSizeContext.Provider,
          { value: { tier: "M", colSpan: 2, rowSpan: 2, isCompact: false } },
          React.createElement(UpcomingBillsWidget as React.ComponentType<Record<string, unknown>>, {
            recurring,
            categories: [{ id: "c1", name: "Bills", type: "expense" }],
          })
        )
      )
    );

    // Currently UpcomingBillsWidget shows dueWeekCents = 10000 + 20000 = Rs. 300.00 (includes overdue, single weekly hit)
    const body = document.body.textContent || "";
    expect(body).toContain("Rs. 500.00");
    expect(body).not.toContain("Rs. 300.00");
  });
});
