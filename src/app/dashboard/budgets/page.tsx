import { getCurrentUser } from '@/utils/supabase/server'
import { redirect } from 'next/navigation'
import PlanningClient from './planning-client'
import { apiGet } from '@/lib/api/server'
import type { Budget, Category } from '@/types/finance'

export default async function PlanningPage() {
  const user = await getCurrentUser()
  if (!user) {
    redirect('/login')
  }

  // Budgets + UTC-month spending per category are computed by the backend in
  // one aggregate query (single round trip).
  const [budgets, categories] = await Promise.all([
    apiGet<Budget[]>('/budgets'),
    apiGet<Category[]>('/categories'),
  ])

  return (
    <PlanningClient
      budgets={budgets}
      categories={categories}
      user={user}
    />
  )
}
