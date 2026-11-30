import { describe, it, expect, vi, beforeEach } from 'vitest'
import { updateSession } from './middleware'
import { NextRequest } from 'next/server'

vi.mock('@supabase/ssr', () => ({
  createServerClient: vi.fn(),
}))

import { createServerClient } from '@supabase/ssr'

describe('updateSession auth & landing page routing', () => {
  let mockGetClaims: any

  beforeEach(() => {
    vi.clearAllMocks()
    mockGetClaims = vi.fn()
    ;(createServerClient as any).mockReturnValue({
      auth: {
        getClaims: mockGetClaims,
      },
    })
  })

  const authenticated = () =>
    mockGetClaims.mockResolvedValue({
      data: { claims: { sub: 'user-123', email: 'user@example.com' } },
      error: null,
    })

  const unauthenticated = () =>
    mockGetClaims.mockResolvedValue({ data: null, error: null })

  it('lets logged-in users through to the landing page (/) so DB preferences resolve', async () => {
    authenticated()
    const request = new NextRequest('http://localhost:3000/')

    const response = await updateSession(request)

    expect(response.status).toBe(200)
    expect(response.headers.get('location')).toBeNull()
  })

  it('redirects logged-in users from /login to the landing page', async () => {
    authenticated()
    const request = new NextRequest('http://localhost:3000/login')

    const response = await updateSession(request)

    expect(response.status).toBe(307)
    expect(response.headers.get('location')).toBe('http://localhost:3000/')
  })

  it('honours the preferred landing page when bouncing logged-in users off auth routes', async () => {
    authenticated()
    const prefs = encodeURIComponent(JSON.stringify({ defaultLandingPage: 'budgets' }))
    const request = new NextRequest('http://localhost:3000/login', {
      headers: { cookie: `finspace_ui_prefs=${prefs}` },
    })

    const response = await updateSession(request)

    expect(response.status).toBe(307)
    expect(response.headers.get('location')).toBe('http://localhost:3000/dashboard/budgets')
  })

  it('redirects logged-in users from /signup to the landing page', async () => {
    authenticated()
    const request = new NextRequest('http://localhost:3000/signup')

    const response = await updateSession(request)

    expect(response.status).toBe(307)
    expect(response.headers.get('location')).toBe('http://localhost:3000/')
  })

  it('redirects logged-in users from /forgot-password to the landing page', async () => {
    authenticated()
    const request = new NextRequest('http://localhost:3000/forgot-password')

    const response = await updateSession(request)

    expect(response.status).toBe(307)
    expect(response.headers.get('location')).toBe('http://localhost:3000/')
  })

  it('allows logged-in users on /dashboard', async () => {
    authenticated()
    const request = new NextRequest('http://localhost:3000/dashboard')

    const response = await updateSession(request)

    expect(response.status).toBe(200)
    expect(response.headers.get('location')).toBeNull()
  })

  it('allows logged-in users on /update-password', async () => {
    authenticated()
    const request = new NextRequest('http://localhost:3000/update-password')

    const response = await updateSession(request)

    expect(response.status).toBe(200)
    expect(response.headers.get('location')).toBeNull()
  })

  it('allows unauthenticated users on landing page (/)', async () => {
    unauthenticated()
    const request = new NextRequest('http://localhost:3000/')

    const response = await updateSession(request)

    expect(response.status).toBe(200)
    expect(response.headers.get('location')).toBeNull()
  })

  it('allows unauthenticated users on /login', async () => {
    unauthenticated()
    const request = new NextRequest('http://localhost:3000/login')

    const response = await updateSession(request)

    expect(response.status).toBe(200)
    expect(response.headers.get('location')).toBeNull()
  })

  it('redirects unauthenticated users from /dashboard to /login', async () => {
    unauthenticated()
    const request = new NextRequest('http://localhost:3000/dashboard')

    const response = await updateSession(request)

    expect(response.status).toBe(307)
    expect(response.headers.get('location')).toBe('http://localhost:3000/login')
  })

  it('redirects unauthenticated users from /update-password to /login', async () => {
    unauthenticated()
    const request = new NextRequest('http://localhost:3000/update-password')

    const response = await updateSession(request)

    expect(response.status).toBe(307)
    expect(response.headers.get('location')).toBe('http://localhost:3000/login')
  })

  it('does not authenticate from a forged, unverified JWT cookie', async () => {
    unauthenticated()
    // Payload says "user-evil" with a future exp, but getClaims() rejects it.
    const payload = Buffer.from(
      JSON.stringify({ sub: 'user-evil', exp: Math.floor(Date.now() / 1000) + 3600 })
    ).toString('base64url')
    const request = new NextRequest('http://localhost:3000/dashboard', {
      headers: {
        cookie: `sb-project-auth-token=${encodeURIComponent(
          JSON.stringify({ access_token: `header.${payload}.signature` })
        )}`,
        'x-user-id': 'user-evil',
      },
    })

    const response = await updateSession(request)

    expect(response.status).toBe(307)
    expect(response.headers.get('location')).toBe('http://localhost:3000/login')
  })

  it('does not redirect API routes to /login when unauthenticated', async () => {
    unauthenticated()
    const request = new NextRequest('http://localhost:3000/api/plaid/sync')

    const response = await updateSession(request)

    expect(response.status).toBe(200)
    expect(response.headers.get('location')).toBeNull()
  })
})
