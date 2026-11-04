import { getCurrentUser } from '@/utils/supabase/server'
import { redirect } from 'next/navigation'
import ReportsClient from './reports-client'
import { db } from '@/db'
import { transactions } from '@/db/schema'
import { eq, desc, and, gte } from 'drizzle-orm'
import { getCachedAccounts, getCachedCategories } from '@/lib/data/cached-queries'

export default async function ReportsPage() {
  const user = await getCurrentUser()
  if (!user) {
    redirect('/login')
  }

  const now = new Date()
  const reportStartDate = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 11, 1))

  // Fetch cached accounts, cached categories, and filtered 12-month transactions concurrently
  const [userAccounts, userCategories, userTransactions] = await Promise.all([
    getCachedAccounts(user.id),
    getCachedCategories(user.id),
    db
      .select({
        id: transactions.id,
        amount: transactions.amount,
        type: transactions.type,
        date: transactions.date,
        categoryId: transactions.categoryId,
        transferGroupId: transactions.transferGroupId,
      })
      .from(transactions)
      .where(
        and(
          eq(transactions.userId, user.id),
          gte(transactions.date, reportStartDate)
        )
      )
      .orderBy(desc(transactions.date)),
  ])

  // Current Net Worth in minor units (integer cents), excluding archived accounts
  const currentNetWorthCents = userAccounts
    .filter(a => !a.isArchived)
    .reduce((acc, a) => acc + a.balance, 0)

  // Group transactions by month for the last 12 months using integer cents to avoid float drift
  interface MonthBucket {
    year: number
    month: number
    monthName: string
    incomeCents: number
    expenseCents: number
    income: number
    expense: number
    netWorth: number
    savingsRate: number
  }

  const months: MonthBucket[] = []
  
  for (let i = 11; i >= 0; i--) {
    const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - i, 1))
    months.push({
      year: d.getUTCFullYear(),
      month: d.getUTCMonth(),
      monthName: d.toLocaleString('default', { month: 'short', timeZone: 'UTC' }),
      incomeCents: 0,
      expenseCents: 0,
      income: 0,
      expense: 0,
      netWorth: 0,
      savingsRate: 0
    })
  }

  // Assign transactions to months using integer cents
  userTransactions.forEach(t => {
    if (t.type === 'transfer' || Boolean(t.transferGroupId)) return
    
    const d = new Date(t.date)
    const monthData = months.find(m => m.year === d.getUTCFullYear() && m.month === d.getUTCMonth())
    if (monthData) {
      if (t.type === 'income') monthData.incomeCents += t.amount
      else if (t.type === 'expense') monthData.expenseCents += Math.abs(t.amount)
    }
  })

  // Calculate Net Worth history going backwards using integer cents
  let runningNWCents = currentNetWorthCents
  for (let i = 11; i >= 0; i--) {
    const m = months[i]
    m.income = m.incomeCents / 100
    m.expense = m.expenseCents / 100
    m.netWorth = runningNWCents / 100
    
    // To get the NW at the end of the previous month, subtract this month's cash flow
    const cashFlowCents = m.incomeCents - m.expenseCents
    runningNWCents -= cashFlowCents
    
    m.savingsRate = m.incomeCents > 0 
      ? Math.max(0, Math.min(100, Math.round(((m.incomeCents - m.expenseCents) / m.incomeCents) * 1000) / 10))
      : 0
  }

  // Category Rankings in minor units for the 12-month period (excluding future-dated transactions)
  const categoryMap = new Map<string, number>()
  let totalExpenseCents = 0
  
  userTransactions.forEach(t => {
    if (t.type !== 'expense' || !t.categoryId) return
    const tDate = new Date(t.date)
    if (tDate < reportStartDate || tDate > now) return
    const cat = userCategories.find(c => c.id === t.categoryId)
    if (!cat) return
    
    const amountCents = Math.abs(t.amount)
    categoryMap.set(cat.name, (categoryMap.get(cat.name) || 0) + amountCents)
    totalExpenseCents += amountCents
  })

  const categoryRankings = Array.from(categoryMap.entries())
    .map(([category, amountCents]) => ({
      category,
      amount: amountCents / 100,
      percentage: totalExpenseCents > 0 ? (amountCents / totalExpenseCents) * 100 : 0,
      trend: "0%"
    }))
    .sort((a, b) => b.amount - a.amount)
    .slice(0, 6)

  // Key Metrics
  const currentMonth = months[11]
  const lastMonth = months[10] || { income: 0, expense: 0, netWorth: 0, savingsRate: 0 }
  
  const netIncomeCents = currentMonth.incomeCents - currentMonth.expenseCents
  const lastNetIncomeCents = (lastMonth.incomeCents || 0) - (lastMonth.expenseCents || 0)
  const netIncome = netIncomeCents / 100
  const netIncomeTrend = lastNetIncomeCents !== 0 ? ((netIncomeCents - lastNetIncomeCents) / Math.abs(lastNetIncomeCents)) * 100 : 0

  const expenseTrend = (lastMonth.expenseCents || 0) !== 0 
    ? ((currentMonth.expenseCents - lastMonth.expenseCents) / lastMonth.expenseCents) * 100 
    : 0
  const savingsRateTrend = currentMonth.savingsRate - lastMonth.savingsRate

  const avgSpendingCents = Math.round(months.reduce((acc, m) => acc + m.expenseCents, 0) / 12)
  const avgSpending = avgSpendingCents / 100
  const avgSpendingTrend = avgSpendingCents > 0 ? ((currentMonth.expenseCents - avgSpendingCents) / avgSpendingCents) * 100 : 0

  const nwChange = currentMonth.netWorth - lastMonth.netWorth
  const nwTrend = lastMonth.netWorth !== 0 ? (nwChange / Math.abs(lastMonth.netWorth)) * 100 : 0

  const keyMetrics = {
    netIncome,
    netIncomeTrend,
    totalSpending: currentMonth.expense,
    expenseTrend,
    savingsRate: currentMonth.savingsRate,
    savingsRateTrend,
    avgSpending,
    avgSpendingTrend,
    nwChange,
    nwTrend
  }

  // Insights
  const insights = []
  if (expenseTrend < 0) insights.push({ text: `Your spending decreased ${Math.abs(expenseTrend).toFixed(1)}% this month.`, positive: true })
  else if (expenseTrend > 0) insights.push({ text: `Your spending increased ${expenseTrend.toFixed(1)}% this month.`, positive: false })

  if (currentMonth.savingsRate > 20) insights.push({ text: `You saved a healthy ${currentMonth.savingsRate.toFixed(1)}% of your income this month.`, positive: true })
  
  if (avgSpendingTrend > 10) insights.push({ text: `Your expenses are trending ${avgSpendingTrend.toFixed(1)}% higher than your 12-month average.`, positive: false })
  else if (avgSpendingTrend < -10) insights.push({ text: `Great job! Your expenses are ${Math.abs(avgSpendingTrend).toFixed(1)}% below your 12-month average.`, positive: true })

  if (insights.length === 0) insights.push({ text: "You're on track with your finances.", positive: true })

  // Map to the client shape
  const yearlyData = months.map(m => ({
    month: m.monthName,
    income: m.income,
    expense: m.expense,
    netWorth: m.netWorth,
    savingsRate: m.savingsRate
  }))

  return (
    <ReportsClient 
      yearlyData={yearlyData}
      categoryRankings={categoryRankings}
      insights={insights.slice(0, 3)}
      keyMetrics={keyMetrics}
      user={user}
    />
  )
}
