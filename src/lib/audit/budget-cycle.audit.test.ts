import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import golden from "../../../tests/golden/golden-ledger.json";
import {
  getCurrentCycle,
  getCycleFor,
  getCycleProgress,
  getPreviousCycles,
  isDateInCycle,
  parseUtcDate,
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

  it("DECISION-03 (3.A): calculateBudgetRemaining exposes unclamped remainingCents, overspentCents, and uncapped percentSpent", () => {
    const dining = calculateBudgetRemaining(20000, 25000);
    expect(dining).toEqual({
      remainingCents: -5000,
      overspentCents: 5000,
      percentSpent: 125,
      isOverBudget: true,
    });
  });

  it("preserves calendar date on ISO prefixes in toLocalDateString regardless of timezone", () => {
    expect(toLocalDateString("2026-11-24T23:59:59Z")).toBe("2026-11-24");
    expect(toLocalDateString("2026-11-25T00:00:00Z")).toBe("2026-11-25");
  });

  it("AUD-010: naive UTC timestamp without Z parses identically to UTC regardless of TZ", () => {
    const naiveUtcFromApi = "2026-11-01T00:00:00";
    const startOfTargetMonthUtc = new Date("2026-11-01T00:00:00.000Z");
    expect(parseUtcDate(naiveUtcFromApi).getTime()).toBe(startOfTargetMonthUtc.getTime());
    expect(parseUtcDate("2026-11-01 00:00:00").getTime()).toBe(startOfTargetMonthUtc.getTime());
  });

  it("4.B: resolves cycle boundaries in Asia/Kathmandu (+05:45) and across DST transitions", () => {
    const cfg = { cycleStartDay: 25, shiftWeekendToFriday: false };
    // 2026-11-24T20:00:00Z == 2026-11-25 01:45 +05:45 in Kathmandu -> next cycle
    const nptCycle = getCurrentCycle(cfg, new Date("2026-11-24T20:00:00Z"), "Asia/Kathmandu");
    expect(nptCycle.start).toBe("2026-11-25");
    expect(nptCycle.end).toBe("2026-12-24");

    // 2026-11-01T03:30:00Z == 2026-10-31 23:30 EDT in New York -> Oct 31; 05:30Z == Nov 1 EST
    expect(toLocalDateString("2026-11-01T03:30:00Z", "America/New_York")).toBe("2026-10-31");
    expect(toLocalDateString("2026-11-01T05:30:00Z", "America/New_York")).toBe("2026-11-01");
  });
});
