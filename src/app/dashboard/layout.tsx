import React from "react";
import { redirect } from "next/navigation";
import { NavShell } from "@/components/layout/nav-shell";
import { getCurrentUser } from '@/utils/supabase/server';
import { getUiPreferencesFromCookies } from '@/lib/ui-preferences';
import { getDashboardData } from '@/lib/api/server';
import { isOnboardingRequired } from '@/lib/onboarding/state';
import { extractProfileUserPreferences } from '@/lib/profile-preferences';

export default async function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const user = await getCurrentUser();

  let placement: 'side' | 'top' = 'side';
  let dbPrivacy: Record<string, any> | null = null;
  let dbPreferences: ReturnType<typeof extractProfileUserPreferences> | null = null;
  let dbAccounts: any[] = [];
  let dbCategories: any[] = [];
  let dbPresets: any[] = [];
  let enrichedUser: any = null;

  if (user) {
    // Shared (cached) backend call — layout + page render one request.
    const data = await getDashboardData();

    // First-run guard: only genuinely new accounts (created after the cutover,
    // with no ledger data and no completion marker) are routed into onboarding.
    if (
      isOnboardingRequired({
        profile: data.profile,
        accounts: data.accounts,
        transactions: data.transactions,
      })
    ) {
      redirect('/onboarding/welcome');
    }

    dbAccounts = data.accounts;
    dbCategories = data.categories;
    dbPresets = data.presets || [];

    const profile = data.profile;
    dbPreferences = extractProfileUserPreferences(profile);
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
      initialPreferences={dbPreferences}
      user={enrichedUser}
      accounts={dbAccounts}
      categories={dbCategories}
      presets={dbPresets}
    >
      {children}
    </NavShell>
  );
}
