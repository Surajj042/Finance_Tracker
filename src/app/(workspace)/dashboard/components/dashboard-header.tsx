"use client";

import React from "react";
import Image from "next/image";
import { Check, Edit2, Wallet, X } from "lucide-react";
import { DashboardDateFilter, type PeriodFilter } from "@/components/dashboard/DashboardDateFilter";
import { CompactHeader } from "@/components/layout/compact-header";
import { GlobalSearch } from "@/components/layout/global-search";
import { PrivacyToggle } from "@/components/layout/privacy-toggle";
import { ProfileDropdown } from "@/components/layout/ProfileDropdown";
import { NotificationDropdown } from "@/components/notifications/NotificationDropdown";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import type { BudgetCycleConfig } from "@/lib/budget-cycle";

interface DashboardHeaderProps {
  navPlacement: "side" | "top";
  selectedPeriod: PeriodFilter;
  onPeriodChange: (period: PeriodFilter) => void;
  cycleConfig?: Partial<BudgetCycleConfig> | null;
  accounts?: any[];
  selectedAccountFilter?: string;
  onAccountFilterChange?: (scope: string) => void;
  isEditing: boolean;
  isSaving?: boolean;
  onStartEditing: () => void;
  onSaveEditing: () => void;
  onCancelEditing: () => void;
  transactions: any[];
  goals: any[];
  user: any;
}

function AccountScopeSelect({
  accounts = [],
  value = "all",
  onChange,
  className,
}: {
  accounts?: any[];
  value?: string;
  onChange?: (scope: string) => void;
  className?: string;
}) {
  const activeAccounts = accounts.filter((a) => !a.isArchived);
  if (!onChange || activeAccounts.length === 0) return null;

  return (
    <Select
      value={value}
      onValueChange={(next) => {
        if (next) onChange(next);
      }}
    >
      <SelectTrigger
        size="sm"
        aria-label="Account scope filter"
        className={className}
      >
        <Wallet size={13} className="text-muted-foreground shrink-0" />
        <SelectValue className="text-xs" />
      </SelectTrigger>
      <SelectContent>
        <SelectItem value="all">All Accounts</SelectItem>
        <SelectItem value="checking">Bank &amp; Cash</SelectItem>
        <SelectItem value="credit">Credit &amp; Loans</SelectItem>
        {activeAccounts.map((acc) => (
          <SelectItem key={acc.id} value={`account:${acc.id}`}>
            {acc.name}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

export function DashboardHeader({
  navPlacement,
  selectedPeriod,
  onPeriodChange,
  cycleConfig,
  accounts,
  selectedAccountFilter,
  onAccountFilterChange,
  isEditing,
  isSaving = false,
  onStartEditing,
  onSaveEditing,
  onCancelEditing,
  transactions,
  goals,
  user,
}: DashboardHeaderProps) {
  return (
    <CompactHeader
      placement={navPlacement}
      className="h-16 border-b border-border px-3 sm:px-4 md:px-8 flex items-center justify-between max-lg:bg-background max-lg:backdrop-blur-none bg-background/80 backdrop-blur-md z-20 sticky top-0 shrink-0"
    >
      <div className="flex items-center gap-1.5 sm:gap-3 min-w-0">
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
        {!isEditing && (
          <AccountScopeSelect
            accounts={accounts}
            value={selectedAccountFilter}
            onChange={onAccountFilterChange}
            className="hidden sm:flex w-auto max-w-[175px] h-8 rounded-lg text-xs"
          />
        )}
      </div>

      <div className="flex items-center gap-1 sm:gap-2 shrink-0">
        {isEditing ? (
          <>
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={isSaving}
              onClick={onCancelEditing}
              aria-label="Cancel editing dashboard"
              className="gap-1.5 rounded-lg text-xs cursor-pointer shrink-0"
            >
              <X size={14} />
              <span>Cancel</span>
            </Button>
            <Button
              type="button"
              variant="default"
              size="sm"
              disabled={isSaving}
              onClick={onSaveEditing}
              aria-label={isSaving ? "Saving dashboard layout" : "Done editing dashboard"}
              className="gap-1.5 rounded-lg text-xs cursor-pointer shrink-0"
            >
              {isSaving ? (
                <span>Saving…</span>
              ) : (
                <>
                  <Check size={14} />
                  <span>Done</span>
                </>
              )}
            </Button>
          </>
        ) : (
          <>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={onStartEditing}
              aria-label="Edit dashboard"
              className="gap-1.5 rounded-lg text-xs cursor-pointer shrink-0"
            >
              <Edit2 size={14} />
              <span className="hidden sm:inline">Edit</span>
            </Button>

            <div className="flex items-center gap-1.5 sm:gap-2">
              <div className="hidden sm:block">
                <PrivacyToggle />
              </div>
              <GlobalSearch />
              <NotificationDropdown transactions={transactions} goals={goals} />
              <ProfileDropdown user={user} />
            </div>
          </>
        )}
      </div>
    </CompactHeader>
  );
}

export function DashboardTopHeader({
  selectedPeriod,
  onPeriodChange,
  cycleConfig,
  accounts,
  selectedAccountFilter,
  onAccountFilterChange,
  isEditing,
  isSaving = false,
  onStartEditing,
  onSaveEditing,
  onCancelEditing,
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
        {!isEditing && (
          <AccountScopeSelect
            accounts={accounts}
            value={selectedAccountFilter}
            onChange={onAccountFilterChange}
            className="w-auto max-w-[185px] h-8 rounded-lg text-xs"
          />
        )}
        {isEditing ? (
          <>
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={isSaving}
              onClick={onCancelEditing}
              aria-label="Cancel editing dashboard"
              className="rounded-lg gap-1.5 cursor-pointer"
            >
              <X size={14} />
              <span>Cancel</span>
            </Button>
            <Button
              type="button"
              variant="default"
              size="sm"
              disabled={isSaving}
              onClick={onSaveEditing}
              aria-label={isSaving ? "Saving dashboard layout" : "Done editing dashboard"}
              className="rounded-lg gap-2 cursor-pointer"
            >
              {isSaving ? (
                <span>Saving…</span>
              ) : (
                <>
                  <Check size={14} />
                  <span>Done Editing</span>
                </>
              )}
            </Button>
          </>
        ) : (
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={onStartEditing}
            aria-label="Edit dashboard"
            className="rounded-lg gap-2 cursor-pointer"
          >
            <Edit2 size={14} />
            <span>Edit Dashboard</span>
          </Button>
        )}
      </div>
    </div>
  );
}
