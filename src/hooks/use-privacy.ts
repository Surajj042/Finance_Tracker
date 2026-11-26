"use client";

import { usePreferences } from "@/components/providers/preferences-provider";

export interface PrivacyFlagsState {
  privacyMask: boolean;
  startInPrivacyMode: boolean;
  inactivityMinutes: number;
  peekOnHold: boolean;
  blurCharts: boolean;
}

const DEFAULT_PRIVACY: PrivacyFlagsState = {
  privacyMask: false,
  startInPrivacyMode: false,
  inactivityMinutes: 0,
  peekOnHold: true,
  blurCharts: false,
};

const NOOP = () => {};

/**
 * Reads privacy mode state and actions from PreferencesContext while remaining
 * resilient in tests that mock usePreferences() without privacy fields.
 */
export function usePrivacy() {
  const ctx = usePreferences() as Partial<ReturnType<typeof usePreferences>> | undefined;
  const isPrivacyMode = Boolean(
    ctx?.isPrivacyMode ?? ctx?.preferences?.privacyMask ?? ctx?.preferences?.privacy?.privacyMask
  );
  const settings: PrivacyFlagsState = {
    ...DEFAULT_PRIVACY,
    ...(ctx?.privacySettings ?? {}),
    ...(ctx?.preferences?.privacy ?? {}),
    privacyMask: isPrivacyMode,
  };

  return {
    isPrivacyMode,
    settings,
    setPrivacyMode: ctx?.setPrivacyMode ?? NOOP,
    togglePrivacyMode: ctx?.togglePrivacyMode ?? NOOP,
    updatePrivacySettings: ctx?.updatePrivacySettings ?? NOOP,
  };
}
