import React from "react";
import { connection } from 'next/server';
import { createClient } from '@/utils/supabase/server';
import { redirect } from 'next/navigation';
import { db } from "@/db";
import { profiles } from "@/db/schema";
import { eq } from "drizzle-orm";
import { FinancialPreferencesForm } from "./FinancialPreferencesForm";

export const instant = false;

export default async function FinancialPreferencesPage() {
  await connection();
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  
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
        <p className="text-muted-foreground">Configure how currency and numbers are displayed.</p>
      </div>

      <FinancialPreferencesForm initialData={initialData} />
    </div>
  );
}
