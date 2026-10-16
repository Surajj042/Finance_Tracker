import { getCurrentUser } from '@/utils/supabase/server'
import { redirect } from 'next/navigation'
import DashboardClient from './dashboard-client'
import { db } from '@/db'
import { accounts, categories, transactions, savingsGoals, profiles } from '@/db/schema'
import { eq, desc } from 'drizzle-orm'
import { getDashboardLayout } from './layout-actions'
import { ensureDefaultCategories } from '@/lib/default-categories'

export default async function DashboardPage() {
  const user = await getCurrentUser()
  if (!user) {
    redirect('/login')
  }

  // Fetch all dashboard data concurrently in a single round-trip instead of 6 sequential round-trips
  const [
    userAccounts,
    initialCategories,
    userTransactions,
    userGoals,
    userProfile,
    savedLayout,
  ] = await Promise.all([
    db.select().from(accounts).where(eq(accounts.userId, user.id)),
    db.select().from(categories).where(eq(categories.userId, user.id)),
    db
      .select()
      .from(transactions)
      .where(eq(transactions.userId, user.id))
      .orderBy(desc(transactions.date)),
    db.select().from(savingsGoals).where(eq(savingsGoals.userId, user.id)),
    db.query.profiles.findFirst({
      where: eq(profiles.id, user.id),
    }),
    getDashboardLayout(),
  ])

  let userCategories = initialCategories
  if (userCategories.length === 0) {
    userCategories = await ensureDefaultCategories(user.id, user.email ?? '')
  }

  return (
    <DashboardClient
      accounts={userAccounts}
      categories={userCategories}
      transactions={userTransactions}
      goals={userGoals}
      user={user}
      profile={userProfile}
      initialLayout={savedLayout}
    />
  )
}
