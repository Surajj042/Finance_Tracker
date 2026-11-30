import { createServerClient } from '@supabase/ssr'
import { NextResponse, type NextRequest } from 'next/server'
import { resolveLandingPath } from '@/lib/landing'

export async function updateSession(request: NextRequest) {
  const { pathname } = request.nextUrl

  // Identity headers are never trusted from the client. Any value supplied
  // by the caller is stripped before the request reaches the app.
  const requestHeaders = new Headers(request.headers)
  requestHeaders.delete('x-user-id')
  requestHeaders.delete('x-user-email')
  requestHeaders.delete('x-user-metadata')

  // Routes that never need a session and must not be redirected.
  const isStrictlyPublicRoute =
    pathname.startsWith('/welcome') ||
    pathname.startsWith('/auth/callback') ||
    pathname.startsWith('/design-system') ||
    pathname.startsWith('/help') ||
    pathname.startsWith('/privacy') ||
    pathname.startsWith('/terms')

  if (isStrictlyPublicRoute) {
    return NextResponse.next({ request: { headers: requestHeaders } })
  }

  // Create an initial response
  let response = NextResponse.next({
    request: {
      headers: requestHeaders,
    },
  })

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll()
        },
        setAll(cookiesToSet) {
          cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value))
          response = NextResponse.next({
            request,
          })
          cookiesToSet.forEach(({ name, value, options }) =>
            response.cookies.set(name, value, options)
          )
        },
      },
    }
  )

  // getClaims() validates the JWT signature (JWKS locally when possible) and
  // refreshes an expiring session. It never trusts an unverified payload.
  let user: { id: string; email: string } | null = null
  try {
    const { data } = await supabase.auth.getClaims()
    const claims = data?.claims
    if (claims?.sub) {
      user = {
        id: claims.sub,
        email: typeof claims.email === 'string' ? claims.email : '',
      }
    }
  } catch {
    user = null
  }

  const isAuthRoute =
    pathname.startsWith('/login') ||
    pathname.startsWith('/signup') ||
    pathname.startsWith('/forgot-password')

  // Public routes that don't require auth. API routes are not redirected:
  // they authenticate themselves and return 401 when there is no session.
  const isPublicRoute =
    pathname === '/' ||
    pathname.startsWith('/welcome') ||
    pathname.startsWith('/auth/callback') ||
    pathname.startsWith('/design-system') ||
    pathname.startsWith('/help') ||
    pathname.startsWith('/privacy') ||
    pathname.startsWith('/terms') ||
    pathname.startsWith('/api/')

  if (!user && !isAuthRoute && !isPublicRoute) {
    const url = request.nextUrl.clone()
    url.pathname = '/login'
    const redirectResponse = NextResponse.redirect(url)
    response.cookies.getAll().forEach((cookie) => {
      redirectResponse.cookies.set(cookie.name, cookie.value, cookie)
    })
    return redirectResponse
  }

  // Let `/` pass through to LandingPage so DB preferences always resolve
  // defaultLandingPage; only bounce auth pages when already signed in.
  if (user && isAuthRoute) {
    let cookieLanding: string | undefined
    const rawPrefs = request.cookies.get('finspace_ui_prefs')?.value
    if (rawPrefs) {
      try {
        cookieLanding = JSON.parse(decodeURIComponent(rawPrefs))?.defaultLandingPage
      } catch {
        cookieLanding = undefined
      }
    }
    const url = request.nextUrl.clone()
    url.pathname = cookieLanding ? resolveLandingPath(cookieLanding) : '/'
    url.search = ''
    const redirectResponse = NextResponse.redirect(url)
    response.cookies.getAll().forEach((cookie) => {
      redirectResponse.cookies.set(cookie.name, cookie.value, cookie)
    })
    return redirectResponse
  }

  // Preserve any refreshed session cookies and drop client-supplied identity
  // headers from the final forwarded request.
  const existingCookies = response.cookies.getAll()
  response = NextResponse.next({
    request: {
      headers: requestHeaders,
    },
  })
  existingCookies.forEach((cookie) => {
    response.cookies.set(cookie.name, cookie.value, cookie)
  })

  return response
}
