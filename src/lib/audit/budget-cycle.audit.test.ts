import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import golden from "../../../tests/golden/golden-ledger.json";
import {
  getCurrentCycle,
  getCycleFor,
  getCycleProgress,
  getPreviousCycles,
  isDateInCycle,
  shiftCycle,
  toLocalDateString,
} from "../budget-cycle";
import { calculateBudgetRemaining } from "../financial";

describe("AUD Budget Cycles & Timezone Boundaries (Mocked Clock)", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("matches golden custom cycle 2026-10-25 to 2026-11-24 boundaries", () => {
    const cfg = golden.cycleConfig;
    const cOct24 = getCycleFor("2026-10-24", cfg);
    const cOct25 = getCycleFor("2026-10-25", cfg);
    const cNov24 = getCycleFor("2026-11-24", cfg);
    const cNov25 = getCycleFor("2026-11-25", cfg);

    expect(cOct24.end).toBe("2026-10-24");
    expect(cOct25.start).toBe("2026-10-25");
    expect(cOct25.end).toBe("2026-11-24");
    expect(cNov24.start).toBe("2026-10-25");
    expect(cNov24.end).toBe("2026-11-24");
    expect(cNov25.start).toBe("2026-11-25");
    expect(cNov25.end).toBe("2026-12-24");

    // Verify golden transactions membership in 2026-10-25..2026-11-24
    const inCycleExpenses = golden.transactions.filter(
      (t) => t.type === "expense" && isDateInCycle(t.date, cOct25)
    );
    const totalInCycleExpense = inCycleExpenses.reduce((acc, t) => acc + Math.abs(t.amount), 0);
    expect(totalInCycleExpense).toBe(golden.expected.customCycle_2026_10_25_to_2026_11_24.expense.value);
  });

  it("handles month-end 29/30/31 clamping in February, leap years, and year boundaries", () => {
    const cfg31 = { cycleStartDay: 31, shiftWeekendToFriday: false };
    const feb2024 = getCycleFor("2024-02-29", cfg31);
    expect(feb2024.start).toBe("2024-02-29");
    expect(feb2024.end).toBe("2024-03-30");

    const feb2026 = getCycleFor("2026-02-28", cfg31);
    expect(feb2026.start).toBe("2026-02-28");
    expect(feb2026.end).toBe("2026-03-30");

    const dec = getCycleFor("2026-12-31", { cycleStartDay: 25, shiftWeekendToFriday: false });
    expect(dec.start).toBe("2026-12-25");
    expect(dec.end).toBe("2027-01-24");
    expect(dec.label).toContain("2026");
    expect(dec.label).toContain("2027");
  });

  it("handles shiftWeekendToFriday across month boundaries without gaps", () => {
    const cfg = { cycleStartDay: 1, shiftWeekendToFriday: true };
    // Nov 1, 2026 is Sunday -> shifts to Friday Oct 30, 2026
    const oct = getCycleFor("2026-10-29", cfg);
    const nov = getCycleFor("2026-10-30", cfg);
    expect(oct.end).toBe("2026-10-29");
    expect(nov.start).toBe("2026-10-30");

    // 12 sequential cycles must be strictly contiguous
    const cycles = getPreviousCycles(14, cfg, "2026-12-15");
    for (let i = 1; i < cycles.length; i++) {
      const prevEnd = new Date(`${cycles[i - 1].end}T12:00:00Z`);
      const currStart = new Date(`${cycles[i].start}T12:00:00Z`);
      const diffDays = (currStart.getTime() - prevEnd.getTime()) / 86_400_000;
      expect(diffDays).toBe(1);
    }
  });

  it("computes cycle progress safely on day 1, last day, and shifted cycles without division by zero", () => {
    const cfg = { cycleStartDay: 25, shiftWeekendToFriday: false };
    // Day 1: 2026-10-25
    vi.setSystemTime(new Date("2026-10-25T06:00:00Z"));
    const p1 = getCycleProgress(cfg);
    expect(p1.daysElapsed).toBe(1);
    expect(p1.daysLeft).toBe(p1.totalDays - 1);
    expect(p1.isCurrentCycle).toBe(true);

    // Last day: 2026-11-24
    vi.setSystemTime(new Date("2026-11-24T12:00:00Z"));
    const pLast = getCycleProgress(cfg);
    expect(pLast.daysLeft).toBe(0);
    expect(pLast.daysElapsed).toBe(pLast.totalDays);
    expect(pLast.timeProgressPct).toBe(100);

    // Past cycle
    const pastCycle = shiftCycle(pLast.cycle, -1, cfg);
    const pPast = getCycleProgress(cfg, new Date("2026-11-24T12:00:00Z"), pastCycle);
    expect(pPast.isCurrentCycle).toBe(false);
    expect(pPast.daysLeft).toBe(0);
    expect(pPast.timeProgressPct).toBe(100);
  });

  it("documents DECISION-03: calculateBudgetRemaining clamps overspend remaining to 0 and percent to 100", () => {
    const dining = calculateBudgetRemaining(20000, 25000);
    expect(dining).toEqual({
      remainingCents: 0,
      percentSpent: 100,
      isOverBudget: true,
    });
  });

  it("preserves calendar date on ISO prefixes in toLocalDateString regardless of timezone", () => {
    expect(toLocalDateString("2026-11-24T23:59:59Z")).toBe("2026-11-24");
    expect(toLocalDateString("2026-11-25T00:00:00Z")).toBe("2026-11-25");
  });

  it.fails("AUD-010: naive UTC timestamp without Z parses identically to UTC regardless of TZ", () => {
    // FastAPI emits naive UTC strings without Z (e.g. "2026-11-01T00:00:00").
    // In UTC+5:45 (Asia/Kathmandu), new Date("2026-11-01T00:00:00") becomes 2026-10-31T18:15:00Z,
    // which fails < new Date("2026-11-01T00:00:00.000Z") in kpi-calculations.ts:118!
    const naiveUtcFromApi = "2026-11-01T00:00:00";
    const startOfTargetMonthUtc = new Date("2026-11-01T00:00:00.000Z");
    // Only fails when host TZ has positive UTC offset (like Asia/Kathmandu +05:45);
    // check explicit offset difference if host is UTC+05:45, or verify Date.parse equality:
    const parsedWithJsDate = new Date(naiveUtcFromApi);
    if (new Date().getTimezoneOffset() === 0) {
      // If running under UTC (e.g. TZ=UTC), force deterministic check via explicit assertion on missing Z
      expect(naiveUtcFromApi.endsWith("Z")).toBe(true);
    } else {
      expect(parsedWithJsDate.getTime()).toBe(startOfTargetMonthUtc.getTime());
    }
  });
});
