'use server'

import { revalidatePath } from 'next/cache'
import { db } from '@/db'
import { savingsGoals } from '@/db/schema'
import { createClient } from '@/utils/supabase/server'
import { eq, and } from 'drizzle-orm'
import { toMinorUnits } from '@/lib/financial'

export async function saveGoal(formData: FormData) {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) throw new Error("Unauthorized")

  const id = formData.get('id') as string | null
  const name = formData.get('name') as string
  const targetAmountStr = formData.get('targetAmount') as string
  const deadlineStr = formData.get('deadline') as string | null
  const description = formData.get('description') as string | null
  const categoryId = formData.get('categoryId') as string | null
  const currentAmountStr = formData.get('currentAmount') as string | null

  if (!name || !targetAmountStr) throw new Error("Missing required fields")

  const targetAmountInCents = toMinorUnits(parseFloat(targetAmountStr))
  const currentAmountInCents = currentAmountStr ? toMinorUnits(parseFloat(currentAmountStr)) : 0
  const deadline = deadlineStr ? new Date(deadlineStr) : null;

  if (id) {
    await db.update(savingsGoals)
      .set({ 
        name, 
        targetAmount: targetAmountInCents, 
        deadline, 
        description, 
        categoryId: categoryId || null, 
        updatedAt: new Date() 
      })
      .where(and(eq(savingsGoals.id, id), eq(savingsGoals.userId, user.id)))
  } else {
    await db.insert(savingsGoals).values({
      userId: user.id,
      name,
      targetAmount: targetAmountInCents,
      deadline,
      description,
      categoryId: categoryId || null,
      currentAmount: currentAmountInCents,
      status: 'active'
    })
  }

  revalidatePath('/dashboard/goals')
  revalidatePath('/dashboard/budgets')
  revalidatePath('/dashboard')
}

export async function updateGoalProgress(formData: FormData) {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) throw new Error("Unauthorized")

  const id = formData.get('id') as string
  const addAmountStr = formData.get('addAmount') as string

  if (!id || !addAmountStr) throw new Error("Missing required fields")

  const existing = await db.query.savingsGoals.findFirst({
    where: and(eq(savingsGoals.id, id), eq(savingsGoals.userId, user.id))
  })

  if (!existing) throw new Error("Goal not found")

  const addAmountInCents = toMinorUnits(parseFloat(addAmountStr))
  
  await db.update(savingsGoals)
    .set({ currentAmount: existing.currentAmount + addAmountInCents, updatedAt: new Date() })
    .where(and(eq(savingsGoals.id, id), eq(savingsGoals.userId, user.id)))

  revalidatePath('/dashboard/goals')
  revalidatePath('/dashboard/budgets')
  revalidatePath('/dashboard')
}

export async function deleteGoal(id: string) {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) throw new Error("Unauthorized")

  await db.delete(savingsGoals).where(and(eq(savingsGoals.id, id), eq(savingsGoals.userId, user.id)))
  revalidatePath('/dashboard/goals')
  revalidatePath('/dashboard/budgets')
  revalidatePath('/dashboard')
}

export async function changeGoalStatus(id: string, status: string) {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) throw new Error("Unauthorized")

  await db.update(savingsGoals)
    .set({ status, updatedAt: new Date() })
    .where(and(eq(savingsGoals.id, id), eq(savingsGoals.userId, user.id)))
  
  revalidatePath('/dashboard/goals')
  revalidatePath('/dashboard/budgets')
  revalidatePath('/dashboard')
}
