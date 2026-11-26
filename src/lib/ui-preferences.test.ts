import { describe, it, expect, vi, beforeEach } from 'vitest'
import { getUiPreferencesFromCookies, setUiPreferencesCookie, PREFS_COOKIE_NAME, LEGACY_COOKIES } from './ui-preferences'

const mockCookies: Record<string, any> = {}

vi.mock('next/headers', () => ({
  cookies: vi.fn(async () => ({
    get: vi.fn((name: string) => mockCookies[name]),
    set: vi.fn((name: string, value: string, options: any) => {
      mockCookies[name] = { value, ...options }
    }),
    delete: vi.fn((name: string) => {
      delete mockCookies[name]
    }),
  })),
}))

describe('ui-preferences consolidated cookie management', () => {
  beforeEach(() => {
    for (const key of Object.keys(mockCookies)) {
      delete mockCookies[key]
    }
  })

  it('reads from consolidated cookie when present', async () => {
    mockCookies[PREFS_COOKIE_NAME] = {
      value: encodeURIComponent(JSON.stringify({
        nav: 'top',
        accent: '#10b981',
        currency: 'EUR',
      }))
    }

    const prefs = await getUiPreferencesFromCookies()
    expect(prefs.nav).toBe('top')
    expect(prefs.accent).toBe('#10b981')
    expect(prefs.currency).toBe('EUR')
  })

  it('falls back to legacy cookies when consolidated cookie is absent', async () => {
    mockCookies['nav_placement'] = { value: 'side' }
    mockCookies['finspace_accent_color'] = { value: '#6366f1' }
    mockCookies['finspace_currency'] = { value: 'GBP' }
    mockCookies['finspace_compact_density'] = { value: 'true' }

    const prefs = await getUiPreferencesFromCookies()
    expect(prefs.nav).toBe('side')
    expect(prefs.accent).toBe('#6366f1')
    expect(prefs.currency).toBe('GBP')
    expect(prefs.compact).toBe(true)
  })

  it('sets consolidated cookie and deletes legacy cookies', async () => {
    mockCookies['nav_placement'] = { value: 'side' }
    mockCookies['finspace_accent_color'] = { value: '#6366f1' }

    await setUiPreferencesCookie({
      nav: 'top',
      accent: '#3b82f6',
      currency: 'CAD',
    })

    expect(mockCookies[PREFS_COOKIE_NAME]).toBeDefined()
    const stored = JSON.parse(decodeURIComponent(mockCookies[PREFS_COOKIE_NAME].value))
    expect(stored.nav).toBe('top')
    expect(stored.accent).toBe('#3b82f6')
    expect(stored.currency).toBe('CAD')

    // Legacy cookies should be purged
    for (const legacyName of LEGACY_COOKIES) {
      expect(mockCookies[legacyName]).toBeUndefined()
    }
  })

  it('deep-merges nested privacy preferences without wiping existing fields', async () => {
    mockCookies[PREFS_COOKIE_NAME] = {
      value: encodeURIComponent(JSON.stringify({
        privacy: {
          privacyMask: false,
          startInPrivacyMode: true,
          inactivityMinutes: 5,
          peekOnHold: true,
          blurCharts: false,
          telemetry: true,
        },
      })),
    }

    await setUiPreferencesCookie({ privacy: { privacyMask: true } })

    const stored = JSON.parse(decodeURIComponent(mockCookies[PREFS_COOKIE_NAME].value))
    expect(stored.privacy).toEqual({
      privacyMask: true,
      startInPrivacyMode: true,
      inactivityMinutes: 5,
      peekOnHold: true,
      blurCharts: false,
      telemetry: true,
    })
  })
})
