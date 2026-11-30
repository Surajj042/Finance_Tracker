import React from "react";
import { redirect } from "next/navigation";
import { getCurrentUser } from "@/utils/supabase/server";
import { apiGet } from "@/lib/api/server";
import { normalizeBudgetCycleConfig } from "@/lib/budget-cycle";
import type { Profile } from "@/types/finance";
import { GeneralSettingsForm } from "./GeneralSettingsForm";

export default async function GeneralSettingsPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");

  const dbProfile = await apiGet<Profile | null>("/profile").catch(() => null);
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
        currency: dbProfile?.currency || prefs.currency || "USD",
        numberFormatting: prefs.numberFormatting || "comma",
        decimalPrecision: String(prefs.decimalPrecision ?? "2"),
        fiscalYearStart: String(prefs.fiscalYearStart ?? "1"),
        defaultReportingPeriod: prefs.defaultReportingPeriod || "month",
        budgetWarningThreshold: Number(prefs.budgetWarningThreshold ?? 80),
        budgetCycle: cycle,
      }}
    />
  );
}
