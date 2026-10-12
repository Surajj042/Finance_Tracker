import { describe, it, expect, vi, beforeEach } from 'vitest'
import { updateSession } from './middleware'
import { NextRequest } from 'next/server'

vi.mock('@supabase/ssr', () => ({
  createServerClient: vi.fn(),
}))

import { createServerClient } from '@supabase/ssr'

describe('updateSession auth & landing page routing', () => {
  let mockGetUser: any

  beforeEach(() => {
    vi.clearAllMocks()
    mockGetUser = vi.fn()
    ;(createServerClient as any).mockReturnValue({
      auth: {
        getUser: mockGetUser,
      },
    })
  })

  it('redirects logged-in users from landing page (/) to /dashboard', async () => {
    mockGetUser.mockResolvedValue({ data: { user: { id: 'user-123' } } })
    const request = new NextRequest('http://localhost:3000/')

    const response = await updateSession(request)

    expect(response.status).toBe(307)
    expect(response.headers.get('location')).toBe('http://localhost:3000/dashboard')
  })

  it('redirects logged-in users from /login to /dashboard', async () => {
    mockGetUser.mockResolvedValue({ data: { user: { id: 'user-123' } } })
    const request = new NextRequest('http://localhost:3000/login')

    const response = await updateSession(request)

    expect(response.status).toBe(307)
    expect(response.headers.get('location')).toBe('http://localhost:3000/dashboard')
  })

  it('redirects logged-in users from /signup to /dashboard', async () => {
    mockGetUser.mockResolvedValue({ data: { user: { id: 'user-123' } } })
    const request = new NextRequest('http://localhost:3000/signup')

    const response = await updateSession(request)

    expect(response.status).toBe(307)
    expect(response.headers.get('location')).toBe('http://localhost:3000/dashboard')
  })

  it('redirects logged-in users from /forgot-password to /dashboard', async () => {
    mockGetUser.mockResolvedValue({ data: { user: { id: 'user-123' } } })
    const request = new NextRequest('http://localhost:3000/forgot-password')

    const response = await updateSession(request)

    expect(response.status).toBe(307)
    expect(response.headers.get('location')).toBe('http://localhost:3000/dashboard')
  })

  it('allows logged-in users on /dashboard', async () => {
    mockGetUser.mockResolvedValue({ data: { user: { id: 'user-123' } } })
    const request = new NextRequest('http://localhost:3000/dashboard')

    const response = await updateSession(request)

    expect(response.status).toBe(200)
    expect(response.headers.get('location')).toBeNull()
  })

  it('allows logged-in users on /update-password', async () => {
    mockGetUser.mockResolvedValue({ data: { user: { id: 'user-123' } } })
    const request = new NextRequest('http://localhost:3000/update-password')

    const response = await updateSession(request)

    expect(response.status).toBe(200)
    expect(response.headers.get('location')).toBeNull()
  })

  it('allows unauthenticated users on landing page (/)', async () => {
    mockGetUser.mockResolvedValue({ data: { user: null } })
    const request = new NextRequest('http://localhost:3000/')

    const response = await updateSession(request)

    expect(response.status).toBe(200)
    expect(response.headers.get('location')).toBeNull()
  })

  it('allows unauthenticated users on /login', async () => {
    mockGetUser.mockResolvedValue({ data: { user: null } })
    const request = new NextRequest('http://localhost:3000/login')

    const response = await updateSession(request)

    expect(response.status).toBe(200)
    expect(response.headers.get('location')).toBeNull()
  })

  it('redirects unauthenticated users from /dashboard to /login', async () => {
    mockGetUser.mockResolvedValue({ data: { user: null } })
    const request = new NextRequest('http://localhost:3000/dashboard')

    const response = await updateSession(request)

    expect(response.status).toBe(307)
    expect(response.headers.get('location')).toBe('http://localhost:3000/login')
  })

  it('redirects unauthenticated users from /update-password to /login', async () => {
    mockGetUser.mockResolvedValue({ data: { user: null } })
    const request = new NextRequest('http://localhost:3000/update-password')

    const response = await updateSession(request)

    expect(response.status).toBe(307)
    expect(response.headers.get('location')).toBe('http://localhost:3000/login')
  })
})
