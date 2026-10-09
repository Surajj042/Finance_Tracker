"use client";

import React from "react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button, buttonVariants } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import Link from "next/link";
import { Edit2, RefreshCw } from "lucide-react";

export default function DashboardPreferencesPage() {
  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-2xl font-bold tracking-tight">Dashboard Preferences</h2>
        <p className="text-muted-foreground">Manage defaults and layouts for your financial dashboard.</p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Dashboard Layout</CardTitle>
          <CardDescription>Customize the widgets and placement on your overview page.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="p-4 bg-muted/50 rounded-lg border border-border flex items-center justify-between">
            <div>
              <p className="font-medium">Current Layout</p>
              <p className="text-sm text-muted-foreground">Customized layout with 6 widgets</p>
            </div>
            <Link href="/dashboard" className={buttonVariants({ variant: "outline", size: "sm" })}>
              <Edit2 className="w-4 h-4 mr-2" />
              Edit Layout
            </Link>
          </div>
          <div className="flex justify-end">
            <Button variant="ghost" size="sm" className="text-muted-foreground hover:text-foreground">
              <RefreshCw className="w-4 h-4 mr-2" />
              Reset to Default Layout
            </Button>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Default Views</CardTitle>
          <CardDescription>Set the default filters when you open the dashboard.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-6">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div className="space-y-2">
              <label className="text-sm font-medium">Default Landing Page</label>
              <Select defaultValue="overview">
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
              <Select defaultValue="this-month">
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
            <Select defaultValue="all">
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
            <Button>Save Preferences</Button>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
