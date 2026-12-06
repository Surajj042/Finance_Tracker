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
  const name = (formData.get('name') as string)?.trim()
  const targetAmountStr = formData.get('targetAmount') as string
  const deadlineStr = (formData.get('deadline') as string | null)?.trim()
  const description = (formData.get('description') as string | null)?.trim()
  const categoryId = (formData.get('categoryId') as string | null)?.trim()
  const currentAmountStr = formData.get('currentAmount') as string | null

  if (!name) {
    throw new Error('Goal name is required')
  }
  if (name.length > 100) {
    throw new Error('Goal name must be at most 100 characters')
  }

  const targetAmount = parseUserAmount(targetAmountStr)
  if (!Number.isFinite(targetAmount) || targetAmount <= 0) {
    throw new Error('Target amount must be a positive number')
  }
  if (targetAmount > 20_000_000) {
    throw new Error('Target amount cannot exceed 20,000,000')
  }

  const currentAmount = currentAmountStr ? parseUserAmount(currentAmountStr) : 0
  if (!Number.isFinite(currentAmount) || currentAmount < 0) {
    throw new Error('Current amount cannot be negative')
  }
  if (currentAmount > 20_000_000) {
    throw new Error('Current amount cannot exceed 20,000,000')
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
  if (!id) throw new Error('Goal ID is required')
  if (!addAmountStr) throw new Error('Contribution amount is required')

  const addAmount = parseUserAmount(addAmountStr)
  if (!Number.isFinite(addAmount) || addAmount <= 0) {
    throw new Error('Contribution must be a positive number')
  }
  if (addAmount > 20_000_000) {
    throw new Error('Contribution cannot exceed 20,000,000')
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
