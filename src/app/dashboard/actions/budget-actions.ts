'use server'

/** Thin façade over FastAPI /budgets (logic: backend budget_service). */

import { revalidatePath } from 'next/cache'
import { apiDelete, apiPost, getApiToken } from '@/lib/api/server'
import { toMinorUnits, parseUserAmount } from '@/lib/financial'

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
