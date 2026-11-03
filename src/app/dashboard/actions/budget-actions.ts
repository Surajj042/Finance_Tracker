'use server'

import { revalidatePath } from 'next/cache'
import { db } from '@/db'
import { budgets, categories } from '@/db/schema'
import { createClient } from '@/utils/supabase/server'
import { eq, and } from 'drizzle-orm'
import { BudgetSchema } from '@/lib/schemas'
import { toMinorUnits, parseUserAmount } from '@/lib/financial'

export async function saveBudget(formData: FormData) {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) throw new Error("Unauthorized")

  const id = formData.get('id') as string | null
  const categoryId = formData.get('categoryId') as string
  const amountStr = formData.get('amount') as string
  const period = (formData.get('period') as 'monthly' | 'weekly') || 'monthly'

  const validatedFields = BudgetSchema.parse({
    id: id || undefined,
    categoryId,
    amount: parseUserAmount(amountStr),
    period
  })

  // Verify category belongs to user (prevents IDOR)
  const category = await db.query.categories.findFirst({
    where: and(eq(categories.id, validatedFields.categoryId), eq(categories.userId, user.id))
  })
  if (!category) {
    throw new Error("Category not found or access denied")
  }

  const amountInCents = toMinorUnits(validatedFields.amount)

  if (validatedFields.id) {
    await db.update(budgets)
      .set({ 
        categoryId: validatedFields.categoryId, 
        amount: amountInCents, 
        period: validatedFields.period, 
        updatedAt: new Date() 
      })
      .where(and(eq(budgets.id, validatedFields.id), eq(budgets.userId, user.id)))
  } else {
    await db.insert(budgets).values({
      userId: user.id,
      categoryId: validatedFields.categoryId,
      amount: amountInCents,
      period: validatedFields.period
    })
  }

  revalidatePath('/dashboard/budgets')
  revalidatePath('/dashboard')
}

export async function deleteBudget(id: string) {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) throw new Error("Unauthorized")

  await db.delete(budgets).where(and(eq(budgets.id, id), eq(budgets.userId, user.id)))
  revalidatePath('/dashboard/budgets')
  revalidatePath('/dashboard')
}
