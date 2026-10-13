'use server'

import { revalidatePath } from 'next/cache'
import { db } from '@/db'
import { budgets } from '@/db/schema'
import { createClient } from '@/utils/supabase/server'
import { eq, and } from 'drizzle-orm'
import { toMinorUnits } from '@/lib/financial'

export async function saveBudget(formData: FormData) {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) throw new Error("Unauthorized")

  const id = formData.get('id') as string | null
  const categoryId = formData.get('categoryId') as string
  const amountStr = formData.get('amount') as string
  const period = formData.get('period') as string || 'monthly'

  if (!categoryId || !amountStr) throw new Error("Missing required fields")

  const amountInCents = toMinorUnits(parseFloat(amountStr))

  if (id) {
    await db.update(budgets)
      .set({ categoryId, amount: amountInCents, period, updatedAt: new Date() })
      .where(and(eq(budgets.id, id), eq(budgets.userId, user.id)))
  } else {
    await db.insert(budgets).values({
      userId: user.id,
      categoryId,
      amount: amountInCents,
      period
    })
  }

  revalidatePath('/dashboard/budgets')
}

export async function deleteBudget(id: string) {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) throw new Error("Unauthorized")

  await db.delete(budgets).where(and(eq(budgets.id, id), eq(budgets.userId, user.id)))
  revalidatePath('/dashboard/budgets')
}
