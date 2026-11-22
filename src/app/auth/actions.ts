'use server'

import { createClient } from '@/utils/supabase/server'
import { redirect } from 'next/navigation'
import { revalidatePath } from 'next/cache'
import { Provider } from '@supabase/supabase-js'

export async function signout() {
  const supabase = await createClient()
  await supabase.auth.signOut()
  revalidatePath('/', 'layout')
  redirect('/login')
}

export async function signInWithProvider(provider: Provider, nextPath?: string) {
  const supabase = await createClient()

  const rawBaseUrl = 
    process.env.NEXT_PUBLIC_SITE_URL || 
    (process.env.NEXT_PUBLIC_VERCEL_URL ? `https://${process.env.NEXT_PUBLIC_VERCEL_URL}` : 'http://localhost:3000')
  const baseUrl = rawBaseUrl.replace(/\/$/, '')

  const callbackUrl = new URL(`${baseUrl}/auth/callback`)
  if (nextPath && nextPath.startsWith('/') && !nextPath.startsWith('//') && !nextPath.includes('\\')) {
    callbackUrl.searchParams.set('next', nextPath)
  }

  const { data, error } = await supabase.auth.signInWithOAuth({
    provider,
    options: {
      redirectTo: callbackUrl.toString(),
    },
  })

  if (error) {
    redirect(`/login?error=${encodeURIComponent(error.message)}`)
  }

  if (data.url) {
    redirect(data.url)
  }
}
