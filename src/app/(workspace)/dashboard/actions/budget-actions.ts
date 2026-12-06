'use server'

/** Thin façade over FastAPI /budgets (logic: backend budget_service). */

import { revalidatePath } from 'next/cache'
import { apiDelete, apiGet, apiPost, getApiToken } from '@/lib/api/server'
import { toMinorUnits, parseUserAmount } from '@/lib/financial'
import type { Budget } from '@/types/finance'

export async function getBudgetsForCycle(params?: {
  startDate?: string
  endDate?: string
  cycleOffset?: number
}): Promise<Budget[]> {
  const token = await getApiToken()
  if (!token) throw new Error('Unauthorized')
  const qs = new URLSearchParams()
  if (params?.startDate && params?.endDate) {
    qs.set('start_date', params.startDate)
    qs.set('end_date', params.endDate)
  } else if (typeof params?.cycleOffset === 'number' && params.cycleOffset !== 0) {
    qs.set('cycle_offset', String(params.cycleOffset))
  }
  const suffix = qs.toString() ? `?${qs.toString()}` : ''
  return apiGet<Budget[]>(`/budgets${suffix}`)
}

export async function saveBudget(formData: FormData) {
  const token = await getApiToken()
  if (!token) throw new Error('Unauthorized')

  const id = formData.get('id') as string | null
  const categoryId = (formData.get('categoryId') as string)?.trim()
  const amountStr = formData.get('amount') as string
  const period = (formData.get('period') as 'monthly' | 'weekly') || 'monthly'

  if (!categoryId) {
    throw new Error('Please select a category')
  }

  const parsedAmount = parseUserAmount(amountStr)
  if (!Number.isFinite(parsedAmount) || parsedAmount <= 0) {
    throw new Error('Amount must be a positive number')
  }

  if (parsedAmount > 20_000_000) {
    throw new Error('Budget amount cannot exceed 20,000,000')
  }

  await apiPost('/budgets', {
    id: id || undefined,
    categoryId,
    amount: toMinorUnits(parsedAmount),
    period,
  })

  revalidatePath('/dashboard/budgets')
  revalidatePath('/dashboard')
}

export async function deleteBudget(id: string) {
  const token = await getApiToken()
  if (!token) throw new Error('Unauthorized')
  await apiDelete(`/budgets/${id}`)
  revalidatePath('/dashboard/budgets')
  revalidatePath('/dashboard')
}
