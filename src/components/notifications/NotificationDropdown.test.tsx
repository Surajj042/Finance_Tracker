import { describe, it, expect, beforeEach, vi } from "vitest";
import "@testing-library/jest-dom/vitest";
import React from "react";
import { render, screen, fireEvent, act } from "@testing-library/react";
import { PreferencesProvider } from "@/components/providers/preferences-provider";
import { NotificationDropdown } from "./NotificationDropdown";
import { STORAGE_KEY_READ, STORAGE_KEY_DISMISSED, STORAGE_KEY_DYNAMIC } from "./notification-data";

describe("NotificationDropdown Component", () => {
  beforeEach(() => {
    localStorage.clear();
    vi.clearAllMocks();
  });

  it("renders notifications with active currency formatting", async () => {
    render(
      <PreferencesProvider initialPreferences={{ currency: "EUR" }}>
        <NotificationDropdown />
      </PreferencesProvider>
    );

    // Open dropdown
    const button = screen.getByRole("button", { name: /view notifications/i });
    fireEvent.click(button);

    // Should display Income Received with €9,900.00
    expect(screen.getByText("Income Received")).toBeInTheDocument();
    expect(screen.getByText(/€9,900\.00/)).toBeInTheDocument();

    // Should display Budget Alert with €1,990.00
    expect(screen.getByText("Budget Alert")).toBeInTheDocument();
    expect(screen.getByText(/€1,990\.00/)).toBeInTheDocument();
  });

  it("filters out notifications when toggles are disabled in preferences", async () => {
    render(
      <PreferencesProvider
        initialPreferences={{
          notifications: {
            toggles: {
              budgetLimits: { email: false, push: false },
              largeSpending: { email: false, push: true },
              upcomingBills: { email: true, push: true },
              savingsGoals: { email: false, push: true },
              newSignins: { email: true, push: true },
              monthlySummaries: { email: true, push: false },
              productAnnouncements: { email: false, push: false },
            },
          },
        }}
      >
        <NotificationDropdown />
      </PreferencesProvider>
    );

    const button = screen.getByRole("button", { name: /view notifications/i });
    fireEvent.click(button);

    // Budget Alert should NOT be present because budgetLimits.push is false
    expect(screen.queryByText("Budget Alert")).not.toBeInTheDocument();

    // Income and Bills should still be present
    expect(screen.getByText("Income Received")).toBeInTheDocument();
    expect(screen.getByText("Upcoming Bill Reminder")).toBeInTheDocument();
  });

  it("allows marking an item as read", async () => {
    render(
      <PreferencesProvider>
        <NotificationDropdown />
      </PreferencesProvider>
    );

    const button = screen.getByRole("button", { name: /view notifications/i });
    fireEvent.click(button);

    const markReadBtn = screen.getAllByTitle("Mark as read")[0];
    fireEvent.click(markReadBtn);

    const storedRead = JSON.parse(localStorage.getItem(STORAGE_KEY_READ) || "[]");
    expect(storedRead.length).toBeGreaterThan(0);
  });

  it("allows dismissing a notification", async () => {
    render(
      <PreferencesProvider>
        <NotificationDropdown />
      </PreferencesProvider>
    );

    const button = screen.getByRole("button", { name: /view notifications/i });
    fireEvent.click(button);

    const dismissBtns = screen.getAllByTitle("Dismiss notification");
    fireEvent.click(dismissBtns[0]);

    const storedDismissed = JSON.parse(localStorage.getItem(STORAGE_KEY_DISMISSED) || "[]");
    expect(storedDismissed.length).toBe(1);
  });

  it("dynamically alerts on large expenses and persists across pages", async () => {
    const transactions = [
      {
        id: "tx-large-1",
        merchant: "Apple Store",
        amount: -120000, // $1,200.00
        type: "expense",
        date: "2026-11-24T10:00:00",
      },
    ];

    render(
      <PreferencesProvider initialPreferences={{ currency: "USD" }}>
        <NotificationDropdown transactions={transactions} />
      </PreferencesProvider>
    );

    const button = screen.getByRole("button", { name: /view notifications/i });
    fireEvent.click(button);

    expect(screen.getByText("Large Expense Detected")).toBeInTheDocument();
    expect(screen.getByText(/Apple Store of \$1,200\.00 was recorded/)).toBeInTheDocument();

    // Check that it persisted in STORAGE_KEY_DYNAMIC
    const dynamicItems = JSON.parse(localStorage.getItem(STORAGE_KEY_DYNAMIC) || "[]");
    expect(dynamicItems.some((item: any) => item.id === "tx-tx-large-1")).toBe(true);
  });
});
