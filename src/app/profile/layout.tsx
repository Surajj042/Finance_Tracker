import React from "react";
import { connection } from 'next/server';
import { createClient } from '@/utils/supabase/server';
import { redirect } from 'next/navigation';
import { NavShell } from "@/components/layout/nav-shell";
import { ProfileLayoutShell } from "./profile-layout-shell";
import { cookies } from 'next/headers';
import { db } from '@/db';
import { profiles } from '@/db/schema';
import { eq } from 'drizzle-orm';

export const instant = false;

export default async function ProfileLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  await connection();
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  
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
    const cookieStore = await cookies();
    const cookiePlacement = cookieStore.get('nav_placement')?.value as 'side' | 'top' | undefined;
    if (cookiePlacement === 'top' || cookiePlacement === 'side') {
      placement = cookiePlacement;
    }
  }
  
  return (
    <NavShell initialPlacement={placement} user={user}>
      <ProfileLayoutShell user={user}>
        {children}
      </ProfileLayoutShell>
    </NavShell>
  );
}
