import React from "react";
import { redirect } from "next/navigation";
import { NavShell } from "@/components/layout/nav-shell";
import { getCurrentUser } from "@/utils/supabase/server";
import { getUiPreferencesFromCookies } from "@/lib/ui-preferences";
import { getDashboardData } from "@/lib/api/server";
import { extractProfileUserPreferences } from "@/lib/profile-preferences";

export default async function WorkspaceLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const user = await getCurrentUser();
  if (!user) {
    redirect("/login");
  }

  const data = await getDashboardData();
  const profile = data.profile;
  const prefs = (profile?.preferences as Record<string, any>) || {};

  let placement: "side" | "top" = "side";
  if (prefs.navPlacement === "top" || prefs.navPlacement === "side") {
    placement = prefs.navPlacement;
  } else {
    const uiPrefs = await getUiPreferencesFromCookies();
    if (uiPrefs.nav === "top" || uiPrefs.nav === "side") {
      placement = uiPrefs.nav;
    }
  }

  const enrichedUser = {
    ...user,
    user_metadata: {
      ...user.user_metadata,
      full_name: profile?.fullName || user.user_metadata?.full_name,
      avatar_url: profile?.avatarUrl || user.user_metadata?.avatar_url,
    },
  };

  return (
    <NavShell
      initialPlacement={placement}
      initialPrivacy={
        prefs.privacy && typeof prefs.privacy === "object" ? prefs.privacy : null
      }
      initialPreferences={extractProfileUserPreferences(profile)}
      user={enrichedUser}
      accounts={data.accounts}
      categories={data.categories}
      presets={data.presets || []}
    >
      {children}
    </NavShell>
  );
}
