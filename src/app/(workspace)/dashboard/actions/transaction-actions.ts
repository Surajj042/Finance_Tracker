'use server'

/**
 * Thin Server Action façades — business logic lives in FastAPI
 * (backend/app/services/ledger_service.py). These actions parse the FormData,
 * forward to the API with the user's session token, then revalidate paths.
 */

import { revalidatePath } from 'next/cache'
import { ApiError } from '@/lib/api/client'
import { apiDelete, apiPost, getApiToken } from '@/lib/api/server'
import { toMinorUnits, parseUserAmount } from '@/lib/financial'
import { QuickAddBatchSchema, type QuickAddTransactionInput } from '@/lib/schemas'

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
  const recurringId = formData.get('recurringId') as string | null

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
    recurringId: recurringId || undefined,
  })

  revalidateAll()
}

export async function deleteTransaction(id: string) {
  const token = await getApiToken()
  if (!token) throw new Error('Unauthorized')
  await apiDelete(`/transactions/${id}`)
  revalidateAll()
}

export async function deleteTransactions(ids: string[]) {
  const token = await getApiToken()
  if (!token) throw new Error('Unauthorized')

  const uniqueIds = Array.from(new Set(ids.filter(Boolean)))
  if (uniqueIds.length === 0) return { deleted: 0 }

  let deleted = 0
  for (const id of uniqueIds) {
    try {
      await apiDelete(`/transactions/${id}`)
      deleted += 1
    } catch (err) {
      // Paired transfer legs are deleted atomically with their partner leg, so a
      // subsequent leg in the same selection can legitimately return 404.
      if (err instanceof ApiError && err.status === 404 && deleted > 0) {
        continue
      }
      throw err
    }
  }

  revalidateAll()
  return { deleted }
}

export interface BulkCategoryItem {
  id: string
  amount: number
  type: 'income' | 'expense'
  accountId: string
  merchant?: string
  date: string
  notes?: string
}

export async function updateTransactionsCategory(
  items: BulkCategoryItem[],
  categoryId: string | null
) {
  const token = await getApiToken()
  if (!token) throw new Error('Unauthorized')

  const valid = items.filter(
    (item) =>
      item.id &&
      item.accountId &&
      item.date &&
      (item.type === 'income' || item.type === 'expense') &&
      Number.isFinite(item.amount) &&
      Math.abs(item.amount) > 0
  )
  if (valid.length === 0) return { updated: 0 }

  const chunkSize = 5
  for (let i = 0; i < valid.length; i += chunkSize) {
    const chunk = valid.slice(i, i + chunkSize)
    await Promise.all(
      chunk.map((item) =>
        apiPost('/transactions', {
          id: item.id,
          amount: toMinorUnits(Math.abs(item.amount)),
          type: item.type,
          accountId: item.accountId,
          categoryId: categoryId || undefined,
          merchant: item.merchant?.trim() || undefined,
          date: item.date,
          notes: item.notes || undefined,
        })
      )
    )
  }

  revalidateAll()
  return { updated: valid.length }
}

export async function createTransfer(formData: FormData) {
  const token = await getApiToken()
  if (!token) throw new Error('Unauthorized')

  const id = formData.get('id') as string | null
  const transferGroupIdParam = formData.get('transferGroupId') as string | null
  const amountStr = formData.get('amount') as string
  const sourceAccountId = formData.get('sourceAccountId') as string
  const destinationAccountId = formData.get('destinationAccountId') as string
  const categoryId = formData.get('categoryId') as string | null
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
    categoryId: categoryId || undefined,
    date: dateStr,
    notes: notes || undefined,
  })

  revalidateAll()
}

export async function quickSaveTransactions(
  items: QuickAddTransactionInput[]
): Promise<{ ids: string[]; count: number }> {
  const token = await getApiToken()
  if (!token) throw new Error('Unauthorized')

  const parsed = QuickAddBatchSchema.safeParse({ items })
  if (!parsed.success) {
    const first = parsed.error.issues[0]
    throw new Error(first?.message || 'Invalid quick-add transaction data')
  }

  const ids: string[] = []
  const chunkSize = 5
  for (let i = 0; i < parsed.data.items.length; i += chunkSize) {
    const chunk = parsed.data.items.slice(i, i + chunkSize)
    const created = await Promise.all(
      chunk.map((item) =>
        apiPost<{ id: string }>('/transactions', {
          amount: item.amountCents,
          type: item.type,
          accountId: item.accountId,
          categoryId: item.categoryId || undefined,
          merchant: item.merchant.trim(),
          date: item.date,
          notes: item.notes?.trim() || undefined,
        })
      )
    )
    for (const row of created) {
      if (row?.id) ids.push(row.id)
    }
  }

  revalidateAll()
  return { ids, count: ids.length }
}
