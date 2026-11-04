import { createServerClient } from '@supabase/ssr'
import { NextResponse, type NextRequest } from 'next/server'

export async function updateSession(request: NextRequest) {
  const startTotal = performance.now()
  // Fast path: Never block router prefetch requests
  const isPrefetch =
    request.headers.get('next-router-prefetch') === '1' ||
    request.headers.get('purpose') === 'prefetch' ||
    request.headers.get('x-purpose') === 'prefetch'

  if (isPrefetch) {
    return NextResponse.next({ request })
  }

  const { pathname } = request.nextUrl

  // Fast path for strictly public routes that never redirect or require session hydration
  const isStrictlyPublicRoute =
    pathname.startsWith('/welcome') ||
    pathname.startsWith('/auth/callback') ||
    pathname.startsWith('/design-system') ||
    pathname.startsWith('/help') ||
    pathname.startsWith('/privacy') ||
    pathname.startsWith('/terms') ||
    pathname.startsWith('/api/')

  if (isStrictlyPublicRoute) {
    return NextResponse.next({ request })
  }

  // Create an initial response
  let response = NextResponse.next({
    request: {
      headers: request.headers,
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

  let user = null
  const startAuth = performance.now()
  try {
    const { data } = await supabase.auth.getUser()
    user = data?.user ?? null
  } catch {
    // Network or reachability failure - fallback safely to unauthenticated
    user = null
  }
  if (process.env.DEBUG_PERF) {
    const authMs = (performance.now() - startAuth).toFixed(1)
    console.log(`[perf] middleware auth.getUser (${pathname}): ${authMs}ms`)
  }

  // Forward cryptographically verified auth claims to downstream Server Components
  // This eliminates redundant network round-trips to Supabase in RSC while preserving strict security.
  const requestHeaders = new Headers(request.headers)
  if (user) {
    requestHeaders.set('x-user-id', user.id)
    requestHeaders.set('x-user-email', user.email || '')
    requestHeaders.set('x-user-metadata', JSON.stringify(user.user_metadata || {}))
  } else {
    requestHeaders.delete('x-user-id')
    requestHeaders.delete('x-user-email')
    requestHeaders.delete('x-user-metadata')
  }

  const existingCookies = response.cookies.getAll()
  response = NextResponse.next({
    request: {
      headers: requestHeaders,
    },
  })
  existingCookies.forEach((cookie) => {
    response.cookies.set(cookie.name, cookie.value, cookie)
  })

  const isAuthRoute =
    pathname.startsWith('/login') ||
    pathname.startsWith('/signup') ||
    pathname.startsWith('/forgot-password')

  // Public routes that don't require auth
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

  if (user && (pathname === '/' || isAuthRoute)) {
    const url = request.nextUrl.clone()
    url.pathname = '/dashboard'
    url.search = ''
    const redirectResponse = NextResponse.redirect(url)
    response.cookies.getAll().forEach((cookie) => {
      redirectResponse.cookies.set(cookie.name, cookie.value, cookie)
    })
    return redirectResponse
  }

  if (process.env.DEBUG_PERF) {
    const totalMs = (performance.now() - startTotal).toFixed(1)
    console.log(`[perf] middleware total (${pathname}): ${totalMs}ms`)
  }
  return response
}
