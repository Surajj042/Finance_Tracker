import React from "react";
import { NavShell } from "@/components/layout/nav-shell";
import { getCurrentUser } from '@/utils/supabase/server';
import { getUiPreferencesFromCookies } from '@/lib/ui-preferences';
import { db } from '@/db';
import { profiles, accounts, categories } from '@/db/schema';
import { eq } from 'drizzle-orm';

export default async function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const user = await getCurrentUser();
  
  let placement: 'side' | 'top' = 'side';
  let dbAccounts: any[] = [];
  let dbCategories: any[] = [];
  let enrichedUser: any = null;

  if (user) {
    const [userProfile, accs, cats] = await Promise.all([
      db.query.profiles.findFirst({
        where: eq(profiles.id, user.id)
      }),
      db.select().from(accounts).where(eq(accounts.userId, user.id)),
      db.select().from(categories).where(eq(categories.userId, user.id)),
    ]);

    dbAccounts = accs;
    dbCategories = cats;

    let profile = userProfile;
    if (!profile && user.email) {
      profile = await db.query.profiles.findFirst({
        where: eq(profiles.email, user.email)
      });
    }

    enrichedUser = {
      ...user,
      user_metadata: {
        ...user.user_metadata,
        full_name: profile?.fullName || user.user_metadata?.full_name,
        avatar_url: profile?.avatarUrl || user.user_metadata?.avatar_url,
      }
    };

    const prefs = (profile?.preferences as Record<string, any>) || {};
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
      user={enrichedUser} 
      accounts={dbAccounts} 
      categories={dbCategories}
    >
      {children}
    </NavShell>
  );
}
