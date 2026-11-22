import { createServerClient } from '@supabase/ssr'
import { cookies } from 'next/headers'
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
 * Verifies the session JWT cryptographically (locally via JWKS when the project
 * uses asymmetric signing keys, otherwise against Supabase Auth) before
 * returning the user. Never trusts client-supplied headers or decoded payloads.
 */
export const getCurrentUser = cache(async (): Promise<User | null> => {
  try {
    const supabase = await createClient()
    const { data, error } = await supabase.auth.getClaims()
    if (error || !data?.claims?.sub) {
      const isMissingSession =
        error?.name === 'AuthSessionMissingError' ||
        error?.message?.toLowerCase().includes('auth session missing') ||
        error?.status === 400
      if (error && !isMissingSession) {
        console.warn('[getCurrentUser] Auth error:', error.message)
      }
      return null
    }

    const claims = data.claims
    return {
      id: claims.sub,
      email: typeof claims.email === 'string' ? claims.email : '',
      aud: typeof claims.aud === 'string' ? claims.aud : 'authenticated',
      role: typeof claims.role === 'string' ? claims.role : 'authenticated',
      user_metadata: (claims.user_metadata as Record<string, any>) ?? {},
      app_metadata: (claims.app_metadata as Record<string, any>) ?? {},
      created_at: '',
    } as User
  } catch (error: any) {
    if (error?.digest === 'DYNAMIC_SERVER_USAGE') {
      throw error
    }
    console.error('Error fetching current user:', error)
    return null
  }
})
