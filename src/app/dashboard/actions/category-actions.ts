'use server'

import { revalidatePath } from 'next/cache'
import { db } from '@/db'
import { categories } from '@/db/schema'
import { createClient } from '@/utils/supabase/server'
import { eq, and } from 'drizzle-orm'
import { invalidateCategoryCache } from '@/lib/data/cached-queries'

export async function saveCategory(formData: FormData) {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) throw new Error("Unauthorized")

  const id = formData.get('id') as string | null
  const name = formData.get('name') as string
  const type = formData.get('type') as string
  const icon = formData.get('icon') as string | null
  const color = formData.get('color') as string | null

  if (!name || !type) throw new Error("Missing required fields")

  if (id) {
    await db.update(categories)
      .set({ name, type, icon, color })
      .where(and(eq(categories.id, id), eq(categories.userId, user.id)))
  } else {
    await db.insert(categories).values({
      userId: user.id,
      name,
      type,
      icon,
      color
    })
  }

  invalidateCategoryCache(user.id)
  revalidatePath('/settings/categories')
  revalidatePath('/profile/categories')
  revalidatePath('/dashboard')
}

export async function deleteCategory(id: string) {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) throw new Error("Unauthorized")

  await db.delete(categories)
    .where(and(eq(categories.id, id), eq(categories.userId, user.id)))

  invalidateCategoryCache(user.id)
  revalidatePath('/settings/categories')
  revalidatePath('/profile/categories')
  revalidatePath('/dashboard')
  revalidatePath('/dashboard/transactions')
  revalidatePath('/dashboard/budgets')
}
