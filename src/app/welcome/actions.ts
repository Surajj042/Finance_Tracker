'use server'

/** Onboarding actions. Supabase Auth flows (signUp/signIn) are unchanged;
 * profile + category seeding go through FastAPI. */

import { createClient } from '@/utils/supabase/server'
import { apiGet, apiPatch, apiPost, getApiToken } from '@/lib/api/server'
import { DEFAULT_CATEGORIES } from '@/lib/default-categories'
import { revalidatePath } from 'next/cache'
import type { Category, Profile } from '@/types/finance'

export async function getTutorialInitialState() {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()

  if (!user) {
    return {
      isAuthenticated: false,
      user: null,
      categories: DEFAULT_CATEGORIES.map(c => ({
        id: c.name,
        name: c.name,
        type: c.type,
        icon: c.icon,
        color: c.color,
        description: c.description
      })),
      currency: 'USD'
    }
  }

  // Backend seeds defaults if the user has none, and returns the profile.
  const [userCats, profile] = await Promise.all([
    apiPost<Category[]>('/categories/ensure-defaults'),
    apiGet<Profile | null>('/profile'),
  ])

  return {
    isAuthenticated: true,
    user: {
      id: user.id,
      email: user.email || '',
      name: profile?.fullName || user.user_metadata?.full_name || user.email?.split('@')[0] || 'User'
    },
    categories: userCats.length > 0 ? userCats : DEFAULT_CATEGORIES,
    currency: profile?.currency || 'USD'
  }
}

export async function tutorialSignUp(formData: FormData) {
  const supabase = await createClient()

  const email = (formData.get('email') as string)?.trim().toLowerCase()
  const password = formData.get('password') as string
  const name = (formData.get('name') as string)?.trim()

  if (!email || !password) {
    return { error: 'Please enter both email and password.' }
  }

  if (password.length < 6) {
    return { error: 'Password must be at least 6 characters long.' }
  }

  const { data, error } = await supabase.auth.signUp({
    email,
    password,
    options: {
      data: {
        full_name: name || email.split('@')[0],
      },
      emailRedirectTo: `${process.env.NEXT_PUBLIC_SITE_URL ?? 'http://localhost:3000'}/auth/callback`,
    }
  })

  if (error) {
    return { error: error.message }
  }

  if (data?.user && data?.user?.identities?.length === 0) {
    return { error: 'This email is already registered. Please sign in.' }
  }

  const userId = data?.user?.id
  if (userId) {
    // Ensure profile row exists + seed default categories via the backend.
    // Falls back gracefully when email confirmation is pending (no session yet);
    // categories seed automatically on the first authenticated dashboard visit.
    let categories: Category[] = DEFAULT_CATEGORIES.map(c => ({
      id: c.name, name: c.name, type: c.type, icon: c.icon, color: c.color,
      userId, createdAt: new Date().toISOString(),
    }))
    try {
      await apiPatch('/profile', { email, fullName: name || undefined })
      categories = await apiPost<Category[]>('/categories/ensure-defaults')
    } catch (e) {
      console.error('Error creating profile in tutorialSignUp:', e)
    }

    revalidatePath('/dashboard')

    return {
      success: true,
      requiresEmailConfirmation: data?.session === null,
      user: {
        id: userId,
        email,
        name: name || email.split('@')[0],
      },
      categories
    }
  }

  return { error: 'Unable to initialize account. Please try again.' }
}

export async function tutorialSignIn(formData: FormData) {
  const supabase = await createClient()

  const email = (formData.get('email') as string)?.trim().toLowerCase()
  const password = formData.get('password') as string

  if (!email || !password) {
    return { error: 'Please enter both email and password.' }
  }

  const { data, error } = await supabase.auth.signInWithPassword({
    email,
    password
  })

  if (error) {
    return { error: error.message }
  }

  const user = data.user
  if (user) {
    const [seededCategories, profile] = await Promise.all([
      apiPost<Category[]>('/categories/ensure-defaults'),
      apiGet<Profile | null>('/profile'),
    ])

    revalidatePath('/', 'layout')

    return {
      success: true,
      user: {
        id: user.id,
        email: user.email || email,
        name: profile?.fullName || user.user_metadata?.full_name || user.email?.split('@')[0] || 'User'
      },
      categories: seededCategories,
      currency: profile?.currency || 'USD'
    }
  }

  return { error: 'Failed to sign in.' }
}

export async function tutorialUpdatePreferences(data: { currency: string }) {
  const token = await getApiToken()
  if (!token) return { error: 'Unauthorized' }

  try {
    await apiPatch('/profile', { currency: data.currency || 'USD' })
    revalidatePath('/', 'layout')
    return { success: true }
  } catch (error: any) {
    return { error: error.message || 'Failed to update preferences' }
  }
}

export async function tutorialAddCategory(formData: FormData) {
  const token = await getApiToken()
  if (!token) return { error: 'Unauthorized' }

  const name = (formData.get('name') as string)?.trim()
  const type = (formData.get('type') as 'income' | 'expense') || 'expense'
  const icon = (formData.get('icon') as string) || 'Tag'
  const color = (formData.get('color') as string) || '#2563FF'

  if (!name) {
    return { error: 'Category name is required' }
  }

  try {
    await apiPost('/categories', { name, type, icon, color })
    const updated = await apiGet<Category[]>('/categories')
    revalidatePath('/', 'layout')
    return { success: true, categories: updated }
  } catch (error: any) {
    return { error: error.message || 'Failed to add category' }
  }
}

export async function markWelcomeTourCompleted() {
  const token = await getApiToken()
  if (!token) return { error: 'Unauthorized' }

  try {
    await apiPatch('/profile/preferences', {
      preferences: { hasSeenWelcomeTour: true },
    })
    revalidatePath('/dashboard')
    return { success: true }
  } catch (error: any) {
    return { error: error.message || 'Failed to update preferences' }
  }
}

export async function resetWelcomeTour() {
  const token = await getApiToken()
  if (!token) return { error: 'Unauthorized' }

  try {
    await apiPatch('/profile/preferences', {
      preferences: { hasSeenWelcomeTour: false },
    })
    revalidatePath('/dashboard')
    return { success: true }
  } catch (error: any) {
    return { error: error.message || 'Failed to reset tour' }
  }
}
