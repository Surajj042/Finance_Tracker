import React from "react";
import { connection } from 'next/server';
import { createClient } from '@/utils/supabase/server';
import { redirect } from 'next/navigation';
import { db } from "@/db";
import { profiles, dashboardLayouts } from "@/db/schema";
import { eq } from "drizzle-orm";
import { DashboardPreferencesForm } from "./DashboardPreferencesForm";

export const instant = false;

export default async function DashboardPreferencesPage() {
  await connection();
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  
  if (!user) redirect('/login');

  const dbProfile = await db.query.profiles.findFirst({
    where: eq(profiles.id, user.id)
  });

  const preferences = (dbProfile?.preferences as Record<string, any>) || {};

  const initialData = {
    defaultLandingPage: preferences.defaultLandingPage || "overview",
    defaultDateRange: preferences.defaultDateRange || "this-month",
    defaultAccountFilter: preferences.defaultAccountFilter || "all",
  };

  const layoutCount = await db.select().from(dashboardLayouts).where(eq(dashboardLayouts.userId, user.id));
  const hasCustomLayout = layoutCount.length > 0;

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-2xl font-bold tracking-tight">Dashboard Preferences</h2>
        <p className="text-muted-foreground">Manage defaults and layouts for your financial dashboard.</p>
      </div>

      <DashboardPreferencesForm initialData={initialData} hasCustomLayout={hasCustomLayout} />
    </div>
  );
}
