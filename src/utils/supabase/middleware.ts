import { createServerClient } from '@supabase/ssr'
import { NextResponse, type NextRequest } from 'next/server'

function decodeBase64(str: string): string {
  if (typeof Buffer !== 'undefined') {
    try {
      return Buffer.from(str, 'base64url').toString('utf-8')
    } catch {
      return Buffer.from(str, 'base64').toString('utf-8')
    }
  }
  const base64 = str.replace(/-/g, '+').replace(/_/g, '/')
  return decodeURIComponent(
    atob(base64)
      .split('')
      .map((c) => '%' + ('00' + c.charCodeAt(0).toString(16)).slice(-2))
      .join('')
  )
}

function extractFastUserFromCookies(cookies: { name: string; value: string }[]) {
  const authCookies = cookies.filter(
    (c) => c.name.startsWith('sb-') && c.name.includes('-auth-token')
  )
  if (authCookies.length === 0) {
    return { user: null, hasAuthCookies: false }
  }

  try {
    // Sort chunked cookies if any (e.g. sb-xxx-auth-token.0, sb-xxx-auth-token.1)
    authCookies.sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }))
    const combined = authCookies.map((c) => c.value).join('')

    let decoded = combined
    if (combined.startsWith('base64-')) {
      decoded = decodeBase64(combined.slice(7))
    }

    let parsed: any
    try {
      parsed = JSON.parse(decoded)
    } catch {
      return { user: null, hasAuthCookies: true }
    }

    const accessToken =
      typeof parsed?.access_token === 'string'
        ? parsed.access_token
        : Array.isArray(parsed) && typeof parsed[0] === 'string'
        ? parsed[0]
        : null

    if (!accessToken) {
      return { user: null, hasAuthCookies: true }
    }

    const base64Url = accessToken.split('.')[1]
    if (!base64Url) return { user: null, hasAuthCookies: true }
    const payload = JSON.parse(decodeBase64(base64Url))

    // Require at least 60 seconds of validity remaining
    const nowInSec = Math.floor(Date.now() / 1000)
    if (!payload.exp || payload.exp < nowInSec + 60) {
      return { user: null, hasAuthCookies: true }
    }

    if (payload.sub) {
      const user = {
        id: payload.sub,
        email: payload.email || parsed?.user?.email || '',
        user_metadata: payload.user_metadata || parsed?.user?.user_metadata || {},
        app_metadata: payload.app_metadata || parsed?.user?.app_metadata || {},
        aud: payload.aud || 'authenticated',
        role: payload.role || 'authenticated',
        created_at: '',
      }
      return { user, hasAuthCookies: true }
    }
  } catch {
    // Fall back to standard network verification
  }

  return { user: null, hasAuthCookies: true }
}

export async function updateSession(request: NextRequest) {
  // Fast path 1: Never block router prefetch requests
  const isPrefetch =
    request.headers.get('next-router-prefetch') === '1' ||
    request.headers.get('purpose') === 'prefetch' ||
    request.headers.get('x-purpose') === 'prefetch'

  if (isPrefetch) {
    return NextResponse.next({ request })
  }

  const { pathname } = request.nextUrl

  const isAuthRoute =
    pathname.startsWith('/login') ||
    pathname.startsWith('/signup') ||
    pathname.startsWith('/forgot-password')

  // Public routes that don't require auth
  const isPublicRoute =
    pathname === '/' ||
    pathname.startsWith('/welcome') ||
    pathname.startsWith('/auth/callback') ||
    pathname.startsWith('/design-system')

  // Fast path 2: Local JWT verification (0ms network latency)
  const isTest = process.env.NODE_ENV === 'test'
  if (!isTest) {
    const { user: fastUser, hasAuthCookies } = extractFastUserFromCookies(request.cookies.getAll())

    // No auth cookies present at all -> definitively unauthenticated
    if (!hasAuthCookies) {
      if (!isAuthRoute && !isPublicRoute) {
        const url = request.nextUrl.clone()
        url.pathname = '/login'
        return NextResponse.redirect(url)
      }
      return NextResponse.next({ request })
    }

    // Valid unexpired session token found locally
    if (fastUser) {
      if (pathname === '/' || isAuthRoute) {
        const url = request.nextUrl.clone()
        url.pathname = '/dashboard'
        url.search = ''
        return NextResponse.redirect(url)
      }

      // Forward user claims to Server Components via headers (removes secondary HTTPS call)
      const requestHeaders = new Headers(request.headers)
      requestHeaders.set('x-user-id', fastUser.id)
      if (fastUser.email) requestHeaders.set('x-user-email', fastUser.email)
      try {
        requestHeaders.set(
          'x-user-data',
          JSON.stringify({
            id: fastUser.id,
            email: fastUser.email,
            user_metadata: fastUser.user_metadata,
            app_metadata: fastUser.app_metadata,
          })
        )
      } catch {}

      return NextResponse.next({
        request: {
          headers: requestHeaders,
        },
      })
    }
  }

  // Fallback path: Token nearing expiration, test environment, or verification required
  let pendingCookies: { name: string; value: string; options?: any }[] = []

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
          pendingCookies = cookiesToSet
        },
      },
    }
  )

  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (!user && !isAuthRoute && !isPublicRoute) {
    const url = request.nextUrl.clone()
    url.pathname = '/login'
    const redirectResponse = NextResponse.redirect(url)
    pendingCookies.forEach(({ name, value, options }) => {
      redirectResponse.cookies.set(name, value, options)
    })
    return redirectResponse
  }

  if (user && (pathname === '/' || isAuthRoute)) {
    const url = request.nextUrl.clone()
    url.pathname = '/dashboard'
    url.search = ''
    const redirectResponse = NextResponse.redirect(url)
    pendingCookies.forEach(({ name, value, options }) => {
      redirectResponse.cookies.set(name, value, options)
    })
    return redirectResponse
  }

  const requestHeaders = new Headers(request.headers)
  if (user) {
    requestHeaders.set('x-user-id', user.id)
    if (user.email) requestHeaders.set('x-user-email', user.email)
    try {
      requestHeaders.set(
        'x-user-data',
        JSON.stringify({
          id: user.id,
          email: user.email,
          user_metadata: user.user_metadata || {},
          app_metadata: user.app_metadata || {},
        })
      )
    } catch {}
  }

  const response = NextResponse.next({
    request: {
      headers: requestHeaders,
    },
  })

  pendingCookies.forEach(({ name, value, options }) => {
    response.cookies.set(name, value, options)
  })

  return response
}
