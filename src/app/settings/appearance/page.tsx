import React from "react";
import { getCurrentUser } from '@/utils/supabase/server';
import { redirect } from 'next/navigation';
import { apiGet } from '@/lib/api/server';
import type { Profile } from '@/types/finance';
import { getUiPreferencesFromCookies } from '@/lib/ui-preferences';
import { AppearanceForm } from "@/app/profile/appearance/AppearanceForm";

export default async function SettingsAppearancePage() {
  const user = await getCurrentUser();
  if (!user) redirect('/login');

  const dbProfile = await apiGet<Profile | null>('/profile');

  const preferences = (dbProfile?.preferences as Record<string, any>) || {};
  const uiPrefs = await getUiPreferencesFromCookies();

  let savedNavPlacement: 'side' | 'top' = 'side';
  if (preferences.navPlacement === 'top' || preferences.navPlacement === 'side') {
    savedNavPlacement = preferences.navPlacement;
  } else if (uiPrefs.nav === 'top' || uiPrefs.nav === 'side') {
    savedNavPlacement = uiPrefs.nav;
  }

  const savedThemePreference =
    preferences.themePreference ||
    dbProfile?.themePreference ||
    'system';

  const savedAccentColor =
    preferences.accentColor ||
    uiPrefs.accent ||
    '#2563eb';

  const savedCompactDensity =
    preferences.compactDensity !== undefined
      ? Boolean(preferences.compactDensity)
      : Boolean(uiPrefs.compact);

  const savedReducedMotion =
    preferences.reducedMotion !== undefined
      ? Boolean(preferences.reducedMotion)
      : Boolean(uiPrefs.reducedMotion);

  const initialData = {
    themePreference: savedThemePreference,
    accentColor: savedAccentColor,
    compactDensity: savedCompactDensity,
    reducedMotion: savedReducedMotion,
    navPlacement: savedNavPlacement,
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col md:flex-row justify-between items-start md:items-end gap-6 mb-8 shrink-0 border-b border-border pb-6">
        <div>
          <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight text-foreground mb-1">
            Appearance & Interface
          </h1>
          <p className="text-muted-foreground text-sm">
            Customize themes, accent colors, layout density, and navigation modes.
          </p>
        </div>
      </div>
      <AppearanceForm initialData={initialData} />
    </div>
  );
}
