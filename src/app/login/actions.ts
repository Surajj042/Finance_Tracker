'use server'

import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'
import { createClient } from '@/utils/supabase/server'
import { resolveLandingPath } from '@/lib/landing'
import { setUiPreferencesCookie } from '@/lib/ui-preferences'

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
        // Backend seeds the 12 defaults when the account has none.
        const { apiPost } = await import('@/lib/api/server')
        await apiPost('/categories/ensure-defaults')
      } catch (err) {
        console.error('Error ensuring default categories on login:', err)
      }

      try {
        const { apiGet } = await import('@/lib/api/server')
        const profile = await apiGet<import('@/types/finance').Profile | null>('/profile')
        const prefs = profile?.preferences as Record<string, any> | undefined
        const landing = prefs?.defaultLandingPage
        targetPath = resolveLandingPath(landing)
        if (typeof landing === 'string') {
          await setUiPreferencesCookie({ defaultLandingPage: landing })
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

