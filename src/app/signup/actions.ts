'use server'

import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'
import { createClient } from '@/utils/supabase/server'

export async function signup(prevState: any, formData: FormData) {
  const supabase = await createClient()

  const email = formData.get('email') as string
  const password = formData.get('password') as string
  const name = formData.get('name') as string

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
  
  if (data?.session === null) {
    // Email verification required
    return { error: "Please check your email for a verification link." }
  }

  revalidatePath('/', 'layout')
  redirect('/dashboard')
}
