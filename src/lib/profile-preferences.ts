import type { Profile } from "@/types/finance";
import type { UiPreferencesCookie } from "@/lib/ui-preferences";
import { DEFAULT_CURRENCY } from "@/lib/currency";
import type { UserPreferences } from "@/components/providers/preferences-provider";

const UI_PREFS_COOKIE_NAME = "finspace_ui_prefs";

/**
 * Extracts cookie-shaped UI preferences from a DB Profile record.
 * Used at login/OAuth callback and client cookie repair so a new browser or
 * cleared cookie immediately mirrors the user's persisted profile settings.
 */
export function extractProfileUiPrefs(
  profile: Profile | null | undefined
): Partial<UiPreferencesCookie> {
  if (!profile) return {};
  const prefs = (profile.preferences as Record<string, any>) || {};
  const out: Partial<UiPreferencesCookie> = {
    currency: (profile.currency || DEFAULT_CURRENCY).toUpperCase(),
  };

  if (prefs.navPlacement === "side" || prefs.navPlacement === "top") {
    out.nav = prefs.navPlacement;
  }
  if (typeof prefs.accentColor === "string") out.accent = prefs.accentColor;
  if (typeof prefs.compactDensity === "boolean") out.compact = prefs.compactDensity;
  if (typeof prefs.reducedMotion === "boolean") out.reducedMotion = prefs.reducedMotion;
  if (typeof prefs.numberFormatting === "string") out.numberFormatting = prefs.numberFormatting;
  if (prefs.decimalPrecision !== undefined) out.decimalPrecision = String(prefs.decimalPrecision);
  if (typeof prefs.budgetWarningThreshold === "number") {
    out.budgetWarningThreshold = prefs.budgetWarningThreshold;
  }
  if (typeof prefs.defaultReportingPeriod === "string") {
    out.defaultReportingPeriod = prefs.defaultReportingPeriod;
  }
  if (typeof prefs.defaultLandingPage === "string") {
    out.defaultLandingPage = prefs.defaultLandingPage;
  }
  if (prefs.notifications && typeof prefs.notifications === "object") {
    out.notifications = prefs.notifications;
  }
  if (prefs.privacy && typeof prefs.privacy === "object") {
    out.privacy = prefs.privacy;
  }
  if (prefs.budgetCycle && typeof prefs.budgetCycle === "object") {
    out.budgetCycle = prefs.budgetCycle;
  }
  if (typeof profile.timezone === "string" && profile.timezone.trim()) {
    out.timezone = profile.timezone.trim();
  }
  if (prefs.notifications && typeof prefs.notifications === "object") {
    out.notifications = prefs.notifications;
  }
  return out;
}

/**
 * Extracts UserPreferences fields (excluding privacy, which has its own local override)
 * from a DB Profile so NavShell can sync PreferencesProvider to authoritative DB state.
 */
export function extractProfileUserPreferences(
  profile: Profile | null | undefined
): Partial<UserPreferences> {
  if (!profile) return {};
  const prefs = (profile.preferences as Record<string, any>) || {};
  const out: Partial<UserPreferences> = {
    currency: (profile.currency || DEFAULT_CURRENCY).toUpperCase(),
  };

  if (typeof prefs.numberFormatting === "string") out.numberFormatting = prefs.numberFormatting;
  if (prefs.decimalPrecision !== undefined) out.decimalPrecision = String(prefs.decimalPrecision);
  if (typeof prefs.accentColor === "string") out.accentColor = prefs.accentColor;
  if (typeof prefs.compactDensity === "boolean") out.compactDensity = prefs.compactDensity;
  if (typeof prefs.reducedMotion === "boolean") out.reducedMotion = prefs.reducedMotion;
  if (typeof prefs.budgetWarningThreshold === "number") {
    out.budgetWarningThreshold = prefs.budgetWarningThreshold;
  }
  if (typeof prefs.defaultReportingPeriod === "string") {
    out.defaultReportingPeriod = prefs.defaultReportingPeriod;
  }
  if (typeof prefs.defaultLandingPage === "string") {
    out.defaultLandingPage = prefs.defaultLandingPage;
  }
  if (prefs.budgetCycle && typeof prefs.budgetCycle === "object") {
    out.budgetCycle = prefs.budgetCycle;
  }
  if (typeof profile.timezone === "string" && profile.timezone.trim()) {
    out.timezone = profile.timezone.trim();
  }
  if (prefs.notifications && typeof prefs.notifications === "object") {
    out.notifications = prefs.notifications;
  }
  return out;
}

/**
 * Safely merges a partial preferences object into the client-side
 * `finspace_ui_prefs` cookie without dropping unrelated keys like `currency`.
 */
export function mergeClientUiPrefsCookie(patch: Partial<UiPreferencesCookie>) {
  if (typeof document === "undefined") return;
  try {
    const match = document.cookie.match(/(?:^|; )finspace_ui_prefs=([^;]*)/);
    let current: Record<string, unknown> = {};
    if (match && match[1]) {
      try {
        const parsed = JSON.parse(decodeURIComponent(match[1]));
        if (parsed && typeof parsed === "object") current = parsed;
      } catch {}
    }
    const existingPrivacy =
      current.privacy && typeof current.privacy === "object"
        ? (current.privacy as Record<string, unknown>)
        : {};
    const updated: Record<string, unknown> = {
      ...current,
      ...patch,
      ...(patch.privacy
        ? { privacy: { ...existingPrivacy, ...patch.privacy } }
        : {}),
    };
    document.cookie = `${UI_PREFS_COOKIE_NAME}=${encodeURIComponent(JSON.stringify(updated))}; path=/; max-age=31536000; SameSite=Lax`;
  } catch {}
}
