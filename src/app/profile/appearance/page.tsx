import React from "react";
import { connection } from 'next/server';
import { createClient } from '@/utils/supabase/server';
import { redirect } from 'next/navigation';
import { db } from "@/db";
import { profiles } from "@/db/schema";
import { eq } from "drizzle-orm";
import { cookies } from 'next/headers';
import { AppearanceForm } from "./AppearanceForm";

export const instant = false;

export default async function AppearancePage() {
  await connection();
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  
  if (!user) redirect('/login');

  const dbProfile = await db.query.profiles.findFirst({
    where: eq(profiles.id, user.id)
  });

  const preferences = (dbProfile?.preferences as Record<string, any>) || {};

  let savedNavPlacement: 'side' | 'top' = 'side';
  if (preferences.navPlacement === 'top' || preferences.navPlacement === 'side') {
    savedNavPlacement = preferences.navPlacement;
  } else {
    const cookieStore = await cookies();
    const cookiePlacement = cookieStore.get('nav_placement')?.value as 'side' | 'top' | undefined;
    if (cookiePlacement === 'top' || cookiePlacement === 'side') {
      savedNavPlacement = cookiePlacement;
    }
  }

  const initialData = {
    themePreference: dbProfile?.themePreference || 'system',
    accentColor: preferences.accentColor || '#2563eb',
    compactDensity: preferences.compactDensity || false,
    reducedMotion: preferences.reducedMotion || false,
    navPlacement: savedNavPlacement,
  };

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-2xl font-bold tracking-tight">Appearance & Interface</h2>
        <p className="text-muted-foreground">Customize how FinSpace looks on your device.</p>
      </div>
      <AppearanceForm initialData={initialData} />
    </div>
  );
}
