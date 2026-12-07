"use client";

import { CompactHeader } from "@/components/layout/compact-header";

import React, { useMemo, useState, useTransition } from "react";
import Link from "next/link";
import { motion } from "framer-motion";
import Image from "next/image";
import { toast } from "sonner";
import { 
  Plus, Coffee, ShoppingBag, Settings2,
  Zap, Car, Film, Smartphone, Shield, Plane, Tag
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { CurrencyInput } from "@/components/ui/currency-input";
import { ProfileDropdown } from "@/components/layout/ProfileDropdown";
import { NotificationDropdown } from "@/components/notifications/NotificationDropdown";
import { GlobalSearch } from "@/components/layout/global-search";
import { PrivacyToggle } from "@/components/layout/privacy-toggle";
import { Money } from "@/components/ui/money";
import { PartialLoadBanner } from "@/components/ui/partial-load-banner";
import { useNavPlacement } from "@/components/layout/nav-shell";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { saveBudget, deleteBudget, getBudgetsForCycle } from "../actions";
import { usePreferences } from "@/components/providers/preferences-provider";
import {
  DashboardDateFilter,
  PeriodFilter,
  createCyclePeriod,
} from "@/components/dashboard/DashboardDateFilter";
import {
  CyclePaceBar,
  computeCyclePace,
  resolveCycleFromPeriod,
} from "@/components/dashboard/CycleProgressCard";
import {
  BudgetCycleConfig,
  DEFAULT_BUDGET_CYCLE,
  getCurrentCycle,
  getCycleProgress,
  normalizeBudgetCycleConfig,
} from "@/lib/budget-cycle";

const iconMap: Record<string, any> = {
  Coffee, ShoppingBag, Zap, Car, Film, Smartphone, Shield, Plane, Tag
};

export default function PlanningClient({ 
  budgets, 
  categories, 
  user,
  budgetCycle: propBudgetCycle,
  timezone,
  partialLoadErrors = [],
}: { 
  budgets: any[]; 
  categories: any[]; 
  user?: any; 
  budgetCycle?: Partial<BudgetCycleConfig> | null;
  timezone?: string;
  partialLoadErrors?: string[];
}) {
  const { navPlacement } = useNavPlacement();
  const prefs = usePreferences();
  const warningThreshold = prefs?.preferences?.budgetWarningThreshold || 80;
  const resolvedCycle = useMemo(
    () => normalizeBudgetCycleConfig(propBudgetCycle ?? prefs?.budgetCycle ?? DEFAULT_BUDGET_CYCLE),
    [propBudgetCycle, prefs?.budgetCycle]
  );
  const isCustomCycle =
    resolvedCycle.cycleStartDay !== 1 || resolvedCycle.shiftWeekendToFriday;

  const initialCycle = useMemo(
    () => getCurrentCycle(resolvedCycle, new Date(), timezone),
    [resolvedCycle, timezone]
  );
  const [selectedPeriod, setSelectedPeriod] = useState<PeriodFilter>(() =>
    createCyclePeriod(initialCycle)
  );
  const [fetchedCycle, setFetchedCycle] = useState<{
    key: string;
    rows: any[];
  } | null>(null);
  const [isLoadingCycle, setIsLoadingCycle] = useState(false);

  const isViewingCurrentCycle =
    selectedPeriod.start === initialCycle.start &&
    selectedPeriod.end === initialCycle.end;

  const selectedKey = `${selectedPeriod.start ?? ""}..${selectedPeriod.end ?? ""}`;
  const activeBudgets =
    !isViewingCurrentCycle && fetchedCycle?.key === selectedKey
      ? fetchedCycle.rows
      : budgets;

  const refreshActiveCycle = async (startDate: string, endDate: string) => {
    try {
      setIsLoadingCycle(true);
      const rows = await getBudgetsForCycle({ startDate, endDate });
      setFetchedCycle({ key: `${startDate}..${endDate}`, rows });
    } catch {
      toast.error("Failed to load cycle spending");
    } finally {
      setIsLoadingCycle(false);
    }
  };

  const handleCycleChange = async (nextPeriod: PeriodFilter) => {
    setSelectedPeriod(nextPeriod);
    if (!nextPeriod.start || !nextPeriod.end) return;
    if (nextPeriod.start === initialCycle.start && nextPeriod.end === initialCycle.end) {
      setFetchedCycle(null);
      return;
    }
    await refreshActiveCycle(nextPeriod.start, nextPeriod.end);
  };
  
  const [isBudgetOpen, setIsBudgetOpen] = useState(false);
  const [selectedBudget, setSelectedBudget] = useState<any>(null);
  const [isPending, startTransition] = useTransition();

  const totalBudgetCents = activeBudgets.reduce((acc, b) => acc + (b.amount || 0), 0);
  const totalSpentCents = activeBudgets.reduce((acc, b) => acc + (b.spent || 0), 0);
  const percentSpent = totalBudgetCents > 0 ? Math.round((totalSpentCents / totalBudgetCents) * 100) : 0;

  const activeCycle = useMemo(
    () => resolveCycleFromPeriod(selectedPeriod, resolvedCycle),
    [selectedPeriod, resolvedCycle]
  );
  const cycleProgress = useMemo(
    () => getCycleProgress(resolvedCycle, new Date(), activeCycle, timezone),
    [resolvedCycle, activeCycle, timezone]
  );
  const pace = useMemo(
    () =>
      computeCyclePace({
        spentCents: totalSpentCents,
        targetCents: totalBudgetCents,
        timeProgressPct: cycleProgress.timeProgressPct,
        daysLeft: cycleProgress.daysLeft,
        isCurrentCycle: cycleProgress.isCurrentCycle,
      }),
    [totalSpentCents, totalBudgetCents, cycleProgress]
  );
  const cycleStatusText = `${cycleProgress.daysLeft} ${cycleProgress.daysLeft === 1 ? "day" : "days"} left in cycle`;

  return (
    <>
      <CompactHeader placement={navPlacement} className={`h-16 border-b border-border px-4 md:px-8 flex items-center justify-between max-lg:bg-background max-lg:backdrop-blur-none bg-background/80 backdrop-blur-md z-10 shrink-0 ${navPlacement === 'top' ? 'lg:hidden' : ''}`}>
          <div className="flex items-center gap-2 sm:gap-4 min-w-0">
            <div className="hidden sm:block lg:hidden shrink-0">
              <Image src="/brand/icon.svg" alt="FinSpace Logo" width={32} height={32} className="rounded-full shadow-[0_0_15px_rgba(37,99,255,0.4)]" />
            </div>
            <DashboardDateFilter
              selectedPeriod={selectedPeriod}
              onPeriodChange={handleCycleChange}
              cycleConfig={resolvedCycle}
              showRangePresets={false}
            />
          </div>
          
          <div className="flex items-center gap-2 shrink-0">
            <GlobalSearch />
            <div className="hidden sm:block">
              <PrivacyToggle />
            </div>
            <NotificationDropdown />
            <ProfileDropdown user={user} />
          </div>
      </CompactHeader>

      <main className="flex-1 overflow-y-auto w-full">
        <div className="px-4 sm:px-6 lg:px-8 pt-6 md:pt-8 pb-[calc(7rem+env(safe-area-inset-bottom))] lg:pb-12 max-w-7xl 2xl:max-w-[1600px] mx-auto w-full">
          <PartialLoadBanner errors={partialLoadErrors} />
          <div className="flex flex-col md:flex-row justify-between items-start md:items-end gap-6 mb-8 shrink-0 border-b border-border pb-6">
            <div>
              <div className="flex flex-wrap items-center gap-3">
                <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight text-foreground">Budgets</h1>
                {navPlacement === 'top' && (
                  <DashboardDateFilter
                    selectedPeriod={selectedPeriod}
                    onPeriodChange={handleCycleChange}
                    cycleConfig={resolvedCycle}
                    showRangePresets={false}
                  />
                )}
              </div>
              <div className="flex items-center gap-2 mt-1">
                <p className="text-xs text-muted-foreground">
                  {isCustomCycle
                    ? `Cycle targets (${selectedPeriod.label}) • ${cycleStatusText}`
                    : `Manage monthly spending targets (${selectedPeriod.label}) • ${cycleStatusText}`}
                </p>
                <Link
                  href="/settings/financial-preferences"
                  title="Configure budget cycle dates"
                  aria-label="Configure budget cycle dates"
                  className="p-1 rounded-md text-muted-foreground hover:text-foreground hover:bg-accent transition-colors"
                >
                  <Settings2 size={13} />
                </Link>
              </div>
            </div>
            
            <div className="flex items-center w-full md:w-auto">
              <Button 
                onClick={() => { setSelectedBudget(null); setIsBudgetOpen(true); }} 
                className="w-full md:w-auto shadow-[0_0_15px_rgba(37,99,255,0.25)] hover:shadow-[0_0_20px_rgba(37,99,255,0.4)] transition-all bg-primary text-primary-foreground cursor-pointer"
              >
                <Plus size={16} className="mr-2" /> Create Budget
              </Button>
            </div>
          </div>

          <motion.div initial={{ opacity: 0, y: 15 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.6, ease: [0.22, 1, 0.36, 1] }}>
            <div className="flex flex-col xl:flex-row justify-between items-start xl:items-end mb-6 gap-8">
              <div className="min-w-0">
                <p className="text-xs font-medium text-muted-foreground uppercase tracking-widest mb-3">Overall Budget</p>
                <div className="flex flex-wrap items-end gap-x-2 gap-y-1 mb-2">
                  <h1 className="text-4xl sm:text-5xl md:text-6xl font-medium tracking-tighter font-numbers">
                    <Money cents={totalSpentCents} variant="display" />
                  </h1>
                  <span className="text-lg sm:text-2xl text-muted-foreground font-numbers mb-0.5 sm:mb-1.5">
                    / <Money cents={totalBudgetCents} />
                  </span>
                </div>
                <p className="text-sm text-foreground/80">
                  You have spent {percentSpent.toFixed(0)}% of your {isCustomCycle ? "cycle" : "monthly"} budget{isLoadingCycle ? " (updating…)" : ""}.
                </p>
              </div>
              
              <div className="flex w-full xl:w-auto gap-8 sm:gap-10 overflow-x-auto pb-4 xl:pb-0 hide-scrollbar">
                 <div className="min-w-[110px]">
                   <p className="text-xs text-muted-foreground uppercase tracking-widest mb-2">Spent</p>
                   <p className="text-3xl font-medium font-numbers"><Money cents={totalSpentCents} variant="display" /></p>
                 </div>
                 <div className="w-px bg-border shrink-0"></div>
                 <div className="min-w-[110px]">
                   <p className="text-xs text-muted-foreground uppercase tracking-widest mb-2">
                     {totalSpentCents > totalBudgetCents ? "Over Budget" : "Remaining"}
                   </p>
                   <p className={`text-3xl font-medium font-numbers ${totalSpentCents > totalBudgetCents ? "text-destructive" : "text-primary"}`}>
                     <Money cents={Math.abs(totalBudgetCents - totalSpentCents)} variant="display" />
                   </p>
                 </div>
                 {pace.safePerDayCents !== null && (
                   <>
                     <div className="w-px bg-border shrink-0"></div>
                     <div className="min-w-[120px]">
                       <p className="text-xs text-muted-foreground uppercase tracking-widest mb-2">Safe / day</p>
                       <p className="text-3xl font-medium font-numbers text-emerald-500">
                         <Money cents={pace.safePerDayCents} variant="display" />
                       </p>
                     </div>
                   </>
                 )}
              </div>
            </div>

            <div data-testid="budgets-cycle-pace" className="mb-10 rounded-xl border border-border/80 bg-card/50 px-4 py-3">
              <CyclePaceBar
                spendPct={pace.spendPct}
                timeProgressPct={cycleProgress.timeProgressPct}
                status={pace.status}
                showTodayMarker={cycleProgress.isCurrentCycle}
                safePerDayCents={pace.safePerDayCents}
              />
            </div>

            <div className="w-full h-px bg-border mb-8" />

            <div>
              <h3 className="text-lg font-medium mb-6">Categories</h3>
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-x-12 gap-y-8">
                {activeBudgets.map((budget, i) => {
                  const category = categories.find(c => c.id === budget.categoryId);
                  const bTotal = budget.amount / 100;
                  const bSpent = budget.spent / 100;
                  const percent = bTotal > 0 ? Math.min((bSpent / bTotal) * 100, 100) : 0;
                  const isWeekly = budget.period === 'weekly';
                  const isNearLimit = percent >= warningThreshold;
                  const isAheadOfPace =
                    !isWeekly &&
                    bTotal > 0 &&
                    cycleProgress.isCurrentCycle &&
                    percent > cycleProgress.timeProgressPct + 5;
                  const Icon = category?.icon && iconMap[category.icon] ? iconMap[category.icon] : Tag;
                  
                  return (
                    <motion.div 
                      initial={{ opacity: 0, y: 10 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ delay: i * 0.05, duration: 0.6 }}
                      key={budget.id} 
                      className="group cursor-pointer"
                      onClick={() => { setSelectedBudget(budget); setIsBudgetOpen(true); }}
                    >
                      <div className="flex justify-between items-center mb-3">
                        <div className="flex items-center gap-3">
                          <div className="w-8 h-8 rounded-full bg-accent flex items-center justify-center text-muted-foreground group-hover:text-primary group-hover:bg-primary/10 transition-colors">
                            <Icon size={14} />
                          </div>
                          <span className="font-medium text-sm">{category?.name || 'Unknown'}</span>
                          {isWeekly && (
                            <span className="text-[11px] font-medium px-2 py-0.5 rounded-full bg-accent text-muted-foreground">
                              Weekly (7d)
                            </span>
                          )}
                        </div>
                        <div className="text-right">
                          <span className="font-medium font-numbers"><Money cents={budget.spent} /></span>
                          <span className="text-xs text-muted-foreground font-numbers ml-1">/ <Money cents={budget.amount} /></span>
                        </div>
                      </div>
                      <div className="h-2 w-full bg-accent/50 rounded-full relative">
                        <div className="h-full w-full rounded-full overflow-hidden relative">
                          <motion.div 
                            initial={{ width: 0 }}
                            animate={{ width: `${percent}%` }}
                            transition={{ duration: 1.2, delay: i * 0.1 }}
                            className={`absolute top-0 left-0 h-full rounded-full ${isNearLimit ? 'bg-rose-500' : isAheadOfPace ? 'bg-amber-500' : 'bg-primary'}`} 
                          />
                        </div>
                        {cycleProgress.isCurrentCycle &&
                          cycleProgress.timeProgressPct > 0 &&
                          cycleProgress.timeProgressPct < 100 && (
                            <span
                              aria-hidden="true"
                              title={`Today (${cycleProgress.timeProgressPct}% of cycle elapsed)`}
                              className="absolute -top-0.5 -bottom-0.5 w-0.5 -translate-x-1/2 rounded-full bg-foreground/70 dark:bg-white/80 pointer-events-none"
                              style={{ left: `${cycleProgress.timeProgressPct}%` }}
                            />
                          )}
                      </div>
                    </motion.div>
                  );
                })}
                {activeBudgets.length === 0 && (
                  <div className="flex flex-col items-center justify-center text-center text-muted-foreground p-8 mt-12 bg-card/30 rounded-xl border border-border">
                    <Image src="/illustrations/empty-budgets.svg" alt="No budgets" width={160} height={160} className="mb-4 opacity-80" />
                    <p>No budgets found for this {isCustomCycle ? "cycle" : "month"}.</p>
                  </div>
                )}
              </div>
            </div>
          </motion.div>
        </div>
      </main>

      {/* Budget Sheet */}
      <Sheet open={isBudgetOpen} onOpenChange={setIsBudgetOpen}>
        <SheetContent variant="modal" className="bg-background border-border sm:max-w-md w-full p-0 flex flex-col">
          <div className="p-6 border-b border-border">
            <SheetHeader>
              <SheetTitle className="text-xl">{selectedBudget ? 'Edit Budget' : 'Create Budget'}</SheetTitle>
            </SheetHeader>
          </div>
          <form 
            key={selectedBudget?.id || "new"} 
            className="p-6 flex-1 overflow-y-auto" 
            action={(formData) => {
              startTransition(async () => {
                try {
                  if (selectedBudget) formData.append('id', selectedBudget.id);
                  await saveBudget(formData);
                  toast.success(selectedBudget ? "Budget updated successfully" : "Budget created successfully");
                  setIsBudgetOpen(false);
                } catch (err: any) {
                  console.error("Failed to save budget:", err);
                  toast.error(err?.message || "Failed to save budget");
                }
              });
            }}
          >
            <div className="space-y-6">
              <div className="space-y-2">
                <label className="text-sm font-medium">Category <span className="text-rose-500">*</span></label>
                <Select name="categoryId" defaultValue={selectedBudget?.categoryId || categories.filter(c => c.type === 'expense')[0]?.id} required>
                  <SelectTrigger><SelectValue placeholder="Select Category" /></SelectTrigger>
                  <SelectContent>
                    {categories.filter(c => c.type === 'expense').map(c => (
                      <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <label className="text-sm font-medium">Amount <span className="text-rose-500">*</span></label>
                <CurrencyInput name="amount" defaultValue={selectedBudget ? selectedBudget.amount / 100 : ''} required placeholder="0.00" />
              </div>
              <div className="space-y-2">
                <label className="text-sm font-medium">Period</label>
                <Select name="period" defaultValue={selectedBudget?.period || 'monthly'}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="monthly">Monthly</SelectItem>
                    <SelectItem value="weekly">Weekly</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>
            <div className="pt-6 mt-6 border-t border-border flex justify-between">
              {selectedBudget && (
                <Button 
                  type="button" 
                  variant="destructive" 
                  disabled={isPending}
                  className="cursor-pointer"
                  onClick={async () => {
                    try {
                      await deleteBudget(selectedBudget.id);
                      toast.success("Budget deleted successfully");
                      setIsBudgetOpen(false);
                    } catch (err: any) {
                      toast.error(err?.message || "Failed to delete budget");
                    }
                  }}
                >
                  Delete
                </Button>
              )}
              <div className="ml-auto flex gap-2">
                <Button type="button" variant="outline" onClick={() => setIsBudgetOpen(false)} className="cursor-pointer">Cancel</Button>
                <Button type="submit" disabled={isPending} className="cursor-pointer">
                  {isPending ? "Saving..." : (selectedBudget ? "Save Changes" : "Create Budget")}
                </Button>
              </div>
            </div>
          </form>
        </SheetContent>
      </Sheet>
    </>
  );
}
