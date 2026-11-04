'use server'

import { revalidatePath } from 'next/cache'
import { db } from '@/db'
import { accounts } from '@/db/schema'
import { createClient } from '@/utils/supabase/server'
import { eq, and } from 'drizzle-orm'
import { AccountSchema } from '@/lib/schemas'
import { toMinorUnits, parseUserAmount } from '@/lib/financial'
import { invalidateAccountCache } from '@/lib/data/cached-queries'

export async function saveAccount(formData: FormData) {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) throw new Error("Unauthorized")

  const id = formData.get('id') as string | null
  const name = formData.get('name') as string
  const type = formData.get('type') as string
  const balanceStr = formData.get('balance') as string
  const institution = formData.get('institution') as string | null

  const validatedFields = AccountSchema.parse({
    id: id || undefined,
    name,
    type,
    balance: parseUserAmount(balanceStr),
    institution: institution || undefined
  })

  const balanceInCents = toMinorUnits(validatedFields.balance)

  if (validatedFields.id) {
    await db.update(accounts)
      .set({ 
        name: validatedFields.name, 
        type: validatedFields.type, 
        institution: validatedFields.institution,
        balance: balanceInCents,
        updatedAt: new Date() 
      })
      .where(and(eq(accounts.id, validatedFields.id), eq(accounts.userId, user.id)))
  } else {
    await db.insert(accounts).values({
      userId: user.id,
      name: validatedFields.name,
      type: validatedFields.type,
      balance: balanceInCents,
      institution: validatedFields.institution
    })
  }

  invalidateAccountCache(user.id)
  revalidatePath('/dashboard/accounts')
  revalidatePath('/dashboard')
  revalidatePath('/settings/connected-accounts')
  revalidatePath('/profile/connected-accounts')
}

export async function archiveAccount(id: string) {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) throw new Error("Unauthorized")

  await db.update(accounts).set({ isArchived: true, updatedAt: new Date() }).where(and(eq(accounts.id, id), eq(accounts.userId, user.id)))
  invalidateAccountCache(user.id)
  revalidatePath('/dashboard/accounts')
  revalidatePath('/dashboard')
  revalidatePath('/settings/connected-accounts')
  revalidatePath('/profile/connected-accounts')
}

export async function unarchiveAccount(id: string) {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) throw new Error("Unauthorized")

  await db.update(accounts).set({ isArchived: false, updatedAt: new Date() }).where(and(eq(accounts.id, id), eq(accounts.userId, user.id)))
  invalidateAccountCache(user.id)
  revalidatePath('/dashboard/accounts')
  revalidatePath('/dashboard')
  revalidatePath('/settings/connected-accounts')
  revalidatePath('/profile/connected-accounts')
}

export async function deleteAccount(id: string) {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) throw new Error("Unauthorized")

  const existing = await db.query.accounts.findFirst({
    where: and(eq(accounts.id, id), eq(accounts.userId, user.id))
  })
  if (!existing) {
    throw new Error("Account not found or access denied")
  }

  await db.delete(accounts).where(and(eq(accounts.id, id), eq(accounts.userId, user.id)))

  invalidateAccountCache(user.id)
  revalidatePath('/dashboard/accounts')
  revalidatePath('/dashboard/transactions')
  revalidatePath('/dashboard/reports')
  revalidatePath('/dashboard/budgets')
  revalidatePath('/dashboard')
  revalidatePath('/settings/connected-accounts')
  revalidatePath('/profile/connected-accounts')
}
