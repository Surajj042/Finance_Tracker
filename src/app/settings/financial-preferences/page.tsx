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
      <div className="flex flex-col md:flex-row justify-between items-start md:items-end gap-6 mb-8 shrink-0 border-b border-border pb-6">
        <div>
          <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight text-foreground mb-1">
            Financial Preferences
          </h1>
          <p className="text-muted-foreground text-sm">
            Configure ledger currency, number formatting style, decimal precision, and fiscal year.
          </p>
        </div>
      </div>

      <FinancialPreferencesForm initialData={initialData} />
    </div>
  );
}
