import React from "react";
import { redirect } from "next/navigation";
import { getCurrentUser } from "@/utils/supabase/server";
import { getDashboardData } from "@/lib/api/server";
import { normalizeBudgetCycleConfig } from "@/lib/budget-cycle";
import { GeneralSettingsForm } from "./GeneralSettingsForm";

export default async function GeneralSettingsPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");

  const data = await getDashboardData().catch(() => null);
  const dbProfile = data?.profile ?? null;
  const prefs = (dbProfile?.preferences as Record<string, any>) || {};
  const cycle = normalizeBudgetCycleConfig(prefs.budgetCycle);

  return (
    <GeneralSettingsForm
      initialData={{
        fullName: dbProfile?.fullName || user.user_metadata?.full_name || "",
        email: user.email || "",
        avatarUrl: dbProfile?.avatarUrl || user.user_metadata?.avatar_url || "",
        themePreference: dbProfile?.themePreference || prefs.themePreference || "system",
        accentColor: prefs.accentColor || "#5B8CFF",
        compactDensity: Boolean(prefs.compactDensity),
        reducedMotion: Boolean(prefs.reducedMotion),
        navPlacement: prefs.navPlacement === "top" ? "top" : "side",
        defaultLandingPage: prefs.defaultLandingPage || "overview",
        currency: dbProfile?.currency || prefs.currency || "NPR",
        numberFormatting: prefs.numberFormatting || "comma",
        decimalPrecision: String(prefs.decimalPrecision ?? "2"),
        fiscalYearStart: String(prefs.fiscalYearStart ?? "1"),
        defaultReportingPeriod: prefs.defaultReportingPeriod || "month",
        budgetWarningThreshold: Number(prefs.budgetWarningThreshold ?? 80),
        timezone: dbProfile?.timezone || "UTC",
        budgetCycle: cycle,
      }}
    />
  );
}
