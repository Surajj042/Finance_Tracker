'use server'

/** Thin façade over FastAPI /plaid (logic: backend plaid_service).
 * apiAction keeps real error messages reachable from client components
 * (raw thrown Errors are masked in production server actions). */

import { revalidatePath } from 'next/cache'
import { apiAction, apiPost } from '@/lib/api/server'

function revalidatePlaid() {
  revalidatePath('/settings/connected-accounts')
  revalidatePath('/profile/connected-accounts')
  revalidatePath('/dashboard')
  revalidatePath('/dashboard/accounts')
}

export async function createPlaidLinkToken() {
  return apiAction(async () => {
    const { linkToken } = await apiPost<{ linkToken: string }>('/plaid/link-token')
    return { linkToken }
  })
}

export async function exchangePlaidToken(
  publicToken: string,
  institutionName?: string,
  institutionId?: string,
) {
  return apiAction(async () => {
    const result = await apiPost<{ accountsCreated: number }>('/plaid/exchange-token', {
      publicToken,
      institutionName,
      institutionId,
    })
    revalidatePlaid()
    return result
  })
}

export async function syncPlaidTransactions() {
  return apiAction(async () => {
    const result = await apiPost<{
      imported: number
      updated: number
      removed: number
      errors: string[]
    }>('/plaid/sync')
    revalidatePlaid()
    return result
  })
}
