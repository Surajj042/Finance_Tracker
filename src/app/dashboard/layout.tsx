import React from "react";
import { NavShell } from "@/components/layout/nav-shell";
import { connection } from 'next/server';
import { createClient } from '@/utils/supabase/server';
import { cookies } from 'next/headers';
import { db } from '@/db';
import { profiles } from '@/db/schema';
import { eq } from 'drizzle-orm';

export default async function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  await connection();
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  
  let placement: 'side' | 'top' = 'side';

  if (user) {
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
    <NavShell initialPlacement={placement} user={user}>
      {children}
    </NavShell>
  );
}
