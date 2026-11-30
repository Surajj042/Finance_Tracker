import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import "@testing-library/jest-dom/vitest";
import React from "react";
import { render, screen, fireEvent, act, waitFor } from "@testing-library/react";
import { PreferencesProvider, PRIVACY_STORAGE_KEY } from "@/components/providers/preferences-provider";
import { PrivacyToggle, PrivacyMobilePillBar } from "@/components/layout/privacy-toggle";
import { KpiCardsWidget, SummaryWidget, CategorySpendingWidget, RecentTransactionsWidget } from "@/components/dashboard/widgets";
import { TransactionTable } from "@/components/transactions/transaction-table";
import PlanningClient from "@/app/dashboard/budgets/planning-client";
import ReportsClient from "@/app/dashboard/reports/reports-client";
import { AnomalyAlertsCard } from "@/components/dashboard/anomaly-alerts-card";
import { GoalStatsSummary } from "@/components/goals/goal-stats-summary";
import { NotificationDropdown } from "@/components/notifications/NotificationDropdown";
import { PortfolioDonutCharts } from "@/components/investments/portfolio-donut-charts";
import { StockPriceChart } from "@/components/investments/stock-price-chart";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), refresh: vi.fn(), replace: vi.fn() }),
  usePathname: () => "/dashboard",
}));

vi.mock("@/components/layout/nav-shell", () => ({
  useNavPlacement: () => ({ navPlacement: "side" }),
  useNavUser: () => null,
  useQuickActions: () => ({ openAddTransaction: vi.fn(), openAddGoal: vi.fn() }),
}));

vi.mock("@/app/profile/actions", () => ({
  persistPrivacyPreferences: vi.fn().mockResolvedValue({ success: true }),
}));

vi.mock("@/app/dashboard/actions", () => ({
  saveBudget: vi.fn().mockResolvedValue({}),
  deleteBudget: vi.fn().mockResolvedValue({}),
  deleteTransaction: vi.fn().mockResolvedValue({}),
}));

vi.mock("@/app/dashboard/actions/ai-actions", () => ({
  dismissAnomaly: vi.fn().mockResolvedValue({}),
  dismissAllAnomalies: vi.fn().mockResolvedValue({}),
  deleteAllAnomalyTransactions: vi.fn().mockResolvedValue({}),
  getForecast: vi.fn().mockResolvedValue(null),
  getAiReports: vi.fn().mockResolvedValue({ reports: [] }),
  generateAiReport: vi.fn(),
  getAiReport: vi.fn(),
  exportAiReport: vi.fn(),
}));

global.ResizeObserver = class {
  observe() {}
  unobserve() {}
  disconnect() {}
};

Object.defineProperty(window, "matchMedia", {
  writable: true,
  value: vi.fn().mockImplementation((query: string) => ({
    matches: false,
    media: query,
    onchange: null,
    addListener: vi.fn(),
    removeListener: vi.fn(),
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
    dispatchEvent: vi.fn(),
  })),
});

describe("Privacy Mode end-to-end component behavior", () => {
  beforeEach(() => {
    localStorage.clear();
    sessionStorage.clear();
    document.cookie = "finspace_ui_prefs=; Max-Age=0; path=/";
    document.title = "FinSpace · Finance Tracker";
    vi.clearAllMocks();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("toggles via PrivacyToggle button, shows mobile pill, persists to localStorage/cookie, and restores on reload", async () => {
    const { unmount } = render(
      <PreferencesProvider initialPreferences={{ currency: "USD" }}>
        <PrivacyToggle />
        <PrivacyMobilePillBar />
      </PreferencesProvider>
    );

    const toggle = screen.getByTestId("privacy-toggle");
    expect(toggle).toHaveAttribute("aria-pressed", "false");
    expect(screen.queryByTestId("privacy-mobile-pill")).not.toBeInTheDocument();

    fireEvent.click(toggle);

    expect(toggle).toHaveAttribute("aria-pressed", "true");
    expect(toggle).toHaveTextContent("");
    expect(screen.getByTestId("privacy-mobile-pill")).toHaveTextContent("Privacy on");
    expect(document.documentElement.getAttribute("data-privacy-mode")).toBe("true");

    const stored = JSON.parse(localStorage.getItem(PRIVACY_STORAGE_KEY) || "{}");
    expect(stored.privacyMask).toBe(true);
    expect(document.cookie).toContain("finspace_ui_prefs=");

    unmount();

    // Re-mount without explicit initialPreferences to verify persistence across reload
    render(
      <PreferencesProvider>
        <PrivacyToggle />
        <PrivacyMobilePillBar />
      </PreferencesProvider>
    );

    await waitFor(() => {
      expect(screen.getByTestId("privacy-toggle")).toHaveAttribute("aria-pressed", "true");
      expect(screen.getByTestId("privacy-mobile-pill")).toBeInTheDocument();
    });
  });

  it("toggles on Shift+P shortcut everywhere except editable inputs and scrubs document.title", async () => {
    render(
      <PreferencesProvider initialPreferences={{ currency: "USD" }}>
        <PrivacyToggle />
        <input aria-label="Merchant search" />
        <textarea aria-label="Notes editor" />
      </PreferencesProvider>
    );

    const toggle = screen.getByTestId("privacy-toggle");
    expect(toggle).toHaveAttribute("aria-pressed", "false");

    // Inside input -> ignored
    const input = screen.getByLabelText("Merchant search");
    fireEvent.keyDown(input, { key: "P", shiftKey: true });
    expect(toggle).toHaveAttribute("aria-pressed", "false");

    // Inside textarea -> ignored
    const textarea = screen.getByLabelText("Notes editor");
    fireEvent.keyDown(textarea, { key: "p", shiftKey: true });
    expect(toggle).toHaveAttribute("aria-pressed", "false");

    // Global shortcut -> toggles ON
    fireEvent.keyDown(window, { key: "P", shiftKey: true });
    expect(toggle).toHaveAttribute("aria-pressed", "true");

    // document.title containing money gets scrubbed
    document.title = "Portfolio $9,876.54 · FinSpace";
    await waitFor(() => {
      expect(document.title).toBe("Portfolio •••• · FinSpace");
    });

    fireEvent.keyDown(window, { key: "P", shiftKey: true });
    expect(toggle).toHaveAttribute("aria-pressed", "false");
  });

  it("initializes active when startInPrivacyMode is enabled in fresh session", async () => {
    render(
      <PreferencesProvider
        initialPreferences={{
          privacyMask: false,
          privacy: {
            privacyMask: false,
            startInPrivacyMode: true,
            inactivityMinutes: 0,
            peekOnHold: true,
            blurCharts: false,
          },
        }}
      >
        <PrivacyToggle />
      </PreferencesProvider>
    );

    await waitFor(() => {
      expect(screen.getByTestId("privacy-toggle")).toHaveAttribute("aria-pressed", "true");
    });
  });

  it("auto-enables privacy mode after inactivityMinutes timeout", () => {
    vi.useFakeTimers();

    render(
      <PreferencesProvider
        initialPreferences={{
          privacyMask: false,
          privacy: {
            privacyMask: false,
            startInPrivacyMode: false,
            inactivityMinutes: 1,
            peekOnHold: true,
            blurCharts: false,
          },
        }}
      >
        <PrivacyToggle />
      </PreferencesProvider>
    );

    const toggle = screen.getByTestId("privacy-toggle");
    expect(toggle).toHaveAttribute("aria-pressed", "false");

    act(() => {
      vi.advanceTimersByTime(60_050);
    });

    expect(toggle).toHaveAttribute("aria-pressed", "true");
  });

  it("masks every money render path across Dashboard widgets, Transactions, Budgets, Reports, Notifications, Goals, and Investments", () => {
    const accounts = [{ id: "a1", name: "Main Checking", type: "checking", balance: 452310, isAsset: true }];
    const categories = [{ id: "c1", name: "Dining Out", type: "expense", color: "#5B8CFF", icon: "Utensils" }];
    const transactions = [
      { id: "t1", merchant: "Blue Bottle", amount: -14590, type: "expense", categoryId: "c1", date: "2026-11-10", time: "09:15", account: "Checking", notes: "Paid $145.90 for team" },
      { id: "t2", merchant: "Acme Payroll", amount: 754321, type: "income", categoryId: "c1", date: "2026-11-01", time: "08:00", account: "Checking" },
    ];
    const budgets = [{ id: "b1", categoryId: "c1", categoryName: "Dining Out", spent: 14590, amount: 88000, icon: "Utensils" }];
    const yearlyData = [
      { month: "Oct", year: 2026, period: "Oct 2026", income: 7000, expense: 2000, netSavings: 5000, netWorth: 4523.1, savingsRate: 71.4 },
      { month: "Nov", year: 2026, period: "Nov 2026", income: 7543.21, expense: 145.9, netSavings: 7397.31, netWorth: 11920.41, savingsRate: 98.1 },
    ];
    const keyMetrics = {
      netIncome: 7397.31,
      netIncomeTrend: 12.5,
      totalSpending: 145.9,
      expenseTrend: -10.2,
      savingsRate: 98.1,
      savingsRateTrend: 5.0,
      avgSpending: 145.9,
      avgSpendingTrend: -3.0,
      nwChange: 7397.31,
      nwTrend: 8.4,
    };

    const { container } = render(
      <PreferencesProvider
        initialPreferences={{
          currency: "USD",
          privacyMask: true,
          privacy: {
            privacyMask: true,
            startInPrivacyMode: false,
            inactivityMinutes: 0,
            peekOnHold: true,
            blurCharts: true,
          },
        }}
      >
        <KpiCardsWidget accounts={accounts} transactions={transactions} />
        <SummaryWidget accounts={accounts} transactions={transactions} />
        <CategorySpendingWidget transactions={transactions} categories={categories} />
        <RecentTransactionsWidget
          widget={{ id: "rt", type: "recent-transactions", size: "medium", title: "Recent" }}
          transactions={transactions}
          categories={categories}
        />
        <TransactionTable transactions={transactions} categories={categories} searchQuery="" onSelectTransaction={vi.fn()} />
        <PlanningClient budgets={budgets} categories={categories} />
        <ReportsClient
          yearlyData={yearlyData}
          categoryRankings={[{ category: "Dining Out", amount: 145.9, percentage: 100 }]}
          insights={[{ positive: true, text: "Saved $7,397.31 compared to last cycle (+12.5%)." }]}
          keyMetrics={keyMetrics}
        />
        <AnomalyAlertsCard
          anomalies={[{
            id: "an1",
            transactionId: "t1",
            merchant: "Blue Bottle",
            categoryName: "Dining Out",
            amount: 14590,
            date: "2026-11-10",
            severity: "high",
            anomalyType: "amount_outlier",
            baselineAmount: 3400,
            zScore: 4.2,
            explanation: "Charge of $145.90 is 4.2x your normal cafe average ($34.00).",
          }]}
        />
        <GoalStatsSummary totalTarget={65000} totalSaved={12345.67} remaining={52654.33} completedCount={1} />
        <PortfolioDonutCharts holdings={[{ symbol: "NABIL", companyName: "Nabil Bank", sector: "Commercial Banks", currentValue: 92450 }]} />
        <StockPriceChart
          symbol="NABIL"
          data={[
            { time: "10:00", open: 540, high: 555, low: 535, close: 552.5, volume: 1200 },
            { time: "11:00", open: 552.5, high: 560, low: 548, close: 558.25, volume: 1400 },
          ]}
        />
        <NotificationDropdown transactions={transactions} />
      </PreferencesProvider>
    );

    // Open Notifications dropdown so its descriptions are mounted in DOM too
    const notifButtons = screen.getAllByRole("button", { name: /view notifications/i });
    fireEvent.click(notifButtons[notifButtons.length - 1]);

    const text = container.textContent || "";
    const html = container.innerHTML || "";

    // Zero monetary digits or dollar figures leak into DOM text or HTML
    const sensitiveNumbers = [
      "4,523.10", "4523.10",
      "145.90", "7,543.21", "7543.21",
      "880.00", "7,397.31", "7397.31",
      "11,920.41", "34.00",
      "65,000", "12,345.67", "52,654.33",
      "92,450", "552.50", "558.25",
      "9,900", "1,990",
    ];
    for (const secret of sensitiveNumbers) {
      expect(text).not.toContain(secret);
      expect(html).not.toContain(secret);
    }

    // Screen-reader accessible label present across masked <Money> instances
    expect(screen.getAllByText("amount hidden").length).toBeGreaterThanOrEqual(15);

    // Non-sensitive percentages stay visible
    expect(text).toContain("98.1%");
    expect(text).toContain("100%");

    // Charts blurred when blurCharts is enabled
    expect(container.querySelectorAll(".blur-md").length).toBeGreaterThanOrEqual(3);
  });
});
