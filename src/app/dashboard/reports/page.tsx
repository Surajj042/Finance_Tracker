import { getCurrentUser } from '@/utils/supabase/server'
import { redirect } from 'next/navigation'
import ReportsClient from './reports-client'
import { db } from '@/db'
import { accounts, categories, transactions } from '@/db/schema'
import { eq, desc } from 'drizzle-orm'

export default async function ReportsPage() {
  const user = await getCurrentUser()
  if (!user) {
    redirect('/login')
  }

  // Fetch accounts, categories, and transactions concurrently in a single round-trip
  const [userAccounts, userCategories, userTransactions] = await Promise.all([
    db.select().from(accounts).where(eq(accounts.userId, user.id)),
    db.select().from(categories).where(eq(categories.userId, user.id)),
    db
      .select()
      .from(transactions)
      .where(eq(transactions.userId, user.id))
      .orderBy(desc(transactions.date)),
  ])

  // Current Net Worth in minor units (integer cents)
  const currentNetWorthCents = userAccounts.reduce((acc, a) => acc + a.balance, 0)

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
  const now = new Date()
  
  for (let i = 11; i >= 0; i--) {
    const d = new Date(now.getFullYear(), now.getMonth() - i, 1)
    months.push({
      year: d.getFullYear(),
      month: d.getMonth(),
      monthName: d.toLocaleString('default', { month: 'short' }),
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
    if (t.type === 'transfer') return
    
    const d = new Date(t.date)
    const monthData = months.find(m => m.year === d.getFullYear() && m.month === d.getMonth())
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
    
    m.savingsRate = m.incomeCents > 0 ? ((m.incomeCents - m.expenseCents) / m.incomeCents) * 100 : 0
  }

  // Category Rankings in minor units for the 12-month period (excluding future-dated transactions)
  const categoryMap = new Map<string, number>()
  let totalExpenseCents = 0
  const reportStartDate = new Date(now.getFullYear(), now.getMonth() - 11, 1)
  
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
  
  const netIncome = currentMonth.income - currentMonth.expense
  const lastNetIncome = lastMonth.income - lastMonth.expense
  const netIncomeTrend = lastNetIncome !== 0 ? ((netIncome - lastNetIncome) / Math.abs(lastNetIncome)) * 100 : 0

  const expenseTrend = lastMonth.expense !== 0 ? ((currentMonth.expense - lastMonth.expense) / lastMonth.expense) * 100 : 0
  const savingsRateTrend = currentMonth.savingsRate - lastMonth.savingsRate

  const avgSpending = months.reduce((acc, m) => acc + m.expense, 0) / 12
  const avgSpendingTrend = avgSpending > 0 ? ((currentMonth.expense - avgSpending) / avgSpending) * 100 : 0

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
