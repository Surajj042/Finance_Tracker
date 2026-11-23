'use server'

/** Thin façade over FastAPI /categories (logic: backend category_service). */

import { revalidatePath } from 'next/cache'
import { apiDelete, apiPost, getApiToken } from '@/lib/api/server'

function revalidateCategories(withData = false) {
  revalidatePath('/settings/categories')
  revalidatePath('/profile/categories')
  revalidatePath('/dashboard')
  if (withData) {
    revalidatePath('/dashboard/transactions')
    revalidatePath('/dashboard/budgets')
  }
}

export async function saveCategory(formData: FormData) {
  const token = await getApiToken()
  if (!token) throw new Error('Unauthorized')

  const id = formData.get('id') as string | null
  const name = formData.get('name') as string
  const type = formData.get('type') as string
  const icon = formData.get('icon') as string | null
  const color = formData.get('color') as string | null

  if (!name || !type) throw new Error('Missing required fields')

  await apiPost('/categories', {
    id: id || undefined,
    name,
    type,
    icon: icon || undefined,
    color: color || undefined,
  })

  revalidateCategories()
}

export async function deleteCategory(id: string) {
  const token = await getApiToken()
  if (!token) throw new Error('Unauthorized')
  await apiDelete(`/categories/${id}`)
  revalidateCategories(true)
}
