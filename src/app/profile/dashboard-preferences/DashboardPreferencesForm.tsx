"use client";

import React, { useState } from "react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button, buttonVariants } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import Link from "next/link";
import { Edit2, RefreshCw } from "lucide-react";
import { updatePreferences, resetDashboardLayout } from "../actions";
import { usePreferences } from "@/components/providers/preferences-provider";
import { toast } from "sonner";

export function DashboardPreferencesForm({ 
  initialData,
  hasCustomLayout
}: { 
  initialData: {
    defaultLandingPage: string;
    defaultDateRange: string;
    defaultAccountFilter: string;
  },
  hasCustomLayout: boolean
}) {
  const { updateClientPreferences } = usePreferences();
  const [isLoading, setIsLoading] = useState(false);
  const [isResetting, setIsResetting] = useState(false);

  async function handleResetLayout() {
    try {
      setIsResetting(true);
      await resetDashboardLayout();
      toast.success("Dashboard layout reset to default");
    } catch {
      toast.error("Failed to reset layout");
    } finally {
      setIsResetting(false);
    }
  }

  async function onSubmit(formData: FormData) {
    try {
      setIsLoading(true);
      
      const defaultLandingPage = formData.get("defaultLandingPage") as string;
      const defaultDateRange = formData.get("defaultDateRange") as string;
      const defaultAccountFilter = formData.get("defaultAccountFilter") as string;

      await updatePreferences({
        defaultLandingPage,
        defaultDateRange,
        defaultAccountFilter
      });

      updateClientPreferences({
        defaultLandingPage,
        defaultDateRange,
        defaultAccountFilter
      });
      
      toast.success("Dashboard preferences updated successfully");
    } catch {
      toast.error("Failed to update preferences");
    } finally {
      setIsLoading(false);
    }
  }

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader>
          <CardTitle>Dashboard Layout</CardTitle>
          <CardDescription>Customize the widgets and placement on your overview page.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="p-4 bg-muted/50 rounded-lg border border-border flex items-center justify-between">
            <div>
              <p className="font-medium">Current Layout</p>
              <p className="text-sm text-muted-foreground">
                {hasCustomLayout ? 'Customized layout' : 'Default layout'}
              </p>
            </div>
            <Link href="/dashboard" className={buttonVariants({ variant: "outline", size: "sm" })}>
              <Edit2 className="w-4 h-4 mr-2" />
              Edit Layout
            </Link>
          </div>
          {hasCustomLayout && (
            <div className="flex justify-end">
              <Button 
                variant="ghost" 
                size="sm" 
                className="text-muted-foreground hover:text-foreground"
                onClick={handleResetLayout}
                disabled={isResetting}
              >
                <RefreshCw className={`w-4 h-4 mr-2 ${isResetting ? 'animate-spin' : ''}`} />
                Reset to Default Layout
              </Button>
            </div>
          )}
        </CardContent>
      </Card>

      <form action={onSubmit}>
        <Card>
          <CardHeader>
            <CardTitle>Default Views</CardTitle>
            <CardDescription>Set the default filters when you open the dashboard.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-6">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <div className="space-y-2">
                <label className="text-sm font-medium">Default Landing Page</label>
                <Select name="defaultLandingPage" defaultValue={initialData.defaultLandingPage}>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="overview">Overview</SelectItem>
                    <SelectItem value="transactions">Transactions</SelectItem>
                    <SelectItem value="budgets">Budgets</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <label className="text-sm font-medium">Default Date Range</label>
                <Select name="defaultDateRange" defaultValue={initialData.defaultDateRange}>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="this-month">This Month</SelectItem>
                    <SelectItem value="last-30-days">Last 30 Days</SelectItem>
                    <SelectItem value="this-year">This Year</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>
            
            <div className="space-y-2 max-w-md">
              <label className="text-sm font-medium">Default Account Filter</label>
              <Select name="defaultAccountFilter" defaultValue={initialData.defaultAccountFilter}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All Accounts</SelectItem>
                  <SelectItem value="checking">Checking Accounts Only</SelectItem>
                  <SelectItem value="credit">Credit Cards Only</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div className="flex justify-end pt-4 border-t border-border/50">
              <Button type="submit" disabled={isLoading}>
                {isLoading ? "Saving..." : "Save Preferences"}
              </Button>
            </div>
          </CardContent>
        </Card>
      </form>
    </div>
  );
}
