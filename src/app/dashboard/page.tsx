import { createClient } from '@/utils/supabase/server'
import DashboardClient from './dashboard-client'
import { db } from '@/db'
import { accounts, categories, transactions } from '@/db/schema'
import { eq, desc } from 'drizzle-orm'
import { connection } from 'next/server'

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

  return <DashboardClient 
    accounts={userAccounts} 
    categories={userCategories} 
    transactions={userTransactions} 
  />
}
