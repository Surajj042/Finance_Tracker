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

    if (authData?.user) {
      try {
        const { ensureDefaultCategories } = await import('@/lib/default-categories')
        await ensureDefaultCategories(authData.user.id, authData.user.email ?? email)
      } catch (err) {
        console.error('Error ensuring default categories on login:', err)
      }
    }
  } catch (error: any) {
    if (error?.message === 'NEXT_REDIRECT' || error?.digest?.startsWith?.('NEXT_REDIRECT')) {
      throw error
    }
    console.error('Unexpected login action error:', error)
    return { error: error?.message || 'An unexpected error occurred during sign in. Please try again.' }
  }

  revalidatePath('/dashboard')
  redirect('/dashboard')
}

