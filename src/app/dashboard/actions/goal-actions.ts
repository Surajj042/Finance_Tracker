'use server'

/** Thin façade over FastAPI /goals (logic: backend goal_service). */

import { revalidatePath } from 'next/cache'
import { apiDelete, apiPatch, apiPost, getApiToken } from '@/lib/api/server'
import { toMinorUnits, parseUserAmount } from '@/lib/financial'

function revalidateGoals() {
  revalidatePath('/dashboard/goals')
  revalidatePath('/dashboard/budgets')
  revalidatePath('/dashboard')
}

export async function saveGoal(formData: FormData) {
  const token = await getApiToken()
  if (!token) throw new Error('Unauthorized')

  const id = formData.get('id') as string | null
  const name = formData.get('name') as string
  const targetAmountStr = formData.get('targetAmount') as string
  const deadlineStr = formData.get('deadline') as string | null
  const description = formData.get('description') as string | null
  const categoryId = formData.get('categoryId') as string | null
  const currentAmountStr = formData.get('currentAmount') as string | null

  const targetAmount = parseUserAmount(targetAmountStr)
  if (!Number.isFinite(targetAmount) || targetAmount <= 0) {
    throw new Error('Target amount must be a positive number')
  }
  const currentAmount = currentAmountStr ? parseUserAmount(currentAmountStr) : 0
  if (!Number.isFinite(currentAmount) || currentAmount < 0) {
    throw new Error('Invalid current amount')
  }

  await apiPost('/goals', {
    id: id || undefined,
    name,
    targetAmount: toMinorUnits(targetAmount),
    currentAmount: toMinorUnits(currentAmount),
    deadline: deadlineStr || undefined,
    description: description || undefined,
    categoryId: categoryId || undefined,
  })

  revalidateGoals()
}

export async function updateGoalProgress(formData: FormData) {
  const token = await getApiToken()
  if (!token) throw new Error('Unauthorized')

  const id = formData.get('id') as string
  const addAmountStr = formData.get('addAmount') as string
  if (!id || !addAmountStr) throw new Error('Missing required fields')

  const addAmount = parseUserAmount(addAmountStr)
  if (!Number.isFinite(addAmount) || addAmount <= 0) {
    throw new Error('Contribution must be a positive number')
  }

  await apiPost(`/goals/${id}/contribute`, { addAmount: toMinorUnits(addAmount) })
  revalidateGoals()
}

export async function deleteGoal(id: string) {
  const token = await getApiToken()
  if (!token) throw new Error('Unauthorized')
  await apiDelete(`/goals/${id}`)
  revalidateGoals()
}

export async function changeGoalStatus(id: string, status: string) {
  const token = await getApiToken()
  if (!token) throw new Error('Unauthorized')
  await apiPatch(`/goals/${id}/status`, { status })
  revalidateGoals()
}
