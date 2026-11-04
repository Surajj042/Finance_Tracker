'use server'

import { revalidatePath } from 'next/cache'
import { db } from '@/db'
import { savingsGoals, categories } from '@/db/schema'
import { createClient } from '@/utils/supabase/server'
import { eq, and } from 'drizzle-orm'
import { GoalSchema } from '@/lib/schemas'
import { toMinorUnits, parseUserAmount } from '@/lib/financial'
import { invalidateGoalCache } from '@/lib/data/cached-queries'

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

  const validatedFields = GoalSchema.parse({
    id: id || undefined,
    name,
    targetAmount: parseUserAmount(targetAmountStr),
    currentAmount: currentAmountStr ? parseUserAmount(currentAmountStr) : 0,
    deadline: deadlineStr || undefined,
    description: description || undefined,
    categoryId: categoryId || undefined,
    status: 'active'
  })

  // Verify category belongs to user if provided
  if (validatedFields.categoryId) {
    const category = await db.query.categories.findFirst({
      where: and(eq(categories.id, validatedFields.categoryId), eq(categories.userId, user.id))
    })
    if (!category) throw new Error("Category not found or access denied")
  }

  const targetAmountInCents = toMinorUnits(validatedFields.targetAmount)
  const currentAmountInCents = toMinorUnits(validatedFields.currentAmount)
  const deadline = validatedFields.deadline ? new Date(validatedFields.deadline) : null

  if (validatedFields.id) {
    await db.update(savingsGoals)
      .set({ 
        name: validatedFields.name, 
        targetAmount: targetAmountInCents, 
        deadline, 
        description: validatedFields.description || null, 
        categoryId: validatedFields.categoryId || null, 
        updatedAt: new Date() 
      })
      .where(and(eq(savingsGoals.id, validatedFields.id), eq(savingsGoals.userId, user.id)))
  } else {
    await db.insert(savingsGoals).values({
      userId: user.id,
      name: validatedFields.name,
      targetAmount: targetAmountInCents,
      deadline,
      description: validatedFields.description || null,
      categoryId: validatedFields.categoryId || null,
      currentAmount: currentAmountInCents,
      status: 'active'
    })
  }

  invalidateGoalCache(user.id)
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

  const addAmount = parseUserAmount(addAmountStr)
  if (!Number.isFinite(addAmount) || addAmount <= 0) {
    throw new Error("Contribution must be a positive number")
  }

  const addAmountInCents = toMinorUnits(addAmount)
  const newAmount = Math.max(0, existing.currentAmount + addAmountInCents)
  const newStatus = newAmount >= existing.targetAmount ? 'completed' : existing.status
  
  await db.update(savingsGoals)
    .set({ 
      currentAmount: newAmount, 
      status: newStatus,
      updatedAt: new Date() 
    })
    .where(and(eq(savingsGoals.id, id), eq(savingsGoals.userId, user.id)))

  invalidateGoalCache(user.id)
  revalidatePath('/dashboard/goals')
  revalidatePath('/dashboard/budgets')
  revalidatePath('/dashboard')
}

export async function deleteGoal(id: string) {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) throw new Error("Unauthorized")

  await db.delete(savingsGoals).where(and(eq(savingsGoals.id, id), eq(savingsGoals.userId, user.id)))
  invalidateGoalCache(user.id)
  revalidatePath('/dashboard/goals')
  revalidatePath('/dashboard/budgets')
  revalidatePath('/dashboard')
}

export async function changeGoalStatus(id: string, status: string) {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) throw new Error("Unauthorized")

  const allowedStatuses = ['active', 'paused', 'archived', 'completed']
  if (!allowedStatuses.includes(status)) {
    throw new Error("Invalid goal status")
  }

  await db.update(savingsGoals)
    .set({ status, updatedAt: new Date() })
    .where(and(eq(savingsGoals.id, id), eq(savingsGoals.userId, user.id)))
  
  invalidateGoalCache(user.id)
  revalidatePath('/dashboard/goals')
  revalidatePath('/dashboard/budgets')
  revalidatePath('/dashboard')
}
