import { createClient } from '@/utils/supabase/server'
import PlanningClient from './planning-client'
import { db } from '@/db'
import { budgets, savingsGoals, categories, transactions } from '@/db/schema'
import { eq, and, gte, lte } from 'drizzle-orm'

import { connection } from 'next/server'

export const instant = false;

export default async function PlanningPage() {
  await connection()
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return null;

  const userBudgets = await db.select().from(budgets).where(eq(budgets.userId, user.id));
  const userGoals = await db.select().from(savingsGoals).where(eq(savingsGoals.userId, user.id));
  const userCategories = await db.select().from(categories).where(eq(categories.userId, user.id));
  
  // Calculate spent amounts for the current month for budgets
  const now = new Date();
  const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1);
  const endOfMonth = new Date(now.getFullYear(), now.getMonth() + 1, 0, 23, 59, 59, 999);
  
  const currentMonthTransactions = await db.select().from(transactions).where(
    and(
      eq(transactions.userId, user.id),
      eq(transactions.type, 'expense'),
      gte(transactions.date, startOfMonth),
      lte(transactions.date, endOfMonth)
    )
  );

  const spentByCategory = currentMonthTransactions.reduce((acc, tx) => {
    if (tx.categoryId) {
      acc[tx.categoryId] = (acc[tx.categoryId] || 0) + Math.abs(tx.amount);
    }
    return acc;
  }, {} as Record<string, number>);

  const budgetsWithSpent = userBudgets.map(b => ({
    ...b,
    spent: spentByCategory[b.categoryId] || 0
  }));

  return <PlanningClient budgets={budgetsWithSpent} goals={userGoals} categories={userCategories} user={user} />
}
