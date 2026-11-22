import React from "react";
import { getCurrentUser } from '@/utils/supabase/server';
import { redirect } from 'next/navigation';
import { db } from "@/db";
import { profiles, dashboardLayouts } from "@/db/schema";
import { eq } from "drizzle-orm";
import { DashboardPreferencesForm } from "@/app/profile/dashboard-preferences/DashboardPreferencesForm";

export default async function SettingsDashboardPreferencesPage() {
  const user = await getCurrentUser();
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
      <div className="flex flex-col md:flex-row justify-between items-start md:items-end gap-6 mb-8 shrink-0 border-b border-border pb-6">
        <div>
          <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight text-foreground mb-1">
            Dashboard Customization
          </h1>
          <p className="text-muted-foreground text-sm">
            Manage defaults, widget arrangements, and initial date filters for your workspace.
          </p>
        </div>
      </div>

      <DashboardPreferencesForm initialData={initialData} hasCustomLayout={hasCustomLayout} />
    </div>
  );
}
