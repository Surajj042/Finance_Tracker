import React from "react";
import { getCurrentUser } from '@/utils/supabase/server';
import { redirect } from 'next/navigation';
import { NavShell } from "@/components/layout/nav-shell";
import { SettingsLayoutShell } from "./settings-layout-shell";
import { getUiPreferencesFromCookies } from '@/lib/ui-preferences';
import { apiGet } from '@/lib/api/server';
import type { Profile } from '@/types/finance';

export default async function SettingsLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const user = await getCurrentUser();
  
  if (!user) {
    redirect('/login');
  }

  let placement: 'side' | 'top' = 'side';

  const userProfile = await apiGet<Profile | null>('/profile');
  const prefs = (userProfile?.preferences as Record<string, any>) || {};
  if (prefs.navPlacement === 'top' || prefs.navPlacement === 'side') {
    placement = prefs.navPlacement;
  } else {
    const uiPrefs = await getUiPreferencesFromCookies();
    if (uiPrefs.nav === 'top' || uiPrefs.nav === 'side') {
      placement = uiPrefs.nav;
    }
  }
  
  const enrichedUser = {
    ...user,
    user_metadata: {
      ...user.user_metadata,
      full_name: userProfile?.fullName || user.user_metadata?.full_name,
      avatar_url: userProfile?.avatarUrl || user.user_metadata?.avatar_url,
    }
  };
  
  return (
    <NavShell
      initialPlacement={placement}
      initialPrivacy={(prefs.privacy as Record<string, any>) || null}
      user={enrichedUser}
    >
      <SettingsLayoutShell user={enrichedUser}>
        {children}
      </SettingsLayoutShell>
    </NavShell>
  );
}

