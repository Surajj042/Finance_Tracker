'use server'

import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'
import { createClient } from '@/utils/supabase/server'

export async function login(prevState: any, formData: FormData) {
  try {
    const supabase = await createClient()

    const email = (formData.get('email') as string)?.trim()
    const password = formData.get('password') as string

    if (!email || !password) {
      return { error: 'Please enter both your email address and password.' }
    }

    const { data: authData, error } = await supabase.auth.signInWithPassword({
      email,
      password,
    })

    if (error) {
      return { error: error.message }
    }

    let targetPath = '/dashboard'
    if (authData?.user) {
      try {
        const { ensureDefaultCategories } = await import('@/lib/default-categories')
        await ensureDefaultCategories(authData.user.id, authData.user.email ?? email)
      } catch (err) {
        console.error('Error ensuring default categories on login:', err)
      }

      try {
        const { db } = await import('@/db')
        const { profiles } = await import('@/db/schema')
        const { eq } = await import('drizzle-orm')
        const profile = await db.query.profiles.findFirst({
          where: eq(profiles.id, authData.user.id),
        })
        const prefs = profile?.preferences as any
        const landing = prefs?.defaultLandingPage
        if (landing === 'transactions') {
          targetPath = '/dashboard/transactions'
        } else if (landing === 'budgets') {
          targetPath = '/dashboard/budgets'
        }
      } catch (err) {
        console.error('Error fetching landing page preference on login:', err)
      }
    }

    revalidatePath(targetPath)
    redirect(targetPath)
  } catch (error: any) {
    if (error?.message === 'NEXT_REDIRECT' || error?.digest?.startsWith?.('NEXT_REDIRECT')) {
      throw error
    }
    console.error('Unexpected login action error:', error)
    return { error: error?.message || 'An unexpected error occurred during sign in. Please try again.' }
  }
}

