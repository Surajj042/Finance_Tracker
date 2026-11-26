import React from "react";
import { NavShell } from "@/components/layout/nav-shell";
import { getCurrentUser } from '@/utils/supabase/server';
import { getUiPreferencesFromCookies } from '@/lib/ui-preferences';
import { getDashboardData } from '@/lib/api/server';

export default async function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const user = await getCurrentUser();

  let placement: 'side' | 'top' = 'side';
  let dbPrivacy: Record<string, any> | null = null;
  let dbAccounts: any[] = [];
  let dbCategories: any[] = [];
  let dbPresets: any[] = [];
  let enrichedUser: any = null;

  if (user) {
    // Shared (cached) backend call — layout + page render one request.
    const data = await getDashboardData();
    dbAccounts = data.accounts;
    dbCategories = data.categories;
    dbPresets = data.presets || [];

    const profile = data.profile;
    enrichedUser = {
      ...user,
      user_metadata: {
        ...user.user_metadata,
        full_name: profile?.fullName || user.user_metadata?.full_name,
        avatar_url: profile?.avatarUrl || user.user_metadata?.avatar_url,
      }
    };

    const prefs = (profile?.preferences as Record<string, any>) || {};
    if (prefs.privacy && typeof prefs.privacy === 'object') {
      dbPrivacy = prefs.privacy;
    }
    if (prefs.navPlacement === 'top' || prefs.navPlacement === 'side') {
      placement = prefs.navPlacement;
    } else {
      const uiPrefs = await getUiPreferencesFromCookies();
      if (uiPrefs.nav === 'top' || uiPrefs.nav === 'side') {
        placement = uiPrefs.nav;
      }
    }
  } else {
    const uiPrefs = await getUiPreferencesFromCookies();
    if (uiPrefs.nav === 'top' || uiPrefs.nav === 'side') {
      placement = uiPrefs.nav;
    }
  }

  return (
    <NavShell
      initialPlacement={placement}
      initialPrivacy={dbPrivacy}
      user={enrichedUser}
      accounts={dbAccounts}
      categories={dbCategories}
      presets={dbPresets}
    >
      {children}
    </NavShell>
  );
}
