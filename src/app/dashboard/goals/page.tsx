import { getCurrentUser } from '@/utils/supabase/server'
import { redirect } from 'next/navigation'
import GoalsClient from './goals-client'
import { db } from '@/db'
import { savingsGoals, categories } from '@/db/schema'
import { eq } from 'drizzle-orm'

export default async function GoalsPage() {
  const user = await getCurrentUser()
  if (!user) {
    redirect('/login')
  }

  // Fetch goals and categories concurrently in a single round-trip
  const [userGoals, userCategories] = await Promise.all([
    db.select().from(savingsGoals).where(eq(savingsGoals.userId, user.id)),
    db.select().from(categories).where(eq(categories.userId, user.id)),
  ])

  return <GoalsClient goals={userGoals} categories={userCategories} user={user} />
}
