import React from "react";
import { getCurrentUser } from "@/utils/supabase/server";
import { redirect } from "next/navigation";
import { getDashboardData } from "@/lib/api/server";
import { getUiPreferencesFromCookies } from "@/lib/ui-preferences";
import { AppearanceForm } from "@/components/settings/AppearanceForm";

export default async function SettingsAppearancePage() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");

  const [data, uiPrefs] = await Promise.all([
    getDashboardData(),
    getUiPreferencesFromCookies(),
  ]);
  const dbProfile = data.profile;
  const preferences = (dbProfile?.preferences as Record<string, any>) || {};

  let savedNavPlacement: "side" | "top" = "side";
  if (preferences.navPlacement === "top" || preferences.navPlacement === "side") {
    savedNavPlacement = preferences.navPlacement;
  } else if (uiPrefs.nav === "top" || uiPrefs.nav === "side") {
    savedNavPlacement = uiPrefs.nav;
  }

  const savedThemePreference =
    preferences.themePreference || dbProfile?.themePreference || "system";

  const savedAccentColor =
    preferences.accentColor || uiPrefs.accent || "#2563eb";

  const savedCompactDensity =
    preferences.compactDensity !== undefined
      ? Boolean(preferences.compactDensity)
      : Boolean(uiPrefs.compact);

  const savedReducedMotion =
    preferences.reducedMotion !== undefined
      ? Boolean(preferences.reducedMotion)
      : Boolean(uiPrefs.reducedMotion);

  return (
    <AppearanceForm
      initialData={{
        themePreference: savedThemePreference,
        accentColor: savedAccentColor,
        compactDensity: savedCompactDensity,
        reducedMotion: savedReducedMotion,
        navPlacement: savedNavPlacement,
      }}
    />
  );
}
