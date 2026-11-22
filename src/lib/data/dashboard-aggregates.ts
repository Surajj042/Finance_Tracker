import { sql } from 'drizzle-orm'
import { db } from '@/db'

export interface MonthlyFlow {
  year: number
  month: number // 0-11
  incomeCents: number
  expenseCents: number
}

export interface DailyFlow {
  date: string // YYYY-MM-DD (UTC)
  incomeCents: number
  expenseCents: number
}

export interface DashboardAggregates {
  monthlyFlows: MonthlyFlow[]
  investmentFlows: MonthlyFlow[]
  dailyFlows: DailyFlow[]
  earliestTransactionDate: string | null
}

type FlowRow = {
  year: number | string
  month: number | string
  income: number | string
  expense: number | string
}

type DailyRow = {
  day: string
  income: number | string
  expense: number | string
}

const FLOW_SELECT = sql`
  COALESCE(SUM(CASE WHEN type = 'income' THEN ABS(amount) ELSE 0 END), 0)::bigint AS income,
  COALESCE(SUM(CASE WHEN type = 'expense' THEN ABS(amount) ELSE 0 END), 0)::bigint AS expense
`

const EXCLUDE_TRANSFERS = sql`type <> 'transfer' AND transfer_group_id IS NULL`

/**
 * SQL-side aggregates so dashboard charts and KPIs are not limited by the
 * 150-row transaction fetch used for the transaction widgets.
 */
export async function getDashboardAggregates(userId: string): Promise<DashboardAggregates> {
  const now = new Date()
  const dailyStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() - 30)).toISOString()

  const [monthlyRows, investmentRows, dailyRows, earliestRows] = await Promise.all([
    db.execute<FlowRow>(sql`
      SELECT EXTRACT(YEAR FROM date)::int AS year,
             EXTRACT(MONTH FROM date)::int - 1 AS month,
             ${FLOW_SELECT}
      FROM transactions
      WHERE user_id = ${userId} AND ${EXCLUDE_TRANSFERS}
      GROUP BY 1, 2
      ORDER BY 1, 2
    `),
    db.execute<FlowRow>(sql`
      SELECT EXTRACT(YEAR FROM t.date)::int AS year,
             EXTRACT(MONTH FROM t.date)::int - 1 AS month,
             COALESCE(SUM(CASE WHEN t.type = 'income' THEN ABS(t.amount) ELSE 0 END), 0)::bigint AS income,
             COALESCE(SUM(CASE WHEN t.type = 'expense' THEN ABS(t.amount) ELSE 0 END), 0)::bigint AS expense
      FROM transactions t
      JOIN accounts a ON a.id = t.account_id
      WHERE t.user_id = ${userId} AND a.type IN ('investment', 'savings') AND t.type <> 'transfer' AND t.transfer_group_id IS NULL
      GROUP BY 1, 2
      ORDER BY 1, 2
    `),
    db.execute<DailyRow>(sql`
      SELECT to_char(date, 'YYYY-MM-DD') AS day,
             ${FLOW_SELECT}
      FROM transactions
      WHERE user_id = ${userId} AND date >= ${dailyStart} AND ${EXCLUDE_TRANSFERS}
      GROUP BY 1
      ORDER BY 1
    `),
    db.execute<{ earliest: Date | string | null }>(sql`
      SELECT MIN(date) AS earliest FROM transactions WHERE user_id = ${userId}
    `),
  ])

  const toMonthlyFlows = (rows: FlowRow[]): MonthlyFlow[] =>
    rows.map((row) => ({
      year: Number(row.year),
      month: Number(row.month),
      incomeCents: Number(row.income),
      expenseCents: Number(row.expense),
    }))

  return {
    monthlyFlows: toMonthlyFlows(monthlyRows),
    investmentFlows: toMonthlyFlows(investmentRows),
    dailyFlows: dailyRows.map((row) => ({
      date: row.day,
      incomeCents: Number(row.income),
      expenseCents: Number(row.expense),
    })),
    earliestTransactionDate: earliestRows[0]?.earliest
      ? new Date(earliestRows[0].earliest).toISOString()
      : null,
  }
}
