import { describe, it, expect, vi, beforeEach } from "vitest";
import "@testing-library/jest-dom/vitest";
import React from "react";
import { render, screen, fireEvent, cleanup } from "@testing-library/react";
import { renderHook } from "@testing-library/react";
import { PreferencesProvider } from "@/components/providers/preferences-provider";
import { DashboardDateFilter, createCyclePeriod } from "./DashboardDateFilter";
import { CycleProgressCard, computeCyclePace } from "./CycleProgressCard";
import { FinancialPreferencesForm } from "@/components/settings/FinancialPreferencesForm";
import { buildMonthlySeries } from "./widgets/widget-utils";
import { useKpiCalculations } from "./widgets/kpi-calculations";
import { getCycleFor } from "@/lib/budget-cycle";

vi.mock("@/app/(workspace)/profile/actions", () => ({
  updateFinancialPreferences: vi.fn().mockResolvedValue({ success: true }),
  persistPrivacyPreferences: vi.fn().mockResolvedValue({ success: true }),
}));

describe("Budget cycle UI components", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("renders FinancialPreferencesForm day grid, weekend shift toggle, and updates live cycle preview", () => {
    render(
      <PreferencesProvider initialPreferences={{ currency: "USD" }}>
        <FinancialPreferencesForm
          initialData={{
            currency: "USD",
            numberFormatting: "comma",
            decimalPrecision: "2",
            fiscalYearStart: "1",
            defaultReportingPeriod: "month",
            budgetWarningThreshold: 80,
            budgetCycle: { cycleStartDay: 1, shiftWeekendToFriday: false },
          }}
        />
      </PreferencesProvider>
    );

    const preview = screen.getByTestId("budget-cycle-preview");
    expect(preview).toHaveTextContent(/Current cycle will become/i);
    expect(preview).toHaveTextContent(/days? left in cycle/i);

    const day25Btn = screen.getByRole("radio", { name: "Day 25" });
    fireEvent.click(day25Btn);
    expect(day25Btn).toHaveAttribute("aria-checked", "true");

    const expected = getCycleFor(new Date(), 25).rangeLabel;
    expect(screen.getByTestId("budget-cycle-preview")).toHaveTextContent(expected);

    const shiftToggle = screen.getByRole("switch", {
      name: /Shift weekend start day to previous Friday/i,
    });
    fireEvent.click(shiftToggle);
    expect(shiftToggle).toHaveAttribute("aria-checked", "true");
  });

  it("switches cycles via prev/next arrows and 12-cycle popover picker", () => {
    const cycleConfig = { cycleStartDay: 25, shiftWeekendToFriday: false };
    const initialCycle = getCycleFor("2026-11-10", cycleConfig);
    const onChange = vi.fn();

    render(
      <PreferencesProvider initialPreferences={{ currency: "USD", budgetCycle: cycleConfig }}>
        <DashboardDateFilter
          selectedPeriod={createCyclePeriod(initialCycle)}
          onPeriodChange={onChange}
          cycleConfig={cycleConfig}
        />
      </PreferencesProvider>
    );

    expect(screen.getByText("25 Oct - 24 Nov")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /Previous cycle/i }));
    expect(onChange).toHaveBeenCalledWith(
      expect.objectContaining({
        start: "2026-09-25",
        end: "2026-10-24",
        label: "25 Sep - 24 Oct",
      })
    );

    fireEvent.click(screen.getByRole("button", { name: /Select budget cycle: 25 Oct - 24 Nov/i }));
    expect(screen.getByText("Last 12 Cycles")).toBeInTheDocument();
  });

  it("opens mobile bottom Sheet on <640px screens when label is tapped", () => {
    const originalMatchMedia = window.matchMedia;
    window.matchMedia = vi.fn().mockImplementation((query: string) => ({
      matches: query.includes("639px"),
      media: query,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      addListener: vi.fn(),
      removeListener: vi.fn(),
      onchange: null,
      dispatchEvent: vi.fn(),
    })) as any;

    const cycleConfig = { cycleStartDay: 25, shiftWeekendToFriday: false };
    const initialCycle = getCycleFor("2026-11-10", cycleConfig);

    render(
      <PreferencesProvider initialPreferences={{ currency: "USD", budgetCycle: cycleConfig }}>
        <DashboardDateFilter
          selectedPeriod={createCyclePeriod(initialCycle)}
          onPeriodChange={vi.fn()}
          cycleConfig={cycleConfig}
        />
      </PreferencesProvider>
    );

    fireEvent.click(screen.getByRole("button", { name: /Select budget cycle/i }));
    expect(screen.getByText("Select Budget Cycle")).toBeInTheDocument();
    expect(screen.getByText("Last 12 Cycles")).toBeInTheDocument();

    window.matchMedia = originalMatchMedia;
  });

  it("renders CycleProgressCard with 'days left in cycle' and respects privacy masking", () => {
    const cycleConfig = { cycleStartDay: 25, shiftWeekendToFriday: false };
    const cycle = getCycleFor("2026-11-10", cycleConfig);

    const { unmount } = render(
      <PreferencesProvider initialPreferences={{ currency: "USD", budgetCycle: cycleConfig }}>
        <CycleProgressCard
          transactions={[
            {
              id: "1",
              type: "expense",
              amount: -25000,
              date: "2026-11-05T12:00:00.000Z",
            },
          ]}
          budgets={[
            {
              id: "b1",
              userId: "u1",
              categoryId: "c1",
              amount: 100000,
              period: "monthly",
              createdAt: "2026-01-01",
              updatedAt: "2026-01-01",
            },
          ]}
          selectedPeriod={createCyclePeriod(cycle)}
        />
      </PreferencesProvider>
    );

    const card = screen.getByTestId("cycle-progress-card");
    expect(card).toHaveTextContent(/\d+ days? left in cycle/i);
    expect(card).toHaveTextContent("Time elapsed");
    expect(card).toHaveTextContent("Spend pace");
    expect(card).toHaveTextContent("25%");
    expect(card).toHaveTextContent("$250.00");

    unmount();
    cleanup();
    render(
      <PreferencesProvider
        initialPreferences={{ currency: "USD", budgetCycle: cycleConfig, privacyMask: true }}
      >
        <CycleProgressCard
          transactions={[
            {
              id: "1",
              type: "expense",
              amount: -25000,
              date: "2026-11-05T12:00:00.000Z",
            },
          ]}
          budgets={[
            {
              id: "b1",
              userId: "u1",
              categoryId: "c1",
              amount: 100000,
              period: "monthly",
              createdAt: "2026-01-01",
              updatedAt: "2026-01-01",
            },
          ]}
          selectedPeriod={createCyclePeriod(cycle)}
        />
      </PreferencesProvider>
    );

    expect(screen.getByTestId("cycle-progress-card")).not.toHaveTextContent("$250.00");
  });

  it("buckets chart series & KPIs identically along payday boundary (Nov 24 vs Nov 25)", () => {
    const cycleConfig = { cycleStartDay: 25, shiftWeekendToFriday: false };
    const txs = [
      { id: "1", accountId: "a1", type: "expense", amount: -10000, date: "2026-11-24" },
      { id: "2", accountId: "a1", type: "expense", amount: -25000, date: "2026-11-25" },
    ];
    const accounts = [
      { id: "a1", name: "Main", balance: 900000, isArchived: false, createdAt: "2026-01-01" },
    ];

    const series = buildMonthlySeries(
      txs,
      null,
      2,
      new Date("2026-11-26T12:00:00"),
      false,
      cycleConfig
    );
    expect(series.map((s) => `${s.start}..${s.end}:${s.expenseCents}`)).toEqual([
      "2026-10-25..2026-11-24:10000",
      "2026-11-25..2026-12-24:25000",
    ]);

    const cycleNov25 = getCycleFor("2026-11-25", cycleConfig);
    const { result } = renderHook(
      () =>
        useKpiCalculations(
          accounts,
          [txs[1]],
          txs,
          createCyclePeriod(cycleNov25)
        ),
      {
        wrapper: ({ children }: { children: React.ReactNode }) => (
          <PreferencesProvider initialPreferences={{ currency: "USD", budgetCycle: cycleConfig }}>
            {children}
          </PreferencesProvider>
        ),
      }
    );

    expect(result.current.isCustomCycle).toBe(true);
    expect(result.current.currentExpense).toBe(250);
    // Nov 24 ($100) is in prior cycle, Nov 25 ($250) is in new cycle -> +150%
    expect(result.current.expenseTrend).toBe("+150.0%");
  });

  it("computes cycle pace status and safe daily allowance for active vs ended cycles", () => {
    // Active cycle: 50% time elapsed, 25% spent -> on_track, $750 left across 15 days inclusive = $50/day
    const onTrack = computeCyclePace({
      spentCents: 25000,
      targetCents: 100000,
      timeProgressPct: 50,
      daysLeft: 14,
      isCurrentCycle: true,
    });
    expect(onTrack.status).toBe("on_track");
    expect(onTrack.safePerDayCents).toBe(5000);

    // Active cycle: 20% time elapsed, 60% spent -> over_pace
    const ahead = computeCyclePace({
      spentCents: 60000,
      targetCents: 100000,
      timeProgressPct: 20,
      daysLeft: 20,
      isCurrentCycle: true,
    });
    expect(ahead.status).toBe("over_pace");

    // Ended cycle: no safePerDayCents shown
    const ended = computeCyclePace({
      spentCents: 110000,
      targetCents: 100000,
      timeProgressPct: 100,
      daysLeft: 0,
      isCurrentCycle: false,
    });
    expect(ended.status).toBe("over_budget");
    expect(ended.safePerDayCents).toBeNull();
  });
});
