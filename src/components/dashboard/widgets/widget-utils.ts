import type { DashboardAggregates } from "@/types/finance";
import {
  BudgetCycleConfig,
  getPreviousCycles,
  isDateInCycle,
  normalizeBudgetCycleConfig,
  toLocalDateString,
} from "@/lib/budget-cycle";

export interface MonthlyBucket {
  year: number;
  month: number; // 0-11
  monthName: string;
  start: string;
  end: string;
  periodLabel: string;
  incomeCents: number;
  expenseCents: number;
  netWorth?: number;
}

export interface DailyBucket {
  date: string;
  name: string;
  incomeCents: number;
  expenseCents: number;
}

import { isIouTransactionType } from "@/lib/ious";

const isTransfer = (t: any) =>
  t.type === "transfer" || Boolean(t.transferGroupId) || isIouTransactionType(t.type);

/**
 * Builds chronological cycle/monthly income/expense buckets.
 * Uses SQL monthlyFlows for standard calendar cycles, and SQL dailyFlows (400-day window)
 * or transactions for custom payday cycles so historical data beyond 150 rows is included.
 */
export function buildMonthlySeries(
  transactions: any[] = [],
  aggregates?: DashboardAggregates | null,
  count = 12,
  now: Date = new Date(),
  crossYearLabel = false,
  budgetCycle?: Partial<BudgetCycleConfig> | null
): MonthlyBucket[] {
  const cfg = normalizeBudgetCycleConfig(budgetCycle);
  const isCustom = cfg.cycleStartDay !== 1 || cfg.shiftWeekendToFriday;
  const cycles = getPreviousCycles(count, cfg, now);
  const refYear = now.getFullYear();

  const buckets: MonthlyBucket[] = cycles.map((c) => ({
    year: c.anchorYear,
    month: c.anchorMonth,
    monthName:
      crossYearLabel && c.anchorYear !== refYear
        ? isCustom
          ? `${c.shortLabel} '${String(c.anchorYear).slice(-2)}`
          : `${c.shortLabel} '${String(c.anchorYear).slice(-2)}`
        : c.shortLabel,
    start: c.start,
    end: c.end,
    periodLabel: c.rangeLabel,
    incomeCents: 0,
    expenseCents: 0,
  }));

  if (!isCustom && aggregates?.monthlyFlows?.length) {
    const byMonth = new Map(buckets.map((b) => [`${b.year}-${b.month}`, b]));
    for (const flow of aggregates.monthlyFlows) {
      const bucket = byMonth.get(`${flow.year}-${flow.month}`);
      if (!bucket) continue;
      bucket.incomeCents += flow.incomeCents;
      bucket.expenseCents += flow.expenseCents;
    }
    return buckets;
  }

  if (aggregates?.dailyFlows?.length) {
    for (const flow of aggregates.dailyFlows) {
      for (const bucket of buckets) {
        if (flow.date >= bucket.start && flow.date <= bucket.end) {
          bucket.incomeCents += flow.incomeCents;
          bucket.expenseCents += flow.expenseCents;
          break;
        }
      }
    }
    return buckets;
  }

  for (const t of transactions) {
    if (!t.date || isTransfer(t)) continue;
    for (const bucket of buckets) {
      if (isDateInCycle(t.date, bucket)) {
        if (t.type === "income") bucket.incomeCents += Math.abs(t.amount);
        else if (t.type === "expense") bucket.expenseCents += Math.abs(t.amount);
        break;
      }
    }
  }

  return buckets;
}

/**
 * Builds daily buckets for the last `count` days (inclusive of today).
 */
export function buildDailySeries(
  transactions: any[] = [],
  aggregates?: DashboardAggregates | null,
  count = 30,
  now: Date = new Date()
): DailyBucket[] {
  const buckets: DailyBucket[] = [];

  for (let i = count - 1; i >= 0; i--) {
    const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() - i));
    buckets.push({
      date: d.toISOString().slice(0, 10),
      name: `${d.toLocaleString("default", { month: "short", timeZone: "UTC" })} ${d.getUTCDate()}`,
      incomeCents: 0,
      expenseCents: 0,
    });
  }

  const byDate = new Map(buckets.map((b) => [b.date, b]));

  if (aggregates?.dailyFlows?.length) {
    for (const flow of aggregates.dailyFlows) {
      const bucket = byDate.get(flow.date);
      if (!bucket) continue;
      bucket.incomeCents += flow.incomeCents;
      bucket.expenseCents += flow.expenseCents;
    }
    return buckets;
  }

  for (const t of transactions) {
    if (!t.date || isTransfer(t)) continue;
    let key = "";
    try {
      key = toLocalDateString(t.date);
    } catch {
      continue;
    }
    const bucket = byDate.get(key);
    if (!bucket) continue;
    if (t.type === "income") bucket.incomeCents += Math.abs(t.amount);
    else if (t.type === "expense") bucket.expenseCents += Math.abs(t.amount);
  }

  return buckets;
}
