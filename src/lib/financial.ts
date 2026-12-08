import { getCurrencyMinorScale } from './currency';
import { parseUtcDate, toLocalDateString } from './budget-cycle';

/**
 * Deterministic Financial Calculations & Minor-Unit Math Engine for FinSpace
 * All monetary amounts are computed strictly in integer minor units (default 1.00 = 100;
 * 3-decimal currencies such as BHD/KWD use 1.000 = 1000).
 * Prevents IEEE 754 floating-point drift (0.1 + 0.2 != 0.3) across the application.
 */

export function roundHalfAway(value: number): number {
  if (!Number.isFinite(value) || value === 0) return 0;
  return (value < 0 ? -1 : 1) * Math.round(Math.abs(value));
}

export function toMinorUnits(amount: number, currency?: string): number {
  if (!Number.isFinite(amount)) return 0;
  const scale = getCurrencyMinorScale(currency);
  // Use Number.EPSILON to guarantee clean floating-point rounding (e.g. 1.005 * 100)
  const sign = amount < 0 ? -1 : 1;
  return sign * Math.round((Math.abs(amount) + Number.EPSILON) * scale);
}

export function fromMinorUnits(cents: number, currency?: string): number {
  if (!Number.isFinite(cents)) return 0;
  return cents / getCurrencyMinorScale(currency);
}

/**
 * Parses a date input. Calendar-only strings (YYYY-MM-DD) are anchored at
 * 12:00 UTC so local rendering does not slip to the previous day in
 * negative-offset timezones.
 * shortcut: date-only values are not timezone-aware beyond ±12h; upgrade if
 * per-user timezone rendering is added.
 */
export function parseDateInput(value: string | Date): Date {
  if (value instanceof Date) return value;
  if (/^\d{4}-\d{2}-\d{2}$/.test(value)) return new Date(`${value}T12:00:00.000Z`);
  // Slash dates are calendar-only; anchor the parsed day at noon UTC so the
  // stored instant does not slip to the previous day in negative offsets.
  const slashDate = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(value.trim());
  if (slashDate) {
    return new Date(Date.UTC(Number(slashDate[3]), Number(slashDate[1]) - 1, Number(slashDate[2]), 12));
  }
  const trimmed = value.trim();
  const naiveIso = /^(\d{4}-\d{2}-\d{2})[T\s](\d{2}:\d{2}(?::\d{2}(?:\.\d+)?)?)$/.exec(trimmed);
  if (naiveIso) {
    return new Date(`${naiveIso[1]}T${naiveIso[2]}Z`);
  }
  return new Date(trimmed);
}

/**
 * Client-side companion to parseDateInput: turns a calendar date into a
 * local-noon instant, so the stored timestamp renders as the same calendar
 * day in the user's timezone.
 */
export function dateOnlyToLocalNoonISO(value: string): string {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return value;
  const [year, month, day] = value.split('-').map(Number);
  return new Date(year, month - 1, day, 12, 0, 0, 0).toISOString();
}

/**
 * Robustly parses user-entered monetary strings into finite numbers.
 * Safely handles:
 * - Thousands separators with commas ("1,234.56" -> 1234.56)
 * - Indian / Nepali Lakh & Crore grouping ("12,34,567.89" -> 1234567.89)
 * - European period-separated notation ("1.234,56" -> 1234.56)
 * - Leading currency symbols ("$1,500.00", "Rs. 25,000", "€100")
 * - Spaces ("1 234.56" -> 1234.56)
 * - Empty string / null / undefined -> 0
 */
export function parseUserAmount(input: string | number | null | undefined): number {
  if (input === null || input === undefined) return 0;
  if (typeof input === 'number') {
    return Number.isFinite(input) ? input : 0;
  }
  let clean = String(input).trim();
  if (!clean) return 0;

  let sign = 1;
  if (clean.startsWith('-') || clean.startsWith('+')) {
    if (clean.startsWith('-')) sign = -1;
    clean = clean.slice(1).trim();
  }

  // Strip leading currency symbols or 3-letter currency codes ($, Rs., CA$, A$, NPR, USD, etc.)
  clean = clean
    .replace(/^(?:Rs\.?|CA\$|A\$|[$€£¥₹]|(?:NPR|USD|EUR|GBP|INR|CAD|AUD|JPY|BHD|KWD)\b)\s*/i, '')
    .trim();

  if (clean.startsWith('-') || clean.startsWith('+')) {
    if (clean.startsWith('-')) sign *= -1;
    clean = clean.slice(1).trim();
  }
  if (!clean) return Number.NaN;

  // Strip all whitespace (tabs, spaces, NBSP) so "1 234,56" and "1\t000" normalize before separator detection
  clean = clean.replace(/\s+/g, '');

  // Handle European format where '.' is thousands and ',' is decimal (e.g. "1.234,56")
  if (clean.includes(',') && clean.includes('.')) {
    if (clean.lastIndexOf(',') > clean.lastIndexOf('.')) {
      clean = clean.replace(/\./g, '').replace(',', '.');
    } else {
      clean = clean.replace(/,/g, '');
    }
  } else if (clean.includes(',') && !clean.includes('.')) {
    const parts = clean.split(',');
    if (parts.length === 2 && parts[1].length <= 2) {
      clean = parts[0] + '.' + parts[1];
    } else {
      clean = clean.replace(/,/g, '');
    }
  }

  // Reject scientific notation ("1e3"), hex, Infinity, NaN literals, and malformed separators
  if (!/^(?:\d+(?:\.\d+)?|\.\d+)$/.test(clean)) {
    return Number.NaN;
  }

  const parsed = Number(clean);
  if (!Number.isFinite(parsed)) return Number.NaN;
  return parsed === 0 ? 0 : sign * parsed;
}

export function calculateTransactionAmount(amount: number, type: 'income' | 'expense' | 'transfer'): number {
  const minorUnits = toMinorUnits(amount);
  if (type === 'expense') {
    return -Math.abs(minorUnits);
  }
  return Math.abs(minorUnits);
}

export function calculateTransferAmount(amount: number, leg: 'source' | 'destination'): number {
  const minorUnits = toMinorUnits(amount);
  return leg === 'source' ? -Math.abs(minorUnits) : Math.abs(minorUnits);
}

/**
 * Calculates savings rate percentage from income and expense in minor units.
 * Handles division by zero, negative cash flow, and NaN protection.
 */
export function calculateSavingsRate(incomeCents: number, expenseCents: number, clamp = false): number {
  if (incomeCents <= 0) return 0;
  const rawRate = ((incomeCents - expenseCents) / incomeCents) * 100;
  if (!Number.isFinite(rawRate)) return 0;
  const rounded = roundHalfAway(rawRate * 10) / 10;
  return clamp ? Math.max(0, Math.min(100, rounded)) : rounded;
}

/**
 * Computes remaining budget and spending percentage in integer cents.
 */
export function calculateBudgetRemaining(budgetCents: number, spentCents: number): {
  remainingCents: number;
  overspentCents: number;
  percentSpent: number;
  isOverBudget: boolean;
} {
  const safeBudget = Math.max(0, budgetCents);
  const safeSpent = Math.max(0, spentCents);
  const remainingCents = safeBudget - safeSpent;
  const overspentCents = Math.max(0, safeSpent - safeBudget);
  const percentSpent = safeBudget > 0 ? Math.round((safeSpent / safeBudget) * 100) : 0;
  const isOverBudget = safeSpent > safeBudget;

  return {
    remainingCents,
    overspentCents,
    percentSpent,
    isOverBudget
  };
}

/**
 * Computes savings goal progress and completion state in integer cents.
 */
export function calculateGoalProgress(targetAmountCents: number, currentAmountCents: number): {
  percent: number;
  remainingCents: number;
  isCompleted: boolean;
} {
  const target = Math.max(0, targetAmountCents);
  const saved = Math.max(0, currentAmountCents);
  const remainingCents = Math.max(0, target - saved);
  const isCompleted = saved >= target && target > 0;
  const percent =
    target <= 0
      ? 0
      : isCompleted
        ? 100
        : Math.min(99, Math.round((saved / target) * 100));

  return {
    percent,
    remainingCents,
    isCompleted
  };
}

/**
 * Next date advance calculation for recurring transactions.
 * Preserves anchor date across month end boundaries (e.g. Jan 31 -> Feb 28 -> Mar 31).
 * Accurately handles leap years for Feb 29.
 */
export function calculateNextRecurringDate(currentDate: Date, frequency: string, startDate?: Date): Date {
  const next = new Date(currentDate);
  const anchor = startDate ? new Date(startDate) : currentDate;
  const targetDay = anchor.getUTCDate();

  if (frequency === 'daily') {
    next.setUTCDate(next.getUTCDate() + 1);
  } else if (frequency === 'weekly') {
    next.setUTCDate(next.getUTCDate() + 7);
  } else if (frequency === 'monthly') {
    const curYear = next.getUTCFullYear();
    const curMonth = next.getUTCMonth();
    const nextMonth = curMonth + 1;
    const targetYear = curYear + Math.floor(nextMonth / 12);
    const normalizedNextMonth = nextMonth % 12;
    // Days in the target month:
    const daysInNextMonth = new Date(Date.UTC(targetYear, normalizedNextMonth + 1, 0)).getUTCDate();
    const day = Math.min(targetDay, daysInNextMonth);
    return new Date(Date.UTC(targetYear, normalizedNextMonth, day, anchor.getUTCHours(), anchor.getUTCMinutes(), anchor.getUTCSeconds(), anchor.getUTCMilliseconds()));
  } else if (frequency === 'yearly') {
    const targetYear = next.getUTCFullYear() + 1;
    const targetMonth = anchor.getUTCMonth();
    const daysInTargetMonth = new Date(Date.UTC(targetYear, targetMonth + 1, 0)).getUTCDate();
    const day = Math.min(targetDay, daysInTargetMonth);
    return new Date(Date.UTC(targetYear, targetMonth, day, anchor.getUTCHours(), anchor.getUTCMinutes(), anchor.getUTCSeconds(), anchor.getUTCMilliseconds()));
  }
  return next;
}

/**
 * Expand all due calendar dates (YYYY-MM-DD) for an active recurring rule
 * falling within [windowStartStr, windowEndStr] inclusive (respecting endDate).
 * Overdue rules (nextDate before windowStartStr) return [] so callers keep
 * overdue bills separate from upcoming window totals.
 */
export function expandRecurringDueDates(
  rule: {
    nextDate?: string | Date | null;
    startDate?: string | Date | null;
    endDate?: string | Date | null;
    frequency: string;
  },
  windowStartStr: string,
  windowEndStr: string,
  timeZone?: string
): string[] {
  if (!rule.nextDate || windowEndStr < windowStartStr) return [];
  const firstDate = parseUtcDate(rule.nextDate);
  if (Number.isNaN(firstDate.getTime())) return [];

  const firstDueStr = toLocalDateString(firstDate, timeZone);
  if (firstDueStr < windowStartStr || firstDueStr > windowEndStr) return [];

  const endStr = rule.endDate ? toLocalDateString(parseUtcDate(rule.endDate), timeZone) : null;
  const limitStr = endStr && endStr < windowEndStr ? endStr : windowEndStr;
  const anchor = rule.startDate ? parseUtcDate(rule.startDate) : firstDate;
  const effectiveAnchor = Number.isNaN(anchor.getTime()) ? firstDate : anchor;

  const dates: string[] = [];
  let cur = firstDate;
  for (let i = 0; i < 366; i++) {
    const dueStr = toLocalDateString(cur, timeZone);
    if (dueStr > limitStr) break;
    if (dueStr >= windowStartStr) dates.push(dueStr);
    const next = calculateNextRecurringDate(cur, rule.frequency, effectiveAnchor);
    if (next.getTime() <= cur.getTime()) break;
    cur = next;
  }
  return dates;
}

/**
 * Produces timezone-safe UTC month boundary timestamps for database queries.
 */
export function getUTCMonthRange(year: number, month: number): { start: Date; end: Date } {
  const start = new Date(Date.UTC(year, month, 1, 0, 0, 0, 0));
  const end = new Date(Date.UTC(year, month + 1, 0, 23, 59, 59, 999));
  return { start, end };
}
