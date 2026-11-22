import React from "react";
import { getCurrentUser } from '@/utils/supabase/server';
import { redirect } from 'next/navigation';
import { db } from "@/db";
import { profiles } from "@/db/schema";
import { eq } from "drizzle-orm";
import { getUiPreferencesFromCookies } from '@/lib/ui-preferences';
import { AppearanceForm } from "@/app/profile/appearance/AppearanceForm";

export default async function SettingsAppearancePage() {
  const user = await getCurrentUser();
  if (!user) redirect('/login');

  const dbProfile = await db.query.profiles.findFirst({
    where: eq(profiles.id, user.id)
  });

  const preferences = (dbProfile?.preferences as Record<string, any>) || {};

  let savedNavPlacement: 'side' | 'top' = 'side';
  if (preferences.navPlacement === 'top' || preferences.navPlacement === 'side') {
    savedNavPlacement = preferences.navPlacement;
  } else {
    const uiPrefs = await getUiPreferencesFromCookies();
    if (uiPrefs.nav === 'top' || uiPrefs.nav === 'side') {
      savedNavPlacement = uiPrefs.nav;
    }
  }

  const initialData = {
    themePreference: dbProfile?.themePreference || 'system',
    accentColor: preferences.accentColor || '#2563eb',
    compactDensity: preferences.compactDensity || false,
    reducedMotion: preferences.reducedMotion || false,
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
