import { getCurrentUser } from '@/utils/supabase/server'
import { redirect } from 'next/navigation'
import DashboardClient from './dashboard-client'
import { db } from '@/db'
import { transactions, portfolioHoldings } from '@/db/schema'
import { eq, desc } from 'drizzle-orm'
import { getDashboardLayout } from './layout-actions'
import { ensureDefaultCategories } from '@/lib/default-categories'
import { 
  getCachedAccounts, 
  getCachedCategories, 
  getCachedSavingsGoals, 
  getCachedProfile 
} from '@/lib/data/cached-queries'
import { getDashboardAggregates } from '@/lib/data/dashboard-aggregates'

export default async function DashboardPage() {
  const user = await getCurrentUser()
  if (!user) {
    redirect('/login')
  }

  // Fetch cached semi-static records and dynamic transactions concurrently
  const [
    userAccounts,
    initialCategories,
    userTransactions,
    userGoals,
    userProfile,
    savedLayout,
    userHoldings,
    aggregates,
  ] = await Promise.all([
    getCachedAccounts(user.id),
    getCachedCategories(user.id),
    db
      .select()
      .from(transactions)
      .where(eq(transactions.userId, user.id))
      .orderBy(desc(transactions.date))
      .limit(150),
    getCachedSavingsGoals(user.id),
    getCachedProfile(user.id),
    getDashboardLayout(),
    db.select().from(portfolioHoldings).where(eq(portfolioHoldings.userId, user.id)),
    getDashboardAggregates(user.id),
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
      holdings={userHoldings}
      aggregates={aggregates}
    />
  )
}
