import type { DashboardAggregates } from "@/lib/data/dashboard-aggregates";

export interface MonthlyBucket {
  year: number;
  month: number; // 0-11
  monthName: string;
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

const isTransfer = (t: any) => t.type === "transfer" || Boolean(t.transferGroupId);

/**
 * Builds chronological monthly income/expense buckets. Uses SQL aggregates when
 * available so old transactions beyond the 150-row fetch are included.
 */
export function buildMonthlySeries(
  transactions: any[] = [],
  aggregates?: DashboardAggregates | null,
  count = 12,
  now: Date = new Date(),
  crossYearLabel = false
): MonthlyBucket[] {
  const buckets: MonthlyBucket[] = [];

  for (let i = count - 1; i >= 0; i--) {
    const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - i, 1));
    const short = d.toLocaleString("default", { month: "short", timeZone: "UTC" });
    buckets.push({
      year: d.getUTCFullYear(),
      month: d.getUTCMonth(),
      monthName:
        crossYearLabel && d.getUTCFullYear() !== now.getUTCFullYear()
          ? `${short} '${String(d.getUTCFullYear()).slice(-2)}`
          : short,
      incomeCents: 0,
      expenseCents: 0,
    });
  }

  const byMonth = new Map(buckets.map((b) => [`${b.year}-${b.month}`, b]));

  if (aggregates?.monthlyFlows?.length) {
    for (const flow of aggregates.monthlyFlows) {
      const bucket = byMonth.get(`${flow.year}-${flow.month}`);
      if (!bucket) continue;
      bucket.incomeCents += flow.incomeCents;
      bucket.expenseCents += flow.expenseCents;
    }
    return buckets;
  }

  for (const t of transactions) {
    if (isTransfer(t)) continue;
    const d = new Date(t.date);
    if (isNaN(d.getTime())) continue;
    const bucket = byMonth.get(`${d.getUTCFullYear()}-${d.getUTCMonth()}`);
    if (!bucket) continue;
    if (t.type === "income") bucket.incomeCents += Math.abs(t.amount);
    else if (t.type === "expense") bucket.expenseCents += Math.abs(t.amount);
  }

  return buckets;
}

/**
 * Builds daily buckets for the last `count` days (inclusive of today, UTC).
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
    if (isTransfer(t)) continue;
    const d = new Date(t.date);
    if (isNaN(d.getTime())) continue;
    const bucket = byDate.get(d.toISOString().slice(0, 10));
    if (!bucket) continue;
    if (t.type === "income") bucket.incomeCents += Math.abs(t.amount);
    else if (t.type === "expense") bucket.expenseCents += Math.abs(t.amount);
  }

  return buckets;
}
