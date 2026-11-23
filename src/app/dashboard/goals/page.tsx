import { getCurrentUser } from '@/utils/supabase/server'
import { redirect } from 'next/navigation'
import GoalsClient from './goals-client'
import { apiGet } from '@/lib/api/server'
import type { Category, SavingsGoal } from '@/types/finance'

export default async function GoalsPage() {
  const user = await getCurrentUser()
  if (!user) {
    redirect('/login')
  }

  // Fetch goals and categories concurrently from the FastAPI backend
  const [userGoals, userCategories] = await Promise.all([
    apiGet<SavingsGoal[]>('/goals'),
    apiGet<Category[]>('/categories'),
  ])

  return <GoalsClient goals={userGoals} categories={userCategories} user={user} />
}
