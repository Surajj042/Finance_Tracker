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
 * Cryptographically verifies user authentication with Supabase auth.
 * Memoized across the request tree using React cache().
 */
export const getCurrentUser = cache(async (): Promise<User | null> => {
  try {
    const supabase = await createClient()
    const { data: { user }, error } = await supabase.auth.getUser()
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
