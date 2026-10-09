import { createClient } from '@/utils/supabase/server'
import DashboardClient from './dashboard-client'
import { db } from '@/db'
import { accounts, categories, transactions, savingsGoals } from '@/db/schema'
import { eq, desc } from 'drizzle-orm'
import { connection } from 'next/server'
import { getDashboardLayout } from './layout-actions'

export const instant = false;

export default async function DashboardPage() {
  await connection()
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return null;

  const userAccounts = await db.select().from(accounts).where(eq(accounts.userId, user.id));
  const userCategories = await db.select().from(categories).where(eq(categories.userId, user.id));
  const userTransactions = await db.select().from(transactions)
    .where(eq(transactions.userId, user.id))
    .orderBy(desc(transactions.date));
  const userGoals = await db.select().from(savingsGoals).where(eq(savingsGoals.userId, user.id));
  const savedLayout = await getDashboardLayout();

  return <DashboardClient 
    accounts={userAccounts} 
    categories={userCategories} 
    transactions={userTransactions} 
    goals={userGoals}
    user={user}
    initialLayout={savedLayout}
  />
}
