import React from "react";
import { getCurrentUser } from "@/utils/supabase/server";
import { redirect } from "next/navigation";
import { getDashboardData } from "@/lib/api/server";
import { PrivacySecurityForm } from "@/components/settings/PrivacySecurityForm";

export default async function SettingsPrivacySecurityPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");

  const authProvider = user.app_metadata?.provider || "email";
  const isEmailAuth = authProvider === "email";

  const data = await getDashboardData();
  const preferences = (data.profile?.preferences as Record<string, any>) || {};
  const privacyPrefs = preferences.privacy || {};

  return (
    <PrivacySecurityForm
      authProvider={authProvider}
      isEmailAuth={isEmailAuth}
      userEmail={user.email || ""}
      initialPrivacy={{
        privacyMask: Boolean(privacyPrefs.privacyMask),
        startInPrivacyMode: Boolean(privacyPrefs.startInPrivacyMode),
        inactivityMinutes: Number(privacyPrefs.inactivityMinutes) || 0,
        peekOnHold: privacyPrefs.peekOnHold !== false,
        blurCharts: Boolean(privacyPrefs.blurCharts),
        telemetry: privacyPrefs.telemetry !== false,
        autoLockMinutes: Number(privacyPrefs.autoLockMinutes) || 0,
      }}
    />
  );
}
