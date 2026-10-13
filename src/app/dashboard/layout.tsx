import React from "react";
import { NavShell } from "@/components/layout/nav-shell";
import { getCurrentUser } from '@/utils/supabase/server';
import { cookies } from 'next/headers';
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
    const prefs = (profile?.preferences as Record<string, any>) || {};
    if (prefs.navPlacement === 'top' || prefs.navPlacement === 'side') {
      placement = prefs.navPlacement;
    } else {
      const cookieStore = await cookies();
      const cookiePlacement = cookieStore.get('nav_placement')?.value as 'side' | 'top' | undefined;
      if (cookiePlacement === 'top' || cookiePlacement === 'side') {
        placement = cookiePlacement;
      }
    }
  } else {
    const cookieStore = await cookies();
    const cookiePlacement = cookieStore.get('nav_placement')?.value as 'side' | 'top' | undefined;
    if (cookiePlacement === 'top' || cookiePlacement === 'side') {
      placement = cookiePlacement;
    }
  }
  
  return (
    <NavShell 
      initialPlacement={placement} 
      user={user} 
      accounts={dbAccounts} 
      categories={dbCategories}
    >
      {children}
    </NavShell>
  );
}
