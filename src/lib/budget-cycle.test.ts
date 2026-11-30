import { describe, it, expect } from "vitest";
import {
  daysLeftInCycle,
  getCurrentCycle,
  getCycleFor,
  getCycleProgress,
  getPreviousCycles,
  isDateInCycle,
  normalizeBudgetCycleConfig,
  normalizeCycleStartDay,
  shiftCycle,
  toLocalDateString,
} from "./budget-cycle";

describe("budget-cycle pure logic", () => {
  describe("normalization helpers", () => {
    it("clamps cycleStartDay into 1..31 with default 1", () => {
      expect(normalizeCycleStartDay(undefined)).toBe(1);
      expect(normalizeCycleStartDay(0)).toBe(1);
      expect(normalizeCycleStartDay(-5)).toBe(1);
      expect(normalizeCycleStartDay(25.9)).toBe(25);
      expect(normalizeCycleStartDay(35)).toBe(31);
      expect(normalizeCycleStartDay("invalid")).toBe(1);
    });

    it("normalizes partial config objects cleanly", () => {
      expect(normalizeBudgetCycleConfig(null)).toEqual({
        cycleStartDay: 1,
        shiftWeekendToFriday: false,
      });
      expect(normalizeBudgetCycleConfig({ cycleStartDay: 25, shiftWeekendToFriday: true })).toEqual({
        cycleStartDay: 25,
        shiftWeekendToFriday: true,
      });
    });
  });

  describe("standard calendar month (startDay = 1)", () => {
    it("matches calendar month boundaries and labels", () => {
      const nov = getCycleFor("2026-11-15", 1);
      expect(nov.start).toBe("2026-11-01");
      expect(nov.end).toBe("2026-11-30");
      expect(nov.label).toBe("November 2026");
      expect(nov.totalDays).toBe(30);

      const febLeap = getCycleFor("2024-02-15", 1);
      expect(febLeap.start).toBe("2024-02-01");
      expect(febLeap.end).toBe("2024-02-29");
      expect(febLeap.totalDays).toBe(29);

      const febNonLeap = getCycleFor("2025-02-15", 1);
      expect(febNonLeap.start).toBe("2025-02-01");
      expect(febNonLeap.end).toBe("2025-02-28");
      expect(febNonLeap.totalDays).toBe(28);
    });
  });

  describe("custom payday cycle (startDay = 25)", () => {
    it("assigns Nov 24 to ending cycle (Oct 25 - Nov 24) and Nov 25 to next cycle (Nov 25 - Dec 24)", () => {
      const onNov24 = getCycleFor("2026-11-24", 25);
      expect(onNov24.start).toBe("2026-10-25");
      expect(onNov24.end).toBe("2026-11-24");
      expect(onNov24.label).toBe("25 Oct - 24 Nov");

      const onNov25 = getCycleFor("2026-11-25", 25);
      expect(onNov25.start).toBe("2026-11-25");
      expect(onNov25.end).toBe("2026-12-24");
      expect(onNov25.label).toBe("25 Nov - 24 Dec");

      expect(isDateInCycle("2026-11-24", onNov24)).toBe(true);
      expect(isDateInCycle("2026-11-24", onNov25)).toBe(false);
      expect(isDateInCycle("2026-11-25", onNov25)).toBe(true);
      expect(isDateInCycle("2026-11-25", onNov24)).toBe(false);
    });

    it("handles year boundary Dec 25 -> Jan 24 seamlessly", () => {
      const dec26 = getCycleFor("2025-12-31", 25);
      expect(dec26.start).toBe("2025-12-25");
      expect(dec26.end).toBe("2026-01-24");
      expect(dec26.label).toBe("25 Dec 2025 - 24 Jan 2026");

      const jan24 = getCycleFor("2026-01-24", 25);
      expect(jan24.start).toBe("2025-12-25");
      expect(jan24.end).toBe("2026-01-24");

      const jan25 = getCycleFor("2026-01-25", 25);
      expect(jan25.start).toBe("2026-01-25");
      expect(jan25.end).toBe("2026-02-24");
    });

    it("handles February and leap years for startDay = 29 and 30", () => {
      // Non-leap year 2025: Feb has 28 days, so startDay = 29 clamps to Feb 28
      const jan2025 = getCycleFor("2025-02-15", 29);
      expect(jan2025.start).toBe("2025-01-29");
      expect(jan2025.end).toBe("2025-02-27");

      const feb2025 = getCycleFor("2025-02-28", 29);
      expect(feb2025.start).toBe("2025-02-28");
      expect(feb2025.end).toBe("2025-03-28");

      // Leap year 2024: Feb has 29 days, so startDay = 29 starts on Feb 29 (and 30 clamps to Feb 29)
      const jan2024 = getCycleFor("2024-02-28", 29);
      expect(jan2024.start).toBe("2024-01-29");
      expect(jan2024.end).toBe("2024-02-28");

      const feb2024 = getCycleFor("2024-02-29", 29);
      expect(feb2024.start).toBe("2024-02-29");
      expect(feb2024.end).toBe("2024-03-28");
    });
  });

  describe("short-month clamping for startDay = 31", () => {
    it("starts on last day of short months and never gaps or overlaps across an entire year", () => {
      // Non-leap 2026 check: Apr has 30, Feb has 28, Mar has 31
      const cJan = getCycleFor("2026-01-31", 31);
      expect(cJan.start).toBe("2026-01-31");
      expect(cJan.end).toBe("2026-02-27"); // Feb starts 2026-02-28

      const cFeb = getCycleFor("2026-02-28", 31);
      expect(cFeb.start).toBe("2026-02-28");
      expect(cFeb.end).toBe("2026-03-30"); // Mar starts 2026-03-31

      const cMar = getCycleFor("2026-03-31", 31);
      expect(cMar.start).toBe("2026-03-31");
      expect(cMar.end).toBe("2026-04-29"); // Apr has 30 days -> starts 2026-04-30

      const cApr = getCycleFor("2026-04-30", 31);
      expect(cApr.start).toBe("2026-04-30");
      expect(cApr.end).toBe("2026-05-30"); // May starts 2026-05-31

      // Leap year 2024 check for Feb 29
      const cJanLeap = getCycleFor("2024-02-15", 31);
      expect(cJanLeap.start).toBe("2024-01-31");
      expect(cJanLeap.end).toBe("2024-02-28");

      const cFebLeap = getCycleFor("2024-02-29", 31);
      expect(cFebLeap.start).toBe("2024-02-29");
      expect(cFebLeap.end).toBe("2024-03-30");
    });
  });

  describe("weekend shift to previous Friday", () => {
    it("shifts Saturday start (2026-10-25 is Sunday, 2026-07-25 is Saturday) to previous Friday", () => {
      // 2026-10-25 is Sunday -> shifts to Friday 2026-10-23
      // 2026-11-25 is Wednesday -> stays 2026-11-25
      const octCycle = getCycleFor("2026-10-24", 25, { shiftWeekendToFriday: true });
      expect(octCycle.start).toBe("2026-10-23");
      expect(octCycle.end).toBe("2026-11-24");

      // Date 2026-10-23 already belongs to shifted Oct-25 cycle, whereas 2026-10-22 ends Sep cycle!
      const onOct22 = getCycleFor("2026-10-22", 25, { shiftWeekendToFriday: true });
      expect(onOct22.end).toBe("2026-10-22");
      expect(onOct22.start).toBe("2026-09-25"); // 2026-09-25 is Friday

      // 2026-07-25 is Saturday -> shifts to Friday 2026-07-24
      const julCycle = getCycleFor("2026-07-24", 25, { shiftWeekendToFriday: true });
      expect(julCycle.start).toBe("2026-07-24");
      expect(julCycle.end).toBe("2026-08-24"); // 2026-08-25 is Tuesday
    });

    it("handles startDay=1 weekend shift crossing back into previous calendar month without overlap", () => {
      // 2026-11-01 is Sunday -> shifts to Friday 2026-10-30
      // 2026-10-01 is Thursday -> stays 2026-10-01
      // 2026-12-01 is Tuesday -> stays 2026-12-01
      const onOct30 = getCycleFor("2026-10-30", 1, { shiftWeekendToFriday: true });
      expect(onOct30.start).toBe("2026-10-30");
      expect(onOct30.end).toBe("2026-11-30");

      const onOct29 = getCycleFor("2026-10-29", 1, { shiftWeekendToFriday: true });
      expect(onOct29.start).toBe("2026-10-01");
      expect(onOct29.end).toBe("2026-10-29");
    });
  });

  describe("DST and timezone-string safety", () => {
    it("preserves ISO date boundaries without UTC-midnight off-by-one shift across DST transitions", () => {
      // Even during US spring forward (2026-03-08) and fall back (2026-11-01),
      // calendar strings and noon/midnight UTC strings stay exact
      expect(toLocalDateString("2026-11-01T00:00:00.000Z")).toBe("2026-11-01");
      expect(toLocalDateString("2026-03-08T23:59:59Z")).toBe("2026-03-08");

      const dstCycle = getCycleFor("2026-03-08T00:00:00.000Z", 8);
      expect(dstCycle.start).toBe("2026-03-08");
      expect(dstCycle.end).toBe("2026-04-07");
      expect(dstCycle.totalDays).toBe(31);
    });
  });

  describe("getCurrentCycle, getPreviousCycles, shiftCycle, daysLeftInCycle, getCycleProgress", () => {
    it("lists previous N cycles contiguously and computes daysLeft/progress accurately", () => {
      const cfg = { cycleStartDay: 25, shiftWeekendToFriday: false };
      const cycles = getPreviousCycles(4, cfg, "2026-11-10");
      expect(cycles).toHaveLength(4);
      expect(cycles.map((c) => `${c.start}..${c.end}`)).toEqual([
        "2026-07-25..2026-08-24",
        "2026-08-25..2026-09-24",
        "2026-09-25..2026-10-24",
        "2026-10-25..2026-11-24",
      ]);

      const current = getCurrentCycle(cfg, "2026-11-10");
      expect(shiftCycle(current, -1, cfg)).toEqual(cycles[2]);
      expect(daysLeftInCycle(cfg, "2026-11-24")).toBe(0);
      expect(daysLeftInCycle(cfg, "2026-11-20")).toBe(4);

      const progMid = getCycleProgress(cfg, "2026-11-09"); // Oct 25 to Nov 24 is 31 days; Nov 9 is day 16
      expect(progMid.daysElapsed).toBe(16);
      expect(progMid.daysLeft).toBe(15);
      expect(progMid.totalDays).toBe(31);
      expect(progMid.timeProgressPct).toBe(Math.round((16 / 31) * 100));
    });
  });
});
