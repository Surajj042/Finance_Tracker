import { getCurrentUser } from '@/utils/supabase/server'
import { redirect } from 'next/navigation'
import PlanningClient from './planning-client'
import { apiGet } from '@/lib/api/server'
import type { Budget, Category, Profile } from '@/types/finance'

export default async function PlanningPage() {
  const user = await getCurrentUser()
  if (!user) {
    redirect('/login')
  }

  // Budgets + cycle-aligned spending per category + categories + profile cycle prefs
  const loadErrors: string[] = []
  const [budgets, categories, profile] = await Promise.all([
    apiGet<Budget[]>('/budgets'),
    apiGet<Category[]>('/categories'),
    apiGet<Profile | null>('/profile').catch(() => {
      loadErrors.push('profile preferences')
      return null
    }),
  ])

  const prefs = (profile?.preferences as Record<string, any> | undefined) ?? undefined
  const budgetCycle = prefs?.budgetCycle ?? undefined

  return (
    <PlanningClient
      budgets={budgets}
      categories={categories}
      user={user}
      budgetCycle={budgetCycle}
      timezone={profile?.timezone ?? undefined}
      partialLoadErrors={loadErrors}
    />
  )
}
