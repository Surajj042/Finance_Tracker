"use client";

import React, { useState } from "react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button, buttonVariants } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Edit2, RefreshCw, LayoutDashboard, Calendar, Wallet } from "lucide-react";
import { updatePreferences, resetDashboardLayout } from "@/app/profile/actions";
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
  const router = useRouter();
  const { updateClientPreferences } = usePreferences();
  const [isLoading, setIsLoading] = useState(false);
  const [isResetting, setIsResetting] = useState(false);
  const [isCustomLayout, setIsCustomLayout] = useState(hasCustomLayout);

  const [landingPage, setLandingPage] = useState(initialData.defaultLandingPage || "overview");
  const [dateRange, setDateRange] = useState(initialData.defaultDateRange || "this-month");
  const [accountFilter, setAccountFilter] = useState(initialData.defaultAccountFilter || "all");

  async function handleResetLayout() {
    try {
      setIsResetting(true);
      await resetDashboardLayout();
      if (typeof window !== "undefined") {
        for (let i = localStorage.length - 1; i >= 0; i--) {
          const k = localStorage.key(i);
          if (k && k.startsWith("finspace_dashboard_v2_")) localStorage.removeItem(k);
        }
      }
      setIsCustomLayout(false);
      router.refresh();
      toast.success("Dashboard layout reset to default order");
    } catch {
      toast.error("Failed to reset layout");
    } finally {
      setIsResetting(false);
    }
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    try {
      setIsLoading(true);

      await updatePreferences({
        defaultLandingPage: landingPage,
        defaultDateRange: dateRange,
        defaultAccountFilter: accountFilter
      });

      updateClientPreferences({
        defaultLandingPage: landingPage,
        defaultDateRange: dateRange,
        defaultAccountFilter: accountFilter
      });

      router.refresh();
      toast.success("Dashboard preferences saved successfully");
    } catch {
      toast.error("Failed to update preferences");
    } finally {
      setIsLoading(false);
    }
  }

  return (
    <div className="space-y-6">
      {/* Dashboard Layout Status Card */}
      <Card className="border-border/80 bg-card shadow-2xs">
        <CardHeader className="pb-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <LayoutDashboard size={18} className="text-primary" />
              <CardTitle className="text-base font-semibold">Overview Layout Grid</CardTitle>
            </div>
            <Badge 
              variant="outline" 
              className={`text-[10px] font-semibold uppercase ${
                isCustomLayout 
                  ? "border-primary/40 text-primary bg-primary/10" 
                  : "border-border text-muted-foreground"
              }`}
            >
              {isCustomLayout ? "Customized Arrangement" : "Default Order"}
            </Badge>
          </div>
          <CardDescription>
            You can drag, reorder, resize, and configure financial cards on your dashboard at any time.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="p-4 bg-background/80 rounded-xl border border-border/70 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="space-y-0.5">
              <p className="text-sm font-semibold text-foreground">Interactive Grid Canvas</p>
              <p className="text-xs text-muted-foreground">
                {isCustomLayout 
                  ? "Your dashboard uses a personalized widget order and sizing configuration." 
                  : "Using standard FinSpace 6-widget analytical layout."}
              </p>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              {isCustomLayout && (
                <Button 
                  type="button"
                  variant="outline" 
                  size="sm" 
                  className="text-xs text-muted-foreground hover:text-foreground cursor-pointer"
                  onClick={handleResetLayout}
                  disabled={isResetting}
                >
                  <RefreshCw className={`w-3.5 h-3.5 mr-1.5 ${isResetting ? 'animate-spin' : ''}`} />
                  Reset Grid
                </Button>
              )}
              <Link href="/dashboard?edit=true" className={buttonVariants({ size: "sm", className: "gap-1.5 shadow-2xs text-xs" })}>
                <Edit2 size={13} />
                <span>Open Dashboard Editor</span>
              </Link>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Default Views & Filter Preferences */}
      <form onSubmit={handleSubmit}>
        <Card className="border-border bg-card shadow-xs">
          <CardHeader className="pb-3">
            <CardTitle className="text-base font-semibold">Initial Views & Filter Defaults</CardTitle>
            <CardDescription>
              Configure the initial tab, date boundaries, and account scope applied when you log in.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-6">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
              <div className="space-y-2">
                <label className="text-sm font-medium flex items-center gap-1.5">
                  <LayoutDashboard size={14} className="text-primary" />
                  <span>Default Landing Tab</span>
                </label>
                <Select value={landingPage} onValueChange={(val) => { if (val) setLandingPage(val); }}>
                  <SelectTrigger aria-label="Default Landing Tab" className="bg-background border-border">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="overview">Overview (Customizable Widgets)</SelectItem>
                    <SelectItem value="transactions">Transactions Ledger</SelectItem>
                    <SelectItem value="budgets">Planning & Budgets</SelectItem>
                    <SelectItem value="investments">Investments & NEPSE</SelectItem>
                  </SelectContent>
                </Select>
                <p className="text-xs text-muted-foreground">
                  The primary workspace screen displayed immediately upon authentication.
                </p>
              </div>

              <div className="space-y-2">
                <label className="text-sm font-medium flex items-center gap-1.5">
                  <Calendar size={14} className="text-primary" />
                  <span>Default Date Range</span>
                </label>
                <Select value={dateRange} onValueChange={(val) => { if (val) setDateRange(val); }}>
                  <SelectTrigger aria-label="Default Date Range" className="bg-background border-border">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="this-month">Current Month (1st to Today)</SelectItem>
                    <SelectItem value="last-30-days">Trailing 30 Days</SelectItem>
                    <SelectItem value="this-year">Current Calendar Year</SelectItem>
                  </SelectContent>
                </Select>
                <p className="text-xs text-muted-foreground">
                  Baseline time filter pre-selected in your Overview dashboard.
                </p>
              </div>
            </div>
            
            <div className="space-y-2 max-w-md pt-2 border-t border-border/60">
              <label className="text-sm font-medium flex items-center gap-1.5">
                <Wallet size={14} className="text-primary" />
                <span>Default Account Scope</span>
              </label>
              <Select value={accountFilter} onValueChange={(val) => { if (val) setAccountFilter(val); }}>
                <SelectTrigger aria-label="Default Account Scope" className="bg-background border-border">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">Consolidated (All Accounts Combined)</SelectItem>
                  <SelectItem value="checking">Depository & Checking Only</SelectItem>
                  <SelectItem value="credit">Credit Accounts & Liabilities</SelectItem>
                </SelectContent>
              </Select>
              <p className="text-xs text-muted-foreground">
                Sets whether dashboard widgets aggregate your complete net worth or filter to liquid checking.
              </p>
            </div>

            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-4 border-t border-border/50">
              <p className="text-xs text-muted-foreground">
                Preferences take effect automatically upon your next workspace navigation.
              </p>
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
