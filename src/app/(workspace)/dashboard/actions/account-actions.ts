'use server'

/** Thin façade over FastAPI /accounts (logic: backend account_service). */

import { revalidatePath } from 'next/cache'
import { apiDelete, apiPatch, apiPost, getApiToken } from '@/lib/api/server'
import { toMinorUnits, parseUserAmount } from '@/lib/financial'

function revalidateAccounts() {
  revalidatePath('/dashboard/accounts')
  revalidatePath('/dashboard')
  revalidatePath('/settings/connected-accounts')
  revalidatePath('/profile/connected-accounts')
}

export async function saveAccount(formData: FormData) {
  const token = await getApiToken()
  if (!token) throw new Error('Unauthorized')

  const id = formData.get('id') as string | null
  const name = (formData.get('name') as string)?.trim()
  const type = formData.get('type') as string
  const currency = (formData.get('currency') as string | null)?.trim().toUpperCase() || undefined
  const balanceStr = formData.get('balance') as string
  const institution = (formData.get('institution') as string | null)?.trim()

  if (!name) {
    throw new Error('Account name is required')
  }
  if (name.length > 100) {
    throw new Error('Account name must be at most 100 characters')
  }

  const parsedBalance = parseUserAmount(balanceStr)
  if (!Number.isFinite(parsedBalance)) {
    throw new Error('Invalid balance')
  }

  if (Math.abs(parsedBalance) > 20_000_000) {
    throw new Error('Balance cannot exceed 20,000,000')
  }

  await apiPost('/accounts', {
    id: id || undefined,
    name,
    type,
    currency,
    balance: toMinorUnits(parsedBalance, currency),
    institution: institution || undefined,
  })

  revalidateAccounts()
}

export async function archiveAccount(id: string) {
  const token = await getApiToken()
  if (!token) throw new Error('Unauthorized')
  await apiPatch(`/accounts/${id}/archive`)
  revalidateAccounts()
}

export async function unarchiveAccount(id: string) {
  const token = await getApiToken()
  if (!token) throw new Error('Unauthorized')
  await apiPatch(`/accounts/${id}/unarchive`)
  revalidateAccounts()
}

export async function deleteAccount(id: string) {
  const token = await getApiToken()
  if (!token) throw new Error('Unauthorized')
  await apiDelete(`/accounts/${id}`)
  revalidatePath('/dashboard/transactions')
  revalidatePath('/dashboard/reports')
  revalidatePath('/dashboard/budgets')
  revalidateAccounts()
}
