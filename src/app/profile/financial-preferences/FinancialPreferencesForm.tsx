"use client";

import React, { useState } from "react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Input } from "@/components/ui/input";
import { updateFinancialPreferences } from "../actions";
import { usePreferences } from "@/components/providers/preferences-provider";
import { toast } from "sonner";

export function FinancialPreferencesForm({ 
  initialData 
}: { 
  initialData: {
    currency: string;
    numberFormatting: string;
    decimalPrecision: string;
    fiscalYearStart: string;
    defaultReportingPeriod: string;
    budgetWarningThreshold: number;
  } 
}) {
  const { updateClientPreferences } = usePreferences();
  const [isLoading, setIsLoading] = useState(false);

  async function onSubmit(formData: FormData) {
    try {
      setIsLoading(true);
      
      const currency = formData.get("currency") as string;
      const numberFormatting = formData.get("numberFormatting") as string;
      const decimalPrecision = formData.get("decimalPrecision") as string;
      const fiscalYearStart = formData.get("fiscalYearStart") as string;
      const defaultReportingPeriod = formData.get("defaultReportingPeriod") as string;
      const budgetWarningThreshold = parseInt(formData.get("budgetWarningThreshold") as string, 10);

      await updateFinancialPreferences(
        currency,
        numberFormatting,
        decimalPrecision,
        fiscalYearStart,
        defaultReportingPeriod,
        budgetWarningThreshold
      );

      updateClientPreferences({
        currency,
        numberFormatting,
        decimalPrecision,
        fiscalYearStart,
        defaultReportingPeriod,
        budgetWarningThreshold,
      });

      toast.success("Financial preferences updated successfully");
    } catch {
      toast.error("Failed to update preferences");
    } finally {
      setIsLoading(false);
    }
  }

  return (
    <form action={onSubmit} className="space-y-6">
      <Card>
        <CardHeader>
          <CardTitle>Currency Settings</CardTitle>
          <CardDescription>Set your primary currency and formatting preferences.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-6">
          <div className="space-y-2 max-w-md">
            <label className="text-sm font-medium">Default Currency</label>
            <Select name="currency" defaultValue={initialData.currency}>
              <SelectTrigger>
                <SelectValue placeholder="Select currency" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="USD">USD ($) - US Dollar</SelectItem>
                <SelectItem value="EUR">EUR (€) - Euro</SelectItem>
                <SelectItem value="GBP">GBP (£) - British Pound</SelectItem>
                <SelectItem value="JPY">JPY (¥) - Japanese Yen</SelectItem>
                <SelectItem value="NPR">NPR (Rs) - Nepalese Rupee</SelectItem>
                <SelectItem value="INR">INR (₹) - Indian Rupee</SelectItem>
                <SelectItem value="CAD">CAD ($) - Canadian Dollar</SelectItem>
                <SelectItem value="AUD">AUD ($) - Australian Dollar</SelectItem>
              </SelectContent>
            </Select>
            <p className="text-xs text-muted-foreground mt-1 text-amber-500">
              Note: Changing display currency does not convert past transactions.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div className="space-y-2">
              <label className="text-sm font-medium">Number Formatting</label>
              <Select name="numberFormatting" defaultValue={initialData.numberFormatting}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="comma">1,234,567.89 (US)</SelectItem>
                  <SelectItem value="period">1.234.567,89 (EU)</SelectItem>
                  <SelectItem value="space">1 234 567.89 (INTL)</SelectItem>
                  <SelectItem value="indian">12,34,567.89 (IN/NP)</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <label className="text-sm font-medium">Decimal Precision</label>
              <Select name="decimalPrecision" defaultValue={initialData.decimalPrecision}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="0">0 (e.g. $1,234)</SelectItem>
                  <SelectItem value="2">2 (e.g. $1,234.56)</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Reporting & Budgeting</CardTitle>
          <CardDescription>Default periods and targets for your dashboard.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-6">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div className="space-y-2">
              <label className="text-sm font-medium">Financial Year Start</label>
              <Select name="fiscalYearStart" defaultValue={initialData.fiscalYearStart}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="1">January</SelectItem>
                  <SelectItem value="4">April</SelectItem>
                  <SelectItem value="7">July</SelectItem>
                  <SelectItem value="10">October</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <label className="text-sm font-medium">Default Reporting Period</label>
              <Select name="defaultReportingPeriod" defaultValue={initialData.defaultReportingPeriod}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="month">Current Month</SelectItem>
                  <SelectItem value="quarter">Current Quarter</SelectItem>
                  <SelectItem value="year">Current Year</SelectItem>
                  <SelectItem value="30days">Last 30 Days</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>

          <div className="space-y-2 max-w-md">
            <label className="text-sm font-medium">Budget Warning Threshold (%)</label>
            <Input name="budgetWarningThreshold" type="number" defaultValue={initialData.budgetWarningThreshold} max="100" min="50" />
            <p className="text-xs text-muted-foreground">Alert me when a budget reaches this percentage.</p>
          </div>

          <div className="flex justify-end pt-4 border-t border-border/50">
            <Button type="submit" disabled={isLoading}>
              {isLoading ? "Saving..." : "Save Preferences"}
            </Button>
          </div>
        </CardContent>
      </Card>
    </form>
  );
}
