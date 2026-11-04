import { createServerClient } from '@supabase/ssr'
import { cookies, headers } from 'next/headers'
import { cache } from 'react'
import type { User } from '@supabase/supabase-js'

export async function createClient() {
  const cookieStore = await cookies()

  return createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll() {
          return cookieStore.getAll()
        },
        setAll(cookiesToSet) {
          try {
            cookiesToSet.forEach(({ name, value, options }) => {
              cookieStore.set(name, value, options)
            })
          } catch {
            // The `set` method was called from a Server Component.
            // This can be ignored if you have middleware refreshing
            // user sessions.
          }
        },
      },
    }
  )
}

/**
 * Request-scoped memoized user getter.
 * Cryptographically verifies user authentication with Supabase auth.
 * Memoized across the request tree using React cache().
 */
export const getCurrentUser = cache(async (): Promise<User | null> => {
  const start = performance.now()
  try {
    // Fast path: User was already verified by proxy/middleware at the edge.
    // Reading request headers avoids an expensive remote HTTPS network round-trip to Supabase Auth.
    const headerStore = await headers()
    const verifiedUserId = headerStore.get('x-user-id')
    if (verifiedUserId) {
      const email = headerStore.get('x-user-email') || ''
      const rawMeta = headerStore.get('x-user-metadata')
      let userMetadata = {}
      if (rawMeta) {
        try {
          userMetadata = JSON.parse(rawMeta)
        } catch {}
      }
      if (process.env.DEBUG_PERF) {
        const duration = (performance.now() - start).toFixed(1)
        console.log(`[perf] server getCurrentUser (fast header path): ${duration}ms`)
      }
      return {
        id: verifiedUserId,
        email,
        aud: 'authenticated',
        role: 'authenticated',
        user_metadata: userMetadata,
        app_metadata: {},
        created_at: '',
      } as User
    }

    const supabase = await createClient()
    const { data: { user }, error } = await supabase.auth.getUser()
    if (process.env.DEBUG_PERF) {
      const duration = (performance.now() - start).toFixed(1)
      console.log(`[perf] server getCurrentUser: ${duration}ms`)
    }
    if (error) {
      // AuthSessionMissingError is expected for unauthenticated visitors
      const isMissingSession =
        error.name === 'AuthSessionMissingError' ||
        error.message?.toLowerCase().includes('auth session missing') ||
        error.status === 400
      if (!isMissingSession) {
        console.warn('[getCurrentUser] Auth error:', error.message)
      }
      return null
    }
    return user
  } catch (error: any) {
    if (error?.digest === 'DYNAMIC_SERVER_USAGE') {
      throw error
    }
    console.error('Error fetching current user:', error)
    return null
  }
})
