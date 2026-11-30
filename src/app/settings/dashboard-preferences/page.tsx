import React from "react";
import { getCurrentUser } from '@/utils/supabase/server';
import { redirect } from 'next/navigation';
import { apiGet, getDashboardDevice } from '@/lib/api/server';
import type { Profile } from '@/types/finance';
import { DashboardPreferencesForm } from "@/app/profile/dashboard-preferences/DashboardPreferencesForm";

export default async function SettingsDashboardPreferencesPage() {
  const user = await getCurrentUser();
  if (!user) redirect('/login');

  const dbProfile = await apiGet<Profile | null>('/profile');

  const preferences = (dbProfile?.preferences as Record<string, any>) || {};

  const initialData = {
    defaultLandingPage: preferences.defaultLandingPage || "overview",
    defaultDateRange: preferences.defaultDateRange || "this-month",
    defaultAccountFilter: preferences.defaultAccountFilter || "all",
  };

  const device = await getDashboardDevice();
  const savedLayout = await apiGet<unknown | null>(`/dashboard/layout?device=${device}`);
  const hasCustomLayout = savedLayout !== null;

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
