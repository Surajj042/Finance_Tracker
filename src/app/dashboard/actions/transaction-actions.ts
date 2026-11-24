'use server'

/**
 * Thin Server Action façades — business logic lives in FastAPI
 * (backend/app/services/ledger_service.py). These actions parse the FormData,
 * forward to the API with the user's session token, then revalidate paths.
 */

import { revalidatePath } from 'next/cache'
import { apiDelete, apiPost, getApiToken } from '@/lib/api/server'
import { toMinorUnits, parseUserAmount } from '@/lib/financial'

const REVALIDATE_PATHS = ['/dashboard', '/dashboard/transactions', '/dashboard/accounts', '/dashboard/reports', '/dashboard/budgets']

function revalidateAll() {
  for (const path of REVALIDATE_PATHS) revalidatePath(path)
}

export async function saveTransaction(formData: FormData) {
  const token = await getApiToken()
  if (!token) throw new Error('Unauthorized')

  const id = formData.get('id') as string | null
  const amountStr = formData.get('amount') as string
  const type = formData.get('type') as string
  const accountId = formData.get('accountId') as string
  const categoryId = formData.get('categoryId') as string | null
  const rawMerchant = (formData.get('merchant') as string | null)?.trim()
  const merchant = rawMerchant || undefined
  const dateStr = formData.get('date') as string
  const notes = formData.get('notes') as string | null

  const parsedAmount = parseUserAmount(amountStr)
  if (!Number.isFinite(parsedAmount) || parsedAmount <= 0) {
    throw new Error('Amount must be a positive number')
  }

  await apiPost('/transactions', {
    id: id || undefined,
    amount: toMinorUnits(parsedAmount),
    type,
    accountId,
    categoryId: categoryId || undefined,
    merchant,
    date: dateStr,
    notes: notes || undefined,
  })

  revalidateAll()
}

export async function deleteTransaction(id: string) {
  const token = await getApiToken()
  if (!token) throw new Error('Unauthorized')
  await apiDelete(`/transactions/${id}`)
  revalidateAll()
}

export async function createTransfer(formData: FormData) {
  const token = await getApiToken()
  if (!token) throw new Error('Unauthorized')

  const id = formData.get('id') as string | null
  const transferGroupIdParam = formData.get('transferGroupId') as string | null
  const amountStr = formData.get('amount') as string
  const sourceAccountId = formData.get('sourceAccountId') as string
  const destinationAccountId = formData.get('destinationAccountId') as string
  const dateStr = formData.get('date') as string
  const notes = formData.get('notes') as string | null

  if (sourceAccountId === destinationAccountId) {
    throw new Error('Source and destination accounts must be different')
  }

  const parsedAmount = parseUserAmount(amountStr)
  if (!Number.isFinite(parsedAmount) || parsedAmount <= 0) {
    throw new Error('Amount must be a positive number')
  }

  await apiPost('/transactions/transfer', {
    id: id || undefined,
    transferGroupId: transferGroupIdParam || undefined,
    amount: toMinorUnits(parsedAmount),
    sourceAccountId,
    destinationAccountId,
    date: dateStr,
    notes: notes || undefined,
  })

  revalidateAll()
}
