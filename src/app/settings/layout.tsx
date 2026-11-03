import React from "react";
import { getCurrentUser } from '@/utils/supabase/server';
import { redirect } from 'next/navigation';
import { NavShell } from "@/components/layout/nav-shell";
import { SettingsLayoutShell } from "./settings-layout-shell";
import { getUiPreferencesFromCookies } from '@/lib/ui-preferences';
import { db } from '@/db';
import { profiles } from '@/db/schema';
import { eq } from 'drizzle-orm';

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

  let userProfile = await db.query.profiles.findFirst({
    where: eq(profiles.id, user.id)
  });
  if (!userProfile && user.email) {
    userProfile = await db.query.profiles.findFirst({
      where: eq(profiles.email, user.email)
    });
  }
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
    <NavShell initialPlacement={placement} user={enrichedUser}>
      <SettingsLayoutShell user={enrichedUser}>
        {children}
      </SettingsLayoutShell>
    </NavShell>
  );
}

