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

export type SaveCategoryInput = FormData | {
  id?: string | null
  name: string
  type: string
  icon?: string | null
  color?: string | null
}

export async function saveCategory(input: SaveCategoryInput) {
  const token = await getApiToken()
  if (!token) throw new Error('Unauthorized')

  let id: string | null = null
  let name = ''
  let type = ''
  let icon: string | null = null
  let color: string | null = null

  if (input instanceof FormData) {
    id = input.get('id') as string | null
    name = (input.get('name') as string) || ''
    type = (input.get('type') as string) || ''
    icon = input.get('icon') as string | null
    color = input.get('color') as string | null
  } else {
    id = input.id || null
    name = input.name || ''
    type = input.type || ''
    icon = input.icon || null
    color = input.color || null
  }

  if (!name.trim() || !type.trim()) throw new Error('Missing required fields')

  const res = await apiPost('/categories', {
    id: id || undefined,
    name: name.trim(),
    type: type.trim(),
    icon: icon || undefined,
    color: color || undefined,
  })

  revalidateCategories(true)
  return res
}

export async function deleteCategory(id: string) {
  const token = await getApiToken()
  if (!token) throw new Error('Unauthorized')
  await apiDelete(`/categories/${id}`)
  revalidateCategories(true)
}
