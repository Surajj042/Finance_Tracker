import React from "react";
import { getCurrentUser } from "@/utils/supabase/server";
import { redirect } from "next/navigation";
import { getDashboardData } from "@/lib/api/server";
import { FinancialPreferencesForm } from "@/components/settings/FinancialPreferencesForm";

export default async function SettingsFinancialPreferencesPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");

  const data = await getDashboardData();
  const dbProfile = data.profile;
  const preferences = (dbProfile?.preferences as Record<string, any>) || {};

  return (
    <FinancialPreferencesForm
      initialData={{
        currency: dbProfile?.currency || "NPR",
        numberFormatting: preferences.numberFormatting || "comma",
        decimalPrecision: preferences.decimalPrecision || "2",
        fiscalYearStart: preferences.fiscalYearStart || "1",
        defaultReportingPeriod: preferences.defaultReportingPeriod || "month",
        budgetWarningThreshold: preferences.budgetWarningThreshold || 80,
        budgetCycle: {
          cycleStartDay: Number(preferences.budgetCycle?.cycleStartDay ?? 1),
          shiftWeekendToFriday: Boolean(
            preferences.budgetCycle?.shiftWeekendToFriday ?? false
          ),
        },
      }}
    />
  );
}
