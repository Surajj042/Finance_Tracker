import { cookies } from 'next/headers';
import type { Profile } from '@/types/finance';
import { extractProfileUiPrefs } from '@/lib/profile-preferences';

export interface UiPreferencesCookie {
  nav?: 'side' | 'top';
  accent?: string;
  compact?: boolean;
  reducedMotion?: boolean;
  currency?: string;
  numberFormatting?: string;
  decimalPrecision?: string;
  budgetWarningThreshold?: number;
  defaultReportingPeriod?: string;
  defaultLandingPage?: string;
  notifications?: {
    toggles?: Record<string, { email: boolean; push: boolean }>;
    timeZone?: string;
    quietHours?: string;
  };
  privacy?: {
    privacyMask?: boolean;
    startInPrivacyMode?: boolean;
    inactivityMinutes?: number;
    peekOnHold?: boolean;
    blurCharts?: boolean;
    telemetry?: boolean;
    autoLockMinutes?: number;
  };
  budgetCycle?: {
    cycleStartDay?: number;
    shiftWeekendToFriday?: boolean;
  };
}

export const PREFS_COOKIE_NAME = 'finspace_ui_prefs';

export const LEGACY_COOKIES = [
  'nav_placement',
  'finspace_accent_color',
  'finspace_compact_density',
  'finspace_reduced_motion',
  'finspace_currency',
  'finspace_number_format',
  'finspace_decimal_precision',
  'finspace_budget_threshold',
  'finspace_reporting_period',
];

export async function getUiPreferencesFromCookies(): Promise<UiPreferencesCookie> {
  const cookieStore = await cookies();

  // Try reading consolidated cookie first
  const rawCookie = cookieStore.get(PREFS_COOKIE_NAME)?.value;
  if (rawCookie) {
    try {
      return JSON.parse(decodeURIComponent(rawCookie));
    } catch {
      // Fall through to legacy parsing
    }
  }

  // Fallback: Read legacy individual cookies if they exist
  const legacy: UiPreferencesCookie = {};
  const nav = cookieStore.get('nav_placement')?.value;
  if (nav === 'side' || nav === 'top') legacy.nav = nav;

  const accent = cookieStore.get('finspace_accent_color')?.value;
  if (accent) legacy.accent = accent;

  const compact = cookieStore.get('finspace_compact_density')?.value;
  if (compact !== undefined) legacy.compact = compact === 'true';

  const motion = cookieStore.get('finspace_reduced_motion')?.value;
  if (motion !== undefined) legacy.reducedMotion = motion === 'true';

  const cur = cookieStore.get('finspace_currency')?.value;
  if (cur) legacy.currency = cur;

  const fmt = cookieStore.get('finspace_number_format')?.value;
  if (fmt) legacy.numberFormatting = fmt;

  const dec = cookieStore.get('finspace_decimal_precision')?.value;
  if (dec) legacy.decimalPrecision = dec;

  const thresh = cookieStore.get('finspace_budget_threshold')?.value;
  if (thresh) legacy.budgetWarningThreshold = Number(thresh);

  const period = cookieStore.get('finspace_reporting_period')?.value;
  if (period) legacy.defaultReportingPeriod = period;

  return legacy;
}

export async function setUiPreferencesCookie(partial: Partial<UiPreferencesCookie>) {
  const cookieStore = await cookies();
  const current = await getUiPreferencesFromCookies();
  const updated: UiPreferencesCookie = {
    ...current,
    ...partial,
    ...(current.privacy || partial.privacy
      ? { privacy: { ...(current.privacy || {}), ...(partial.privacy || {}) } }
      : {}),
    ...(current.notifications || partial.notifications
      ? { notifications: { ...(current.notifications || {}), ...(partial.notifications || {}) } }
      : {}),
    ...(current.budgetCycle || partial.budgetCycle
      ? { budgetCycle: { ...(current.budgetCycle || {}), ...(partial.budgetCycle || {}) } }
      : {}),
  };

  // Write single compact consolidated cookie
  cookieStore.set(PREFS_COOKIE_NAME, encodeURIComponent(JSON.stringify(updated)), {
    path: '/',
    maxAge: 31536000,
    sameSite: 'lax',
  });

  // Purge legacy individual cookies to prevent localhost cookie bloat (HTTP 431)
  for (const name of LEGACY_COOKIES) {
    try {
      cookieStore.delete(name);
    } catch {
      // Ignore if cannot delete
    }
  }
}

export async function setUiPreferencesCookieFromProfile(
  profile: Profile | null | undefined
) {
  const patch = extractProfileUiPrefs(profile);
  if (Object.keys(patch).length > 0) {
    await setUiPreferencesCookie(patch);
  }
}
