import { getCurrentUser } from '@/utils/supabase/server'
import { redirect } from 'next/navigation'
import PlanningClient from './planning-client'
import { db } from '@/db'
import { budgets, savingsGoals, categories, transactions } from '@/db/schema'
import { eq, and, gte, lte } from 'drizzle-orm'
import { getUTCMonthRange } from '@/lib/financial'

export default async function PlanningPage() {
  const user = await getCurrentUser()
  if (!user) {
    redirect('/login')
  }

  const now = new Date()
  const { start: startOfMonth, end: endOfMonth } = getUTCMonthRange(now.getUTCFullYear(), now.getUTCMonth())

  // Fetch all planning data concurrently in a single round-trip
  const [userBudgets, userGoals, userCategories, currentMonthTransactions] =
    await Promise.all([
      db.select().from(budgets).where(eq(budgets.userId, user.id)),
      db.select().from(savingsGoals).where(eq(savingsGoals.userId, user.id)),
      db.select().from(categories).where(eq(categories.userId, user.id)),
      db
        .select()
        .from(transactions)
        .where(
          and(
            eq(transactions.userId, user.id),
            eq(transactions.type, 'expense'),
            gte(transactions.date, startOfMonth),
            lte(transactions.date, endOfMonth)
          )
        ),
    ])

  const spentByCategory = currentMonthTransactions.reduce((acc, tx) => {
    if (tx.categoryId) {
      acc[tx.categoryId] = (acc[tx.categoryId] || 0) + Math.abs(tx.amount)
    }
    return acc
  }, {} as Record<string, number>)

  const budgetsWithSpent = userBudgets.map((b) => ({
    ...b,
    spent: spentByCategory[b.categoryId] || 0,
  }))

  return (
    <PlanningClient
      budgets={budgetsWithSpent}
      goals={userGoals}
      categories={userCategories}
      user={user}
    />
  )
}
