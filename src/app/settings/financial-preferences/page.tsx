import React from "react";
import { getCurrentUser } from '@/utils/supabase/server';
import { redirect } from 'next/navigation';
import { db } from "@/db";
import { profiles } from "@/db/schema";
import { eq } from "drizzle-orm";
import { FinancialPreferencesForm } from "@/app/profile/financial-preferences/FinancialPreferencesForm";

export default async function SettingsFinancialPreferencesPage() {
  const user = await getCurrentUser();
  if (!user) redirect('/login');

  const dbProfile = await db.query.profiles.findFirst({
    where: eq(profiles.id, user.id)
  });

  const preferences = (dbProfile?.preferences as Record<string, any>) || {};

  const initialData = {
    currency: dbProfile?.currency || "USD",
    numberFormatting: preferences.numberFormatting || "comma",
    decimalPrecision: preferences.decimalPrecision || "2",
    fiscalYearStart: preferences.fiscalYearStart || "1",
    defaultReportingPeriod: preferences.defaultReportingPeriod || "month",
    budgetWarningThreshold: preferences.budgetWarningThreshold || 80,
  };

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-2xl font-bold tracking-tight">Financial Preferences</h2>
        <p className="text-muted-foreground text-sm">Configure how currency, decimals, and fiscal calendars are calculated.</p>
      </div>

      <FinancialPreferencesForm initialData={initialData} />
    </div>
  );
}

