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
  const name = formData.get('name') as string
  const type = formData.get('type') as string
  const balanceStr = formData.get('balance') as string
  const institution = formData.get('institution') as string | null

  const parsedBalance = parseUserAmount(balanceStr)
  if (!Number.isFinite(parsedBalance)) {
    throw new Error('Invalid balance')
  }

  await apiPost('/accounts', {
    id: id || undefined,
    name,
    type,
    balance: toMinorUnits(parsedBalance),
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
