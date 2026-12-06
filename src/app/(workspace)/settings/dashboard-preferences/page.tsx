import React from "react";
import { getCurrentUser } from "@/utils/supabase/server";
import { redirect } from "next/navigation";
import { getDashboardData, getDashboardDevice } from "@/lib/api/server";
import { DashboardPreferencesForm } from "@/components/settings/DashboardPreferencesForm";

export default async function SettingsDashboardPreferencesPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");

  const [data, device] = await Promise.all([
    getDashboardData(),
    getDashboardDevice(),
  ]);
  const preferences = (data.profile?.preferences as Record<string, any>) || {};

  const savedLayout =
    device === "mobile"
      ? data.layoutMobile
      : device === "tablet"
        ? data.layoutTablet
        : data.layout;

  return (
    <DashboardPreferencesForm
      initialData={{
        defaultLandingPage: preferences.defaultLandingPage || "overview",
        defaultDateRange: preferences.defaultDateRange || "this-month",
        defaultAccountFilter: preferences.defaultAccountFilter || "all",
      }}
      hasCustomLayout={Boolean(savedLayout)}
    />
  );
}
