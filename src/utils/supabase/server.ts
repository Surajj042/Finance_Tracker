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
 * First inspects headers forwarded by middleware (0ms local resolution).
 * Falls back to remote HTTPS auth.getUser() only when headers are missing.
 */
export const getCurrentUser = cache(async (): Promise<User | null> => {
  try {
    const headerList = await headers()
    const userId = headerList.get('x-user-id')
    if (userId) {
      const email = headerList.get('x-user-email') || undefined
      const userDataStr = headerList.get('x-user-data')
      let parsedData: any = {}
      if (userDataStr) {
        try {
          parsedData = JSON.parse(userDataStr)
        } catch {}
      }

      return {
        id: userId,
        email: email || parsedData.email,
        app_metadata: parsedData.app_metadata || {},
        user_metadata: parsedData.user_metadata || {},
        aud: 'authenticated',
        created_at: '',
      } as User
    }
  } catch {
    // headers() may throw in isolated test contexts
  }

  const supabase = await createClient()
  const { data: { user }, error } = await supabase.auth.getUser()
  if (error || !user) return null
  return user
})
