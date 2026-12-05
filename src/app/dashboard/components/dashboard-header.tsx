"use client";

import React from "react";
import Image from "next/image";
import { Check, Edit2 } from "lucide-react";
import { DashboardDateFilter, type PeriodFilter } from "@/components/dashboard/DashboardDateFilter";
import { CompactHeader } from "@/components/layout/compact-header";
import { GlobalSearch } from "@/components/layout/global-search";
import { PrivacyToggle } from "@/components/layout/privacy-toggle";
import { ProfileDropdown } from "@/components/layout/ProfileDropdown";
import { NotificationDropdown } from "@/components/notifications/NotificationDropdown";
import { Button } from "@/components/ui/button";
import type { BudgetCycleConfig } from "@/lib/budget-cycle";

interface DashboardHeaderProps {
  navPlacement: "side" | "top";
  selectedPeriod: PeriodFilter;
  onPeriodChange: (period: PeriodFilter) => void;
  cycleConfig?: Partial<BudgetCycleConfig> | null;
  isEditing: boolean;
  onToggleEditing: () => void;
  transactions: any[];
  goals: any[];
  user: any;
}

export function DashboardHeader({
  navPlacement,
  selectedPeriod,
  onPeriodChange,
  cycleConfig,
  isEditing,
  onToggleEditing,
  transactions,
  goals,
  user,
}: DashboardHeaderProps) {
  return (
    <CompactHeader
      placement={navPlacement}
      className="h-16 border-b border-border px-3 sm:px-4 md:px-8 flex items-center justify-between max-lg:bg-background max-lg:backdrop-blur-none bg-background/80 backdrop-blur-md z-20 sticky top-0 shrink-0"
    >
      <div className="flex items-center gap-1.5 sm:gap-4 min-w-0">
        <div className="hidden sm:block lg:hidden shrink-0">
          <Image
            src="/brand/icon.svg"
            alt="FinSpace"
            width={32}
            height={32}
            className="rounded-full shadow-[0_0_15px_rgba(37,99,255,0.4)]"
          />
        </div>
        <h1 className="text-lg font-medium hidden sm:block">Dashboard</h1>
        <DashboardDateFilter
          selectedPeriod={selectedPeriod}
          onPeriodChange={onPeriodChange}
          cycleConfig={cycleConfig}
          className="ml-0.5 sm:ml-2"
        />
      </div>

      <div className="flex items-center gap-1 sm:gap-2 shrink-0">
        <Button
          type="button"
          variant={isEditing ? "default" : "outline"}
          size="sm"
          onClick={onToggleEditing}
          aria-pressed={isEditing}
          aria-label={isEditing ? "Finish editing dashboard" : "Edit dashboard"}
          className="gap-1.5 rounded-lg text-xs cursor-pointer shrink-0"
        >
          {isEditing ? (
            <>
              <Check size={14} />
              <span>Done</span>
            </>
          ) : (
            <>
              <Edit2 size={14} />
              <span className="hidden sm:inline">Edit</span>
            </>
          )}
        </Button>

        {!isEditing && (
          <div className="flex items-center gap-1.5 sm:gap-2">
            <div className="hidden sm:block">
              <PrivacyToggle />
            </div>
            <GlobalSearch />
            <NotificationDropdown transactions={transactions} goals={goals} />
            <ProfileDropdown user={user} />
          </div>
        )}
      </div>
    </CompactHeader>
  );
}

export function DashboardTopHeader({
  selectedPeriod,
  onPeriodChange,
  cycleConfig,
  isEditing,
  onToggleEditing,
}: DashboardHeaderProps) {
  return (
    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6 md:mb-8 shrink-0">
      <div>
        <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight text-foreground">
          Overview
        </h1>
        <p className="text-sm text-muted-foreground mt-1">
          Real-time financial intelligence and portfolio health
        </p>
      </div>
      <div className="flex items-center gap-2.5 flex-wrap sm:flex-nowrap">
        <DashboardDateFilter
          selectedPeriod={selectedPeriod}
          onPeriodChange={onPeriodChange}
          cycleConfig={cycleConfig}
        />
        <Button
          type="button"
          variant={isEditing ? "default" : "outline"}
          size="sm"
          onClick={onToggleEditing}
          aria-pressed={isEditing}
          className="rounded-lg gap-2 cursor-pointer"
        >
          {isEditing ? (
            <>
              <Check size={14} />
              <span>Done Editing</span>
            </>
          ) : (
            <>
              <Edit2 size={14} />
              <span>Edit Dashboard</span>
            </>
          )}
        </Button>
      </div>
    </div>
  );
}
