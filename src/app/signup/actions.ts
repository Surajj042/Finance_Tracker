'use server'

import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'
import { createClient } from '@/utils/supabase/server'
import { ensureDefaultCategories } from '@/lib/default-categories'

export async function signup(prevState: any, formData: FormData) {
  let needsRedirect = false

  try {
    const supabase = await createClient()

    const email = (formData.get('email') as string)?.trim()
    const password = formData.get('password') as string
    const name = (formData.get('name') as string)?.trim()

    if (!email || !password) {
      return { error: 'Please enter both your email address and password.' }
    }

    const { data, error } = await supabase.auth.signUp({
      email,
      password,
      options: {
        data: {
          full_name: name,
        },
        emailRedirectTo: `${process.env.NEXT_PUBLIC_SITE_URL ?? 'http://localhost:3000'}/auth/callback`,
      }
    })

    if (error) {
      return { error: error.message }
    }

    // If email confirmation is required, Supabase returns user with identical identities length of 0
    if (data?.user && data?.user?.identities?.length === 0) {
      return { error: "This email is already registered. Please sign in." }
    }

    // Seed default categories for the new user if user is present
    if (data?.user) {
      try {
        await ensureDefaultCategories(data.user.id, data.user.email ?? email)
      } catch (err) {
        console.error('Error ensuring default categories on signup:', err)
      }
    }
    
    if (data?.session === null) {
      // Email verification required
      return { error: "Please check your email for a verification link." }
    }

    needsRedirect = true
  } catch (error: any) {
    if (error?.message === 'NEXT_REDIRECT' || error?.digest?.startsWith?.('NEXT_REDIRECT')) {
      throw error
    }
    console.error('Unexpected signup action error:', error)
    return { error: error?.message || 'An unexpected error occurred during registration. Please try again.' }
  }

  if (needsRedirect) {
    revalidatePath('/dashboard')
    redirect('/dashboard')
  }
}
