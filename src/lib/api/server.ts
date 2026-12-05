/**
 * Server-side FastAPI access for Server Components and Server Actions.
 * The Supabase session token is forwarded as the bearer credential; FastAPI
 * re-validates it on every request (never trusted from the browser).
 */

import { cache } from 'react'
import { createClient } from '@/utils/supabase/server'
import { ApiError, apiFetch } from './client'

export const getApiToken = cache(async (): Promise<string | null> => {
  try {
    const supabase = await createClient()
    const { data } = await supabase.auth.getSession()
    return data.session?.access_token ?? null
  } catch {
    return null
  }
})

export async function apiGet<T>(path: string): Promise<T> {
  const token = await getApiToken()
  if (!token) throw new ApiError(401, 'No active session')
  return apiFetch<T>(path, { token })
}

export async function apiPost<T>(path: string, body?: unknown): Promise<T> {
  const token = await getApiToken()
  if (!token) throw new ApiError(401, 'No active session')
  return apiFetch<T>(path, { method: 'POST', body: body !== undefined ? JSON.stringify(body) : undefined, token })
}

export async function apiPatch<T>(path: string, body?: unknown): Promise<T> {
  const token = await getApiToken()
  if (!token) throw new ApiError(401, 'No active session')
  return apiFetch<T>(path, { method: 'PATCH', body: body !== undefined ? JSON.stringify(body) : undefined, token })
}

export async function apiPut<T>(path: string, body?: unknown): Promise<T> {
  const token = await getApiToken()
  if (!token) throw new ApiError(401, 'No active session')
  return apiFetch<T>(path, { method: 'PUT', body: JSON.stringify(body), token })
}

export async function apiDelete<T>(path: string): Promise<T> {
  const token = await getApiToken()
  if (!token) throw new ApiError(401, 'No active session')
  return apiFetch<T>(path, { method: 'DELETE', token })
}

/** Action helper: run a mutation, returning a structured result instead of throwing. */
export async function apiAction<T = unknown>(
  fn: () => Promise<T>
): Promise<{ success: true; data: T } | { success: false; error: string }> {
  try {
    return { success: true, data: await fn() }
  } catch (error) {
    return { success: false, error: error instanceof Error ? error.message : 'Unknown error' }
  }
}

/**
 * Request-deduplicated dashboard payload. The dashboard layout + page share
 * one backend round trip per render (React cache()).
 */
export const getDashboardData = cache(async () => apiGet<DashboardDataPayload>('/dashboard/data'))

/**
 * Device class for per-device dashboard layouts. Derived from the User-Agent
 * once per request (React cache) so layout.tsx and page.tsx agree without an
 * extra round trip. Phones -> "mobile", tablets -> "tablet", desktop -> "desktop".
 */
export const getDashboardDevice = cache(async (): Promise<'desktop' | 'tablet' | 'mobile'> => {
  const { headers } = await import('next/headers')
  const ua = (await headers()).get('user-agent') ?? ''
  if (/iPad|Tablet|PlayBook|Silk|(Android(?!.*Mobi))/i.test(ua)) return 'tablet'
  if (/Mobi|Android|iPhone|iPod/i.test(ua)) return 'mobile'
  return 'desktop'
})

type DashboardDataPayload = import('@/types/finance').DashboardData
