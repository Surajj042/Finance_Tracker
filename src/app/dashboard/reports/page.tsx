import { createClient } from '@/utils/supabase/server'
import ReportsClient from './reports-client'
import { db } from '@/db'
import { accounts, categories, transactions } from '@/db/schema'
import { eq, desc } from 'drizzle-orm'

import { connection } from 'next/server'

export const instant = false;

export default async function ReportsPage() {
  await connection()
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return null;

  const userAccounts = await db.select().from(accounts).where(eq(accounts.userId, user.id));
  const userCategories = await db.select().from(categories).where(eq(categories.userId, user.id));
  const userTransactions = await db.select().from(transactions).where(eq(transactions.userId, user.id)).orderBy(desc(transactions.date));

  // Current Net Worth
  let currentNetWorth = userAccounts.reduce((acc, a) => acc + (a.balance / 100), 0);

  // Group transactions by month for the last 12 months
  const months: any[] = [];
  const now = new Date();
  
  for (let i = 11; i >= 0; i--) {
    const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
    months.push({
      year: d.getFullYear(),
      month: d.getMonth(),
      monthName: d.toLocaleString('default', { month: 'short' }),
      income: 0,
      expense: 0,
      netWorth: 0,
      savingsRate: 0
    });
  }

  // Assign transactions to months
  userTransactions.forEach(t => {
    if (t.type === 'transfer') return;
    
    const d = new Date(t.date);
    const monthData = months.find(m => m.year === d.getFullYear() && m.month === d.getMonth());
    if (monthData) {
      if (t.type === 'income') monthData.income += t.amount / 100;
      else if (t.type === 'expense') monthData.expense += Math.abs(t.amount) / 100;
    }
  });

  // Calculate Net Worth history (going backwards)
  // Current Net Worth is at the end of the current month (last element in months)
  let runningNW = currentNetWorth;
  for (let i = 11; i >= 0; i--) {
    const m = months[i];
    m.netWorth = runningNW;
    
    // To get the NW at the end of the *previous* month, we subtract this month's cash flow
    const cashFlow = m.income - m.expense;
    runningNW -= cashFlow;
    
    // Calculate savings rate
    m.savingsRate = m.income > 0 ? ((m.income - m.expense) / m.income) * 100 : 0;
  }

  // Category Rankings (for the current month or overall? Let's do overall or YTD)
  const categoryMap = new Map<string, number>();
  let totalExpense = 0;
  
  userTransactions.forEach(t => {
    if (t.type !== 'expense' || !t.categoryId) return;
    const cat = userCategories.find(c => c.id === t.categoryId);
    if (!cat) return;
    
    const amount = Math.abs(t.amount) / 100;
    categoryMap.set(cat.name, (categoryMap.get(cat.name) || 0) + amount);
    totalExpense += amount;
  });

  const categoryRankings = Array.from(categoryMap.entries())
    .map(([category, amount]) => ({
      category,
      amount,
      percentage: totalExpense > 0 ? (amount / totalExpense) * 100 : 0,
      trend: "0%" // Mock trend for now
    }))
    .sort((a, b) => b.amount - a.amount)
    .slice(0, 6);

  // Key Metrics
  const currentMonth = months[11];
  const lastMonth = months[10] || { income: 0, expense: 0, netWorth: 0, savingsRate: 0 };
  
  const netIncome = currentMonth.income - currentMonth.expense;
  const lastNetIncome = lastMonth.income - lastMonth.expense;
  const netIncomeTrend = lastNetIncome !== 0 ? ((netIncome - lastNetIncome) / Math.abs(lastNetIncome)) * 100 : 0;

  const expenseTrend = lastMonth.expense !== 0 ? ((currentMonth.expense - lastMonth.expense) / lastMonth.expense) * 100 : 0;
  const savingsRateTrend = currentMonth.savingsRate - lastMonth.savingsRate; // direct diff

  const avgSpending = months.reduce((acc, m) => acc + m.expense, 0) / 12;
  const avgSpendingTrend = avgSpending > 0 ? ((currentMonth.expense - avgSpending) / avgSpending) * 100 : 0;

  const nwChange = currentMonth.netWorth - lastMonth.netWorth;
  const nwTrend = lastMonth.netWorth !== 0 ? (nwChange / Math.abs(lastMonth.netWorth)) * 100 : 0;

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
  };

  // Insights
  const insights = [];
  if (expenseTrend < 0) insights.push({ text: `Your spending decreased ${Math.abs(expenseTrend).toFixed(1)}% this month.`, positive: true });
  else if (expenseTrend > 0) insights.push({ text: `Your spending increased ${expenseTrend.toFixed(1)}% this month.`, positive: false });

  if (currentMonth.savingsRate > 20) insights.push({ text: `You saved a healthy ${currentMonth.savingsRate.toFixed(1)}% of your income this month.`, positive: true });
  
  if (avgSpendingTrend > 10) insights.push({ text: `Your expenses are trending ${avgSpendingTrend.toFixed(1)}% higher than your 12-month average.`, positive: false });
  else if (avgSpendingTrend < -10) insights.push({ text: `Great job! Your expenses are ${Math.abs(avgSpendingTrend).toFixed(1)}% below your 12-month average.`, positive: true });

  if (insights.length === 0) insights.push({ text: "You're on track with your finances.", positive: true });

  // Map to the client shape
  const yearlyData = months.map(m => ({
    month: m.monthName,
    income: m.income,
    expense: m.expense,
    netWorth: m.netWorth,
    savingsRate: m.savingsRate
  }));

  return <ReportsClient 
    yearlyData={yearlyData}
    categoryRankings={categoryRankings}
    insights={insights.slice(0, 3)}
    keyMetrics={keyMetrics}
    user={user}
  />
}
