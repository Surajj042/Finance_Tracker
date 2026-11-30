import {
  addMonths,
  differenceInCalendarDays,
  format,
  getDay,
  getDaysInMonth,
  parseISO,
  startOfDay,
  subDays,
} from "date-fns";

export interface BudgetCycleConfig {
  cycleStartDay: number;
  shiftWeekendToFriday: boolean;
}

export const DEFAULT_BUDGET_CYCLE: BudgetCycleConfig = {
  cycleStartDay: 1,
  shiftWeekendToFriday: false,
};

export interface BudgetCycle {
  /** Inclusive start date in local calendar format (YYYY-MM-DD) */
  start: string;
  /** Inclusive end date in local calendar format (YYYY-MM-DD) */
  end: string;
  /** Display label, e.g. "25 Oct - 24 Nov" or "November 2026" for default calendar cycle */
  label: string;
  /** Always explicit range format, e.g. "25 Oct - 24 Nov" */
  rangeLabel: string;
  /** Compact axis label, e.g. "25 Oct" or "Nov" for standard calendar months */
  shortLabel: string;
  /** Nominal anchor year & 0-indexed month used to generate this cycle */
  anchorYear: number;
  anchorMonth: number;
  /** Total calendar days in this cycle (inclusive) */
  totalDays: number;
}

export interface CycleProgress {
  cycle: BudgetCycle;
  today: string;
  daysLeft: number;
  daysElapsed: number;
  totalDays: number;
  timeProgressPct: number;
  isCurrentCycle: boolean;
}

/**
 * Clamp and normalize a cycle start day into [1, 31].
 */
export function normalizeCycleStartDay(value: unknown): number {
  const num = Number(value);
  if (!Number.isFinite(num)) return 1;
  return Math.min(31, Math.max(1, Math.trunc(num)));
}

/**
 * Normalize raw config (possibly partial/unknown from preferences JSON) safely.
 */
export function normalizeBudgetCycleConfig(
  input?: Partial<BudgetCycleConfig> | null
): BudgetCycleConfig {
  return {
    cycleStartDay: normalizeCycleStartDay(input?.cycleStartDay ?? 1),
    shiftWeekendToFriday: Boolean(input?.shiftWeekendToFriday ?? false),
  };
}

/**
 * Convert a Date or date string into a timezone-safe local YYYY-MM-DD key.
 * ISO date/timestamp strings preserve their leading calendar YYYY-MM-DD rather
 * than shifting midnight UTC backward in negative-offset timezones.
 */
export function toLocalDateString(value: Date | string): string {
  if (typeof value === "string") {
    const trimmed = value.trim();
    const match = trimmed.match(/^(\d{4})-(\d{2})-(\d{2})(?:$|[T\s])/);
    if (match) {
      return `${match[1]}-${match[2]}-${match[3]}`;
    }
    const parsed = new Date(trimmed);
    if (!Number.isNaN(parsed.getTime())) {
      return format(parsed, "yyyy-MM-dd");
    }
    throw new RangeError(`Invalid date input: ${value}`);
  }
  if (Number.isNaN(value.getTime())) {
    throw new RangeError("Invalid Date instance");
  }
  return format(value, "yyyy-MM-dd");
}

function parseLocalDate(dateStr: string): Date {
  return startOfDay(parseISO(dateStr));
}

function getCycleStartForNominalMonth(
  year: number,
  monthZeroIndexed: number,
  config: BudgetCycleConfig
): Date {
  const monthAnchor = new Date(year, monthZeroIndexed, 1);
  const clampedDay = Math.min(config.cycleStartDay, getDaysInMonth(monthAnchor));
  let start = startOfDay(new Date(year, monthZeroIndexed, clampedDay));

  if (config.shiftWeekendToFriday) {
    const dow = getDay(start); // 0 = Sun, 6 = Sat
    if (dow === 6) {
      start = subDays(start, 1);
    } else if (dow === 0) {
      start = subDays(start, 2);
    }
  }

  return start;
}

export function formatCycleRangeLabel(
  startDate: Date,
  endDate: Date,
  options?: { includeYear?: boolean }
): string {
  const crossesYear = startDate.getFullYear() !== endDate.getFullYear();
  if (options?.includeYear || crossesYear) {
    if (crossesYear) {
      return `${format(startDate, "d MMM yyyy")} - ${format(endDate, "d MMM yyyy")}`;
    }
    return `${format(startDate, "d MMM")} - ${format(endDate, "d MMM yyyy")}`;
  }
  return `${format(startDate, "d MMM")} - ${format(endDate, "d MMM")}`;
}

function buildCycleFromAnchor(
  anchorYear: number,
  anchorMonth: number,
  config: BudgetCycleConfig
): BudgetCycle {
  const normalizedAnchor = new Date(anchorYear, anchorMonth, 1);
  const nextAnchor = addMonths(normalizedAnchor, 1);

  const startDate = getCycleStartForNominalMonth(
    normalizedAnchor.getFullYear(),
    normalizedAnchor.getMonth(),
    config
  );
  const nextStartDate = getCycleStartForNominalMonth(
    nextAnchor.getFullYear(),
    nextAnchor.getMonth(),
    config
  );
  const endDate = subDays(nextStartDate, 1);

  const start = format(startDate, "yyyy-MM-dd");
  const end = format(endDate, "yyyy-MM-dd");
  const totalDays = differenceInCalendarDays(endDate, startDate) + 1;
  const isStandardCalendar = config.cycleStartDay === 1 && !config.shiftWeekendToFriday;

  const rangeLabel = formatCycleRangeLabel(startDate, endDate);
  const label = isStandardCalendar ? format(startDate, "MMMM yyyy") : rangeLabel;
  const shortLabel = isStandardCalendar
    ? format(startDate, "MMM")
    : format(startDate, "d MMM");

  return {
    start,
    end,
    label,
    rangeLabel,
    shortLabel,
    anchorYear: normalizedAnchor.getFullYear(),
    anchorMonth: normalizedAnchor.getMonth(),
    totalDays,
  };
}

/**
 * Compute the budget cycle containing `date` given `startDay` (1-31) and options.
 * Handles short months (clamping to month end) and optional weekend->Friday shift.
 */
export function getCycleFor(
  date: Date | string,
  startDay: number | Partial<BudgetCycleConfig> = 1,
  options?: { shiftWeekendToFriday?: boolean }
): BudgetCycle {
  const config: BudgetCycleConfig =
    typeof startDay === "object" && startDay !== null
      ? normalizeBudgetCycleConfig(startDay)
      : normalizeBudgetCycleConfig({
          cycleStartDay: startDay,
          shiftWeekendToFriday: options?.shiftWeekendToFriday,
        });

  const localStr = toLocalDateString(date);
  const target = parseLocalDate(localStr);

  // Candidate nominal months in descending order: next month (handles Friday shift
  // pulling next month's day-1 cycle into end of this month), current month, prev month.
  const baseMonth = new Date(target.getFullYear(), target.getMonth(), 1);
  const candidates = [
    addMonths(baseMonth, 1),
    baseMonth,
    addMonths(baseMonth, -1),
    addMonths(baseMonth, -2),
  ];

  for (const candidate of candidates) {
    const start = getCycleStartForNominalMonth(
      candidate.getFullYear(),
      candidate.getMonth(),
      config
    );
    if (differenceInCalendarDays(target, start) >= 0) {
      return buildCycleFromAnchor(candidate.getFullYear(), candidate.getMonth(), config);
    }
  }

  return buildCycleFromAnchor(baseMonth.getFullYear(), baseMonth.getMonth(), config);
}

/**
 * Shift `cycle` forward (+1, +2...) or backward (-1, -2...) by `offset` cycles.
 */
export function shiftCycle(
  cycle: Pick<BudgetCycle, "anchorYear" | "anchorMonth">,
  offset: number,
  settings?: Partial<BudgetCycleConfig> | null
): BudgetCycle {
  const config = normalizeBudgetCycleConfig(settings);
  const shifted = addMonths(new Date(cycle.anchorYear, cycle.anchorMonth, 1), offset);
  return buildCycleFromAnchor(shifted.getFullYear(), shifted.getMonth(), config);
}

/**
 * Get the current budget cycle for `refDate` (defaults to today).
 */
export function getCurrentCycle(
  settings?: Partial<BudgetCycleConfig> | null,
  refDate: Date | string = new Date()
): BudgetCycle {
  const config = normalizeBudgetCycleConfig(settings);
  return getCycleFor(refDate, config);
}

/**
 * Return `count` cycles ending at the cycle containing `refDate` (chronological order, oldest first).
 * Set `includeCurrent = false` to get `count` strictly prior cycles ending before current cycle.
 */
export function getPreviousCycles(
  count: number,
  settings?: Partial<BudgetCycleConfig> | null,
  refDate: Date | string = new Date(),
  includeCurrent = true
): BudgetCycle[] {
  if (count <= 0) return [];
  const config = normalizeBudgetCycleConfig(settings);
  const current = getCurrentCycle(config, refDate);
  const endOffset = includeCurrent ? 0 : -1;
  const result: BudgetCycle[] = [];
  for (let i = count - 1; i >= 0; i--) {
    result.push(shiftCycle(current, endOffset - i, config));
  }
  return result;
}

/**
 * Number of days left in the active cycle containing `refDate` (0 on the last day of the cycle).
 */
export function daysLeftInCycle(
  settings?: Partial<BudgetCycleConfig> | null,
  refDate: Date | string = new Date()
): number {
  const cycle = getCurrentCycle(settings, refDate);
  const today = parseLocalDate(toLocalDateString(refDate));
  const end = parseLocalDate(cycle.end);
  return Math.max(0, differenceInCalendarDays(end, today));
}

/**
 * Time progress & day counts for `targetCycle` relative to `refDate`.
 */
export function getCycleProgress(
  settings?: Partial<BudgetCycleConfig> | null,
  refDate: Date | string = new Date(),
  targetCycle?: BudgetCycle
): CycleProgress {
  const active = getCurrentCycle(settings, refDate);
  const cycle = targetCycle ?? active;
  const todayStr = toLocalDateString(refDate);
  const todayDate = parseLocalDate(todayStr);
  const startDate = parseLocalDate(cycle.start);
  const endDate = parseLocalDate(cycle.end);

  const isCurrentCycle = todayStr >= cycle.start && todayStr <= cycle.end;
  const daysLeft =
    todayStr < cycle.start
      ? cycle.totalDays
      : todayStr > cycle.end
        ? 0
        : Math.max(0, differenceInCalendarDays(endDate, todayDate));

  const daysElapsed =
    todayStr < cycle.start
      ? 0
      : todayStr > cycle.end
        ? cycle.totalDays
        : Math.min(cycle.totalDays, differenceInCalendarDays(todayDate, startDate) + 1);

  const timeProgressPct =
    cycle.totalDays > 0
      ? Math.min(100, Math.max(0, Math.round((daysElapsed / cycle.totalDays) * 100)))
      : 0;

  return {
    cycle,
    today: todayStr,
    daysLeft,
    daysElapsed,
    totalDays: cycle.totalDays,
    timeProgressPct,
    isCurrentCycle,
  };
}

/**
 * Timezone-safe inclusive check whether a transaction date string/Date falls inside `cycle`.
 */
export function isDateInCycle(
  txDate: Date | string,
  cycle: Pick<BudgetCycle, "start" | "end">
): boolean {
  try {
    const key = toLocalDateString(txDate);
    return key >= cycle.start && key <= cycle.end;
  } catch {
    return false;
  }
}
