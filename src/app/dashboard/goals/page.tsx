import { getCurrentUser } from '@/utils/supabase/server'
import { redirect } from 'next/navigation'
import GoalsClient from './goals-client'
import { getCachedSavingsGoals, getCachedCategories } from '@/lib/data/cached-queries'

export default async function GoalsPage() {
  const user = await getCurrentUser()
  if (!user) {
    redirect('/login')
  }

  // Fetch cached goals and categories concurrently
  const [userGoals, userCategories] = await Promise.all([
    getCachedSavingsGoals(user.id),
    getCachedCategories(user.id),
  ])

  return <GoalsClient goals={userGoals} categories={userCategories} user={user} />
}
