import { NextResponse } from 'next/server'
import { createClient } from '@/utils/supabase/server'

export async function GET(request: Request) {
  const { searchParams, origin } = new URL(request.url)
  const code = searchParams.get('code')
  
  // Validate and sanitize the redirect destination to prevent Open Redirect attacks
  const rawNext = searchParams.get('next') ?? '/dashboard'
  const isSafeRelativeUrl =
    rawNext.startsWith('/') &&
    !rawNext.startsWith('//') &&
    !rawNext.includes('\\') &&
    !rawNext.includes(':')
  const next = isSafeRelativeUrl ? rawNext : '/dashboard'

  if (code) {
    const supabase = await createClient()
    const { error } = await supabase.auth.exchangeCodeForSession(code)
    if (!error) {
      try {
        const { data: { user } } = await supabase.auth.getUser()
        if (user) {
          const { ensureDefaultCategories } = await import('@/lib/default-categories')
          await ensureDefaultCategories(user.id, user.email ?? '')
        }
      } catch (e) {
        console.error('Error seeding categories in auth callback:', e)
      }

      const forwardedHost = request.headers.get('x-forwarded-host')
      const isLocalEnv = process.env.NODE_ENV === 'development'
      if (isLocalEnv) {
        return NextResponse.redirect(`${origin}${next}`)
      } else if (forwardedHost) {
        return NextResponse.redirect(`https://${forwardedHost}${next}`)
      } else {
        return NextResponse.redirect(`${origin}${next}`)
      }
    }
  }

  // Return the user to login with an error message
  return NextResponse.redirect(`${origin}/login?error=Authentication failed. Please try again.`)
}
