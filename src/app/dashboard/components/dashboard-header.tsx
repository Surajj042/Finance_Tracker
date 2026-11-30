"use client";

import { CompactHeader } from "@/components/layout/compact-header";

import React from "react";
import Image from "next/image";
import { Edit2, Check, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ProfileDropdown } from "@/components/layout/ProfileDropdown";
import { NotificationDropdown } from "@/components/notifications/NotificationDropdown";
import { GlobalSearch } from "@/components/layout/global-search";
import { PrivacyToggle } from "@/components/layout/privacy-toggle";
import { DashboardDateFilter, PeriodFilter } from "@/components/dashboard/DashboardDateFilter";
import type { BudgetCycleConfig } from "@/lib/budget-cycle";

interface DashboardHeaderProps {
  navPlacement: "side" | "top";
  selectedPeriod: PeriodFilter;
  onPeriodChange: (period: PeriodFilter) => void;
  cycleConfig?: Partial<BudgetCycleConfig> | null;
  isEditing: boolean;
  isSaving: boolean;
  onStartEditing: () => void;
  onCancelEditing: () => void;
  onResetLayout: () => void;
  onSaveLayout: () => void;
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
  isSaving,
  onStartEditing,
  onCancelEditing,
  onResetLayout,
  onSaveLayout,
  transactions,
  goals,
  user
}: DashboardHeaderProps) {
  return (
    <CompactHeader placement={navPlacement} className="h-16 border-b border-border px-3 sm:px-4 md:px-8 flex items-center justify-between max-lg:bg-background max-lg:backdrop-blur-none bg-background/80 backdrop-blur-md z-20 sticky top-0 shrink-0">
        <div className="flex items-center gap-1.5 sm:gap-4 min-w-0">
          <div className="hidden sm:block lg:hidden shrink-0">
            <Image src="/brand/icon.svg" alt="FinSpace" width={32} height={32} className="rounded-full shadow-[0_0_15px_rgba(37,99,255,0.4)]" />
          </div>
          <h1 className="text-lg font-medium hidden sm:block">Dashboard</h1>
          <DashboardDateFilter 
            selectedPeriod={selectedPeriod} 
            onPeriodChange={onPeriodChange} 
            cycleConfig={cycleConfig}
            className="ml-0.5 sm:ml-2" 
          />
        </div>
        
        <div className="flex items-center gap-0.5 sm:gap-2 shrink-0">
          {isEditing ? (
            // Header edit controls are desktop-only — phones edit through the
            // customize sheet, which carries its own Cancel / Default / Save.
            <div className="hidden md:flex items-center gap-1.5">
              <Button variant="ghost" size="sm" onClick={onResetLayout} className="text-xs text-muted-foreground hover:text-foreground">
                Default
              </Button>
              <Button variant="outline" size="sm" onClick={onCancelEditing} className="gap-1.5 text-xs border-border/80 hover:bg-accent cursor-pointer">
                <X size={14} /> Cancel
              </Button>
              <Button size="sm" onClick={onSaveLayout} disabled={isSaving} className="gap-1.5 text-xs shadow-sm cursor-pointer">
                <Check size={14} /> {isSaving ? "Saving..." : "Save"}
              </Button>
            </div>
          ) : (
            <Button
              variant="outline"
              size="icon"
              onClick={onStartEditing}
              className="hidden lg:inline-flex rounded-full border-border bg-accent/30 hover:bg-accent hover:text-primary transition-colors cursor-pointer shrink-0"
              title="Customize Dashboard"
              aria-label="Customize Dashboard"
            >
              <Edit2 size={16} />
            </Button>
          )}

          {/* While editing on desktop, search/notifications/profile hide — the
              edit header only needs Default/Cancel/Save. Phones keep the normal
              header: the customize sheet owns editing there. */}
          <div className={`items-center gap-0.5 sm:gap-2 ${isEditing ? "hidden md:flex" : "flex"}`}>
            <div className="hidden sm:block">
              <PrivacyToggle />
            </div>
            <GlobalSearch />
            <NotificationDropdown transactions={transactions} goals={goals} />
            <ProfileDropdown user={user} />
          </div>
        </div>
    </CompactHeader>
  );
}

/** Desktop top-navigation header (hero). Rendered inside the dashboard scroll
 *  area only when the desktop placement is "top"; mobile/tablet never see it. */
export function DashboardTopHeader({
  selectedPeriod,
  onPeriodChange,
  cycleConfig,
  isEditing,
  isSaving,
  onStartEditing,
  onCancelEditing,
  onResetLayout,
  onSaveLayout,
}: DashboardHeaderProps) {
  return (
    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6 md:mb-8 shrink-0">
      <div>
        <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight text-foreground">Overview</h1>
        <p className="text-sm text-muted-foreground mt-1">Real-time financial intelligence and portfolio health</p>
      </div>
      <div className="flex items-center gap-2.5 flex-wrap sm:flex-nowrap">
        <DashboardDateFilter 
          selectedPeriod={selectedPeriod} 
          onPeriodChange={onPeriodChange} 
          cycleConfig={cycleConfig}
        />
        {isEditing ? (
          // Desktop-only: phones drive editing from the customize sheet
          <div className="hidden md:flex items-center gap-1.5">
            <Button variant="ghost" size="sm" onClick={onResetLayout} className="text-xs text-muted-foreground hover:text-foreground">
              Default
            </Button>
            <Button variant="outline" size="sm" onClick={onCancelEditing} className="gap-1.5 text-xs border-border/80 hover:bg-accent cursor-pointer">
              <X size={14} /> Cancel
            </Button>
            <Button size="sm" onClick={onSaveLayout} disabled={isSaving} className="gap-1.5 text-xs shadow-sm cursor-pointer">
              <Check size={14} /> {isSaving ? "Saving..." : "Save"}
            </Button>
          </div>
        ) : (
          <Button 
            variant="outline" 
            size="sm" 
            onClick={onStartEditing} 
            className="rounded-lg gap-2 border-border/80 hover:bg-accent hover:text-primary transition-colors cursor-pointer"
            title="Customize Dashboard"
          >
            <Edit2 size={14} />
            <span className="hidden sm:inline">Customize</span>
          </Button>
        )}
      </div>
    </div>
  );
}
