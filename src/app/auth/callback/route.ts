import { NextResponse } from 'next/server'
import { createClient } from '@/utils/supabase/server'
import { resolveLandingPath } from '@/lib/landing'

export async function GET(request: Request) {
  const { searchParams, origin } = new URL(request.url)
  const code = searchParams.get('code')
  
  // Validate and sanitize the redirect destination to prevent Open Redirect attacks
  const explicitNext = searchParams.get('next')
  const isSafeRelativeUrl =
    !!explicitNext &&
    explicitNext.startsWith('/') &&
    !explicitNext.startsWith('//') &&
    !explicitNext.includes('\\') &&
    !explicitNext.includes(':')
  let next = isSafeRelativeUrl && explicitNext ? explicitNext : '/dashboard'

  // Check if provider returned an OAuth error directly (e.g. user cancelled prompt)
  const oauthError = searchParams.get('error_description') || searchParams.get('error')
  if (oauthError) {
    return NextResponse.redirect(`${origin}/login?error=${encodeURIComponent(oauthError)}`)
  }

  if (code) {
    const supabase = await createClient()
    const { error } = await supabase.auth.exchangeCodeForSession(code)
    if (!error) {
      try {
        const { data: { user } } = await supabase.auth.getUser()
        if (user) {
          const { apiGet, apiPost } = await import('@/lib/api/server')
          const { setUiPreferencesCookieFromProfile } = await import('@/lib/ui-preferences')
          await apiPost('/categories/ensure-defaults')
          const profile = await apiGet<import('@/types/finance').Profile | null>('/profile')
          await setUiPreferencesCookieFromProfile(profile)
          if (!isSafeRelativeUrl) {
            const prefs = profile?.preferences as Record<string, any> | undefined
            next = resolveLandingPath(prefs?.defaultLandingPage)
          }
        }
      } catch (e) {
        console.error('Error seeding profile and categories in auth callback:', e)
      }

      const rawForwardedHost = request.headers.get('x-forwarded-host')?.split(',')[0]?.trim()
      const requestHost = new URL(origin).host
      let siteHost: string | null = null
      try {
        if (process.env.NEXT_PUBLIC_SITE_URL) {
          siteHost = new URL(process.env.NEXT_PUBLIC_SITE_URL).host
        }
      } catch {
        siteHost = null
      }
      const allowedHosts = new Set([requestHost, ...(siteHost ? [siteHost] : [])])
      const isLocalEnv = process.env.NODE_ENV === 'development'
      if (isLocalEnv) {
        return NextResponse.redirect(`${origin}${next}`)
      } else if (rawForwardedHost && allowedHosts.has(rawForwardedHost)) {
        return NextResponse.redirect(`https://${rawForwardedHost}${next}`)
      } else {
        return NextResponse.redirect(`${origin}${next}`)
      }
    } else {
      return NextResponse.redirect(`${origin}/login?error=${encodeURIComponent(error.message)}`)
    }
  }

  // Return the user to login with an error message
  return NextResponse.redirect(`${origin}/login?error=Authentication failed. Please try again.`)
}
