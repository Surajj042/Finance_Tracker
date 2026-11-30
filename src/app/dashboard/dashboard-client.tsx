"use client";

import React, { useState, useMemo, useEffect } from "react";
import Image from "next/image";
import { Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { PeriodFilter, createCyclePeriod } from "@/components/dashboard/DashboardDateFilter";
import { CycleProgressCard } from "@/components/dashboard/CycleProgressCard";
import { usePreferences } from "@/components/providers/preferences-provider";
import {
  getCurrentCycle,
  isDateInCycle,
  normalizeBudgetCycleConfig,
  toLocalDateString,
} from "@/lib/budget-cycle";
import {
  DndContext,
  closestCenter,
  KeyboardSensor,
  PointerSensor,
  TouchSensor,
  useSensor,
  useSensors,
  DragEndEvent
} from "@dnd-kit/core";
import { 
  arrayMove, 
  SortableContext, 
  sortableKeyboardCoordinates,
  rectSortingStrategy
} from "@dnd-kit/sortable";
import { WidgetConfig, DEFAULT_LAYOUT, DEFAULT_LAYOUT_MOBILE, DashboardLayout } from "@/components/dashboard/types";
import { WidgetWrapper } from "@/components/dashboard/WidgetWrapper";
import { 
  CashFlowWidget, 
  CategorySpendingWidget, 
  GoalsWidget, 
  RecentTransactionsWidget, 
  SummaryWidget, 
  BarChartWidget, 
  PieChartWidget, 
  DonutChartWidget, 
  KpiCardsWidget,
  SingleKpiWidget,
  TextWidget,
  GoalCardWidget,
  NetWorthWidget,
  SavingsRateWidget,
  CategoryBreakdownBarsWidget,
  IncomeVsExpenseWidget,
  InsightsWidget,
  DividerWidget,
  SectionHeaderWidget,
  QuickLinksWidget,
  MilestoneCountdownWidget,
  NepseTickerWidget,
  PortfolioHoldingsWidget
} from "@/components/dashboard/widgets";
import { saveDashboardLayout } from "./layout-actions";
import { toast } from "sonner";
import { useNavPlacement } from "@/components/layout/nav-shell";
import { DashboardHeader } from "./components/dashboard-header";
import { MobileCustomizeSheet } from "./components/mobile-customize-sheet";
import { WidgetLibraryDialog } from "./components/widget-library-dialog";
import { WidgetConfigDialog } from "./components/widget-config-dialog";
import { AnomalyAlertsCard } from "@/components/dashboard/anomaly-alerts-card";
import { QuickAddBar } from "@/components/transactions/quick-add-bar";
import { PresetStrip } from "@/components/presets/preset-strip";
import { IouRemindersCard } from "@/components/ious/iou-reminders-card";

export default function DashboardClient({ 
  accounts, 
  categories, 
  transactions, 
  goals = [], 
  user, 
  profile, 
  initialLayout, 
  nepseMarket = null, 
  holdings = [], 
  aggregates = null, 
  budgets = [],
  ious = [],
  anomalies = [],
  dismissedSuggestions = [],
  initialEditMode = false,
}: any) {
  const { navPlacement } = useNavPlacement();
  const prefs = usePreferences();
  const effectiveBudgetCycle = useMemo(
    () =>
      normalizeBudgetCycleConfig(
        (profile?.preferences as Record<string, any>)?.budgetCycle ?? prefs?.budgetCycle
      ),
    [profile?.preferences, prefs?.budgetCycle]
  );
  const isCustomCycle =
    effectiveBudgetCycle.cycleStartDay !== 1 || effectiveBudgetCycle.shiftWeekendToFriday;

  // Which layout bucket saves apply to. Uses the same UA signal as the
  // server-side render (getDashboardDevice) so a save always lands in the
  // bucket that device reads back — not the viewport width.
  const currentDevice = (): "desktop" | "mobile" =>
    typeof window !== "undefined" && /Mobi|Android|iPhone/i.test(navigator.userAgent)
      ? "mobile"
      : "desktop";

  // Phones edit through the customize sheet, so the header keeps its normal
  // appearance (pencil/search/bell/avatar) while the sheet is open.
  const [isMobileViewport, setIsMobileViewport] = useState(false);
  useEffect(() => {
    const mq = window.matchMedia("(max-width: 767px)");
    const update = () => setIsMobileViewport(mq.matches);
    update();
    mq.addEventListener("change", update);
    return () => mq.removeEventListener("change", update);
  }, []);
  const [isEditing, setIsEditing] = useState(Boolean(initialEditMode));
  const [layout, setLayout] = useState<DashboardLayout>(initialLayout || DEFAULT_LAYOUT);
  const [lastSavedLayout, setLastSavedLayout] = useState<DashboardLayout>(initialLayout || DEFAULT_LAYOUT);
  const [isSaving, setIsSaving] = useState(false);
  const [isWidgetLibraryOpen, setIsWidgetLibraryOpen] = useState(false);
  const [isMobileCustomizeOpen, setIsMobileCustomizeOpen] = useState(false);
  const [configWidget, setConfigWidget] = useState<WidgetConfig | null>(null);

  useEffect(() => {
    if (!initialEditMode || typeof window === "undefined") return;
    if (!window.matchMedia("(max-width: 767px)").matches) return;
    const rafId = window.requestAnimationFrame(() => setIsMobileCustomizeOpen(true));
    return () => window.cancelAnimationFrame(rafId);
  }, [initialEditMode]);

  // Header shows the normal (non-edit) appearance on phones — the customize
  // sheet owns editing there; tablets/desktops use the inline edit header.
  const headerIsEditing = isEditing && !isMobileViewport;

  const userAccountFilter =
    (profile?.preferences as Record<string, any>)?.defaultAccountFilter ??
    prefs?.preferences?.defaultAccountFilter ??
    'all';
  const filteredAccounts = useMemo(() => {
    if (!accounts || accounts.length === 0) return [];
    if (userAccountFilter === 'checking') {
      return accounts.filter((a: any) => {
        const t = a.type?.toLowerCase() || '';
        return t.includes('bank') || t.includes('check') || t.includes('deposit') || t.includes('saving') || t === 'cash';
      });
    }
    if (userAccountFilter === 'credit') {
      return accounts.filter((a: any) => {
        const t = a.type?.toLowerCase() || '';
        return t.includes('credit') || t.includes('loan') || t.includes('liab');
      });
    }
    return accounts;
  }, [accounts, userAccountFilter]);

  const filteredAccountIds = useMemo(
    () => new Set(filteredAccounts.map((a: any) => a.id)),
    [filteredAccounts]
  );

  const accountScopedTransactions = useMemo(() => {
    if (!transactions || transactions.length === 0) return [];
    if (userAccountFilter === 'all') return transactions;
    return transactions.filter((t: any) => filteredAccountIds.has(t.accountId));
  }, [transactions, userAccountFilter, filteredAccountIds]);

  const scopedAggregates = userAccountFilter === 'all' ? aggregates : null;

  const cycleSignature = `${effectiveBudgetCycle.cycleStartDay}:${effectiveBudgetCycle.shiftWeekendToFriday}`;
  const defaultPeriod = useMemo<PeriodFilter>(() => {
    const defaultRange =
      (profile?.preferences as Record<string, any>)?.defaultDateRange ??
      prefs?.preferences?.defaultDateRange ??
      'this-month';
    const currentCycle = getCurrentCycle(effectiveBudgetCycle);

    if (defaultRange === 'last-30-days') {
      return {
        type: 'last30days',
        year: currentCycle.anchorYear,
        month: currentCycle.anchorMonth,
        label: 'Last 30 Days'
      };
    }
    if (defaultRange === 'this-year') {
      const now = new Date();
      return {
        type: 'ytd',
        year: now.getFullYear(),
        month: now.getMonth(),
        label: `YTD ${now.getFullYear()}`
      };
    }

    return createCyclePeriod(currentCycle, "cycle", effectiveBudgetCycle);
  }, [profile?.preferences, prefs?.preferences?.defaultDateRange, effectiveBudgetCycle]);

  const [manualSelection, setManualSelection] = useState<{
    signature: string;
    period: PeriodFilter;
  } | null>(null);

  const selectedPeriod =
    manualSelection && manualSelection.signature === cycleSignature
      ? manualSelection.period
      : defaultPeriod;

  const setSelectedPeriod = (period: PeriodFilter) => {
    setManualSelection({ signature: cycleSignature, period });
  };

  const filteredTransactions = useMemo(() => {
    if (!accountScopedTransactions || accountScopedTransactions.length === 0) return [];
    if (selectedPeriod.type === "all") return accountScopedTransactions;
    if (selectedPeriod.type === "cycle" || selectedPeriod.type === "month") {
      if (selectedPeriod.start && selectedPeriod.end) {
        const range = { start: selectedPeriod.start, end: selectedPeriod.end };
        return accountScopedTransactions.filter((t: any) => isDateInCycle(t.date, range));
      }
      return accountScopedTransactions.filter((t: any) => {
        const d = new Date(t.date);
        return d.getFullYear() === selectedPeriod.year && d.getMonth() === selectedPeriod.month;
      });
    }
    if (selectedPeriod.type === "last30days") {
      const thirtyDaysAgo = new Date();
      thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);
      const cutoff = toLocalDateString(thirtyDaysAgo);
      return accountScopedTransactions.filter((t: any) => {
        try {
          return toLocalDateString(t.date) >= cutoff;
        } catch {
          return false;
        }
      });
    }
    if (selectedPeriod.type === "ytd") {
      const ytdPrefix = `${selectedPeriod.year}-`;
      return accountScopedTransactions.filter((t: any) => {
        try {
          return toLocalDateString(t.date).startsWith(ytdPrefix);
        } catch {
          return false;
        }
      });
    }
    return accountScopedTransactions;
  }, [accountScopedTransactions, selectedPeriod]);

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 5 } }),
    // Long-press to drag on touch devices so page scrolling keeps working
    useSensor(TouchSensor, { activationConstraint: { delay: 250, tolerance: 8 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates })
  );

  const handleDragEnd = (event: DragEndEvent) => {
    const { active, over } = event;
    if (over && active.id !== over.id) {
      setLayout((prev) => {
        const oldIndex = prev.widgets.findIndex(w => w.id === active.id);
        const newIndex = prev.widgets.findIndex(w => w.id === over.id);
        return { widgets: arrayMove(prev.widgets, oldIndex, newIndex) };
      });
    }
  };

  const startEditing = () => {
    setLastSavedLayout(layout);
    setIsEditing(true);
  };

  // Phones use the touch-friendly customize sheet; md+ keeps drag-to-edit.
  const startCustomize = () => {
    startEditing();
    if (typeof window !== "undefined" && window.matchMedia("(max-width: 767px)").matches) {
      setIsMobileCustomizeOpen(true);
    }
  };

  const reorderWidget = (from: number, to: number) => {
    setLayout(prev => {
      if (from === to || from < 0 || to < 0 || from >= prev.widgets.length || to >= prev.widgets.length) return prev;
      return { widgets: arrayMove(prev.widgets, from, to) };
    });
  };

  const cleanEditUrl = () => {
    if (typeof window !== "undefined" && window.location.search.includes("edit=")) {
      window.history.replaceState(null, "", window.location.pathname);
    }
  };

  const cancelEditing = () => {
    setLayout(lastSavedLayout);
    setIsEditing(false);
    cleanEditUrl();
  };

  const resetLayout = () => {
    setLayout(currentDevice() === "mobile" ? DEFAULT_LAYOUT_MOBILE : DEFAULT_LAYOUT);
    toast.info("Reset to the default layout. Click Save to keep or Cancel to undo.");
  };

  const saveLayout = async () => {
    setIsSaving(true);
    try {
      await saveDashboardLayout(layout, currentDevice());
      setLastSavedLayout(layout);
      toast.success("Dashboard layout saved");
      setIsEditing(false);
      cleanEditUrl();
    } catch {
      toast.error("Failed to save layout");
    } finally {
      setIsSaving(false);
    }
  };

  const removeWidget = (id: string) => {
    setLayout(prev => ({ widgets: prev.widgets.filter(w => w.id !== id) }));
  };

  const duplicateWidget = (widget: WidgetConfig) => {
    setLayout(prev => ({ 
      widgets: [...prev.widgets, { ...widget, id: `${widget.type}-${Date.now()}` }] 
    }));
  };

  const addWidget = (type: WidgetConfig['type'], size: WidgetConfig['size'], title: string, settings?: Record<string, any>) => {
    const newWidget: WidgetConfig = {
      id: `${type}-${Date.now()}`,
      type,
      size,
      title,
      settings: settings || {}
    };
    setLayout(prev => ({
      widgets: [...prev.widgets, newWidget]
    }));
    setIsWidgetLibraryOpen(false);
    // On phones, return to the customize sheet so the user can keep arranging
    // and save — the desktop-style edit banner isn't the mobile editor.
    if (typeof window !== "undefined" && window.matchMedia("(max-width: 767px)").matches) {
      setIsMobileCustomizeOpen(true);
    }
  };

  const updateWidgetConfig = (id: string, updates: Partial<WidgetConfig>) => {
    setLayout(prev => ({
      widgets: prev.widgets.map(w => w.id === id ? { ...w, ...updates } : w)
    }));
    setConfigWidget(null);
  };

  const handleResize = (id: string, size: WidgetConfig['size']) => {
    setLayout(prev => ({
      widgets: prev.widgets.map(w => w.id === id ? { ...w, size } : w)
    }));
  };

  const handleHeightChange = (id: string, height: number) => {
    setLayout(prev => ({
      widgets: prev.widgets.map(w => w.id === id ? { ...w, height } : w)
    }));
  };

  const renderWidget = (widget: WidgetConfig) => {
    switch (widget.type) {
      case 'kpi-cards': return <KpiCardsWidget widget={widget} accounts={filteredAccounts} transactions={filteredTransactions} allTransactions={accountScopedTransactions} selectedPeriod={selectedPeriod} aggregates={scopedAggregates} isEditing={isEditing} />;
      case 'kpi-balance': return <SingleKpiWidget type="balance" widget={widget} accounts={filteredAccounts} transactions={filteredTransactions} allTransactions={accountScopedTransactions} selectedPeriod={selectedPeriod} aggregates={scopedAggregates} isEditing={isEditing} />;
      case 'kpi-spending': return <SingleKpiWidget type="spending" widget={widget} accounts={filteredAccounts} transactions={filteredTransactions} allTransactions={accountScopedTransactions} selectedPeriod={selectedPeriod} aggregates={scopedAggregates} isEditing={isEditing} />;
      case 'kpi-income': return <SingleKpiWidget type="income" widget={widget} accounts={filteredAccounts} transactions={filteredTransactions} allTransactions={accountScopedTransactions} selectedPeriod={selectedPeriod} aggregates={scopedAggregates} isEditing={isEditing} />;
      case 'single-kpi': return <SingleKpiWidget type={(widget.settings?.metric as any) || "balance"} widget={widget} accounts={filteredAccounts} transactions={filteredTransactions} allTransactions={accountScopedTransactions} selectedPeriod={selectedPeriod} aggregates={scopedAggregates} isEditing={isEditing} />;
      case 'text': return <TextWidget widget={widget} isEditing={isEditing} onEdit={() => setConfigWidget(widget)} />;
      case 'summary': return <SummaryWidget widget={widget} accounts={filteredAccounts} transactions={filteredTransactions} />;
      case 'cash-flow': return <CashFlowWidget widget={widget} transactions={accountScopedTransactions} aggregates={scopedAggregates} budgetCycle={effectiveBudgetCycle} />;
      case 'category-spending': return <CategorySpendingWidget widget={widget} transactions={filteredTransactions} categories={categories} />;
      case 'recent-transactions': return <RecentTransactionsWidget widget={widget} transactions={filteredTransactions} categories={categories} />;
      case 'active-goals': return <GoalsWidget widget={widget} goals={goals} />;
      case 'bar-chart': return <BarChartWidget widget={widget} transactions={filteredTransactions} />;
      case 'pie-chart': return <PieChartWidget widget={widget} transactions={filteredTransactions} categories={categories} />;
      case 'donut-chart': return <DonutChartWidget widget={widget} transactions={filteredTransactions} categories={categories} />;
      case 'goal-card': return <GoalCardWidget widget={widget} goals={goals} categories={categories} />;
      case 'net-worth': return <NetWorthWidget widget={widget} accounts={filteredAccounts} transactions={accountScopedTransactions} aggregates={scopedAggregates} budgetCycle={effectiveBudgetCycle} />;
      case 'savings-rate': return <SavingsRateWidget widget={widget} transactions={accountScopedTransactions} aggregates={scopedAggregates} budgetCycle={effectiveBudgetCycle} />;
      case 'category-breakdown-bars': return <CategoryBreakdownBarsWidget widget={widget} transactions={filteredTransactions} categories={categories} />;
      case 'income-vs-expenses': return <IncomeVsExpenseWidget widget={widget} transactions={accountScopedTransactions} aggregates={scopedAggregates} budgetCycle={effectiveBudgetCycle} />;
      case 'insights': return <InsightsWidget widget={widget} transactions={filteredTransactions} categories={categories} />;
      case 'divider': return <DividerWidget widget={widget} isEditing={isEditing} />;
      case 'section-header': return <SectionHeaderWidget widget={widget} />;
      case 'quick-links': return <QuickLinksWidget />;
      case 'quick-add':
        return (
          <QuickAddBar
            accounts={accounts || []}
            categories={categories || []}
            transactions={transactions || []}
            className="mb-0"
          />
        );
      case 'one-tap-presets':
        return (
          <PresetStrip
            accounts={accounts || []}
            categories={categories || []}
            transactions={transactions || []}
            dismissedSuggestions={dismissedSuggestions}
            className="mb-0"
          />
        );
      case 'cycle-progress':
        return (
          <CycleProgressCard
            transactions={transactions || []}
            budgets={budgets || []}
            aggregates={aggregates}
            selectedPeriod={selectedPeriod}
            className="mb-0 sm:mb-0"
          />
        );
      case 'milestone-countdown': return <MilestoneCountdownWidget widget={widget} budgetCycle={effectiveBudgetCycle} />;
      case 'nepse-ticker': return <NepseTickerWidget widget={widget} marketData={nepseMarket} />;
      case 'portfolio-top-holdings':
      case 'portfolio-holdings': return <PortfolioHoldingsWidget widget={widget} holdings={holdings} marketData={nepseMarket} />;
      default: return null;
    }
  };

  return (
    <>
      {navPlacement !== 'top' && (
        <DashboardHeader
          navPlacement={navPlacement}
          selectedPeriod={selectedPeriod}
          onPeriodChange={setSelectedPeriod}
          cycleConfig={effectiveBudgetCycle}
          isEditing={headerIsEditing}
          isSaving={isSaving}
          onStartEditing={startCustomize}
          onCancelEditing={cancelEditing}
          onResetLayout={resetLayout}
          onSaveLayout={saveLayout}
          transactions={transactions}
          goals={goals}
          user={user}
        />
      )}

      <div className="flex-1 overflow-y-auto w-full relative z-0">
        <div className="px-4 sm:px-6 lg:px-8 py-6 md:py-8 pb-28 md:pb-12 max-w-7xl 2xl:max-w-[1600px] mx-auto w-full">
          {navPlacement === 'top' && (
            <DashboardHeader
              navPlacement={navPlacement}
              selectedPeriod={selectedPeriod}
              onPeriodChange={setSelectedPeriod}
              cycleConfig={effectiveBudgetCycle}
              isEditing={headerIsEditing}
              isSaving={isSaving}
              onStartEditing={startCustomize}
              onCancelEditing={cancelEditing}
              onResetLayout={resetLayout}
              onSaveLayout={saveLayout}
              transactions={transactions}
              goals={goals}
              user={user}
            />
          )}

          {/* Background accent */}
          <div className="absolute top-0 right-0 w-full max-w-2xl h-[600px] opacity-[0.03] dark:opacity-10 pointer-events-none -z-10 [mask-image:radial-gradient(ellipse_at_top_right,black_0%,transparent_70%)]">
            <Image src="/images/dashboard/dashboard-accent.jpg" alt="" fill sizes="(max-width: 768px) 100vw, 672px" className="object-cover object-right-top" priority />
          </div>

          {filteredTransactions.length === 0 && transactions?.length > 0 && (
            <div className="mb-6 flex items-center justify-between p-3.5 rounded-xl border border-border bg-accent/20 text-xs text-muted-foreground animate-in fade-in duration-200">
              <span>No transactions recorded for <strong>{selectedPeriod.label}</strong>.</span>
              <button 
                type="button" 
                onClick={() => setSelectedPeriod(createCyclePeriod(getCurrentCycle(effectiveBudgetCycle), "cycle", effectiveBudgetCycle))} 
                className="text-primary hover:underline font-medium cursor-pointer"
              >
                Reset to current {isCustomCycle ? "cycle" : "month"}
              </button>
            </div>
          )}

          {!isEditing && ious?.length > 0 && (
            <div className="mb-6">
              <IouRemindersCard initialIous={ious} accounts={accounts || []} />
            </div>
          )}

          {anomalies?.length > 0 && <AnomalyAlertsCard anomalies={anomalies} />}

          {isEditing && (
            <div className="mb-6 flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-accent/40 p-4 rounded-xl border border-border border-dashed animate-in fade-in duration-200">
              <div>
                <h2 className="font-medium text-sm text-foreground">Edit Mode Active</h2>
                <p className="text-xs text-muted-foreground">
                  Drag cards by the header (⠿ grip) to reorder — use the ⤢ handle in a card&apos;s
                  bottom-right corner to resize. This layout saves for{" "}
                  <span className="text-foreground font-medium">desktop only</span>; your phone
                  keeps its own.
                </p>
              </div>
              <div className="flex items-center gap-2">
                <Button size="sm" variant="secondary" onClick={() => setIsWidgetLibraryOpen(true)} className="gap-1.5 cursor-pointer">
                  <Plus size={16} /> Add Widget
                </Button>
              </div>
            </div>
          )}

          <DndContext id="dashboard-dnd" sensors={sensors} collisionDetection={closestCenter} onDragEnd={handleDragEnd}>
            <SortableContext items={layout.widgets.map(w => w.id)} strategy={rectSortingStrategy}>
              {/* 2-col grid on phones (S compact widgets go half-width), 12-col on md+ */}
              <div className="grid grid-cols-2 md:grid-cols-12 gap-3 sm:gap-4 md:gap-6 lg:gap-8 auto-rows-auto">
                {layout.widgets.map((widget) => (
                  <WidgetWrapper 
                    key={widget.id} 
                    widget={widget} 
                    isEditing={isEditing}
                    onRemove={removeWidget}
                    onDuplicate={duplicateWidget}
                    onConfigure={setConfigWidget}
                    onResize={handleResize}
                    onHeightChange={handleHeightChange}
                  >
                    {renderWidget(widget)}
                  </WidgetWrapper>
                ))}
              </div>
            </SortableContext>
          </DndContext>
        </div>
      </div>

      <WidgetLibraryDialog
        open={isWidgetLibraryOpen}
        onOpenChange={setIsWidgetLibraryOpen}
        goals={goals}
        layout={layout}
        onAddWidget={addWidget}
      />

      <MobileCustomizeSheet
        open={isMobileCustomizeOpen}
        onOpenChange={setIsMobileCustomizeOpen}
        widgets={layout.widgets}
        onReorder={reorderWidget}
        onResize={handleResize}
        onRemove={removeWidget}
        onDuplicate={duplicateWidget}
        onConfigure={(w) => setConfigWidget(w)}
        onAddWidget={() => {
          setIsMobileCustomizeOpen(false);
          setIsWidgetLibraryOpen(true);
        }}
        onReset={resetLayout}
        onDone={async () => {
          setIsMobileCustomizeOpen(false);
          await saveLayout();
        }}
        onCancel={() => {
          setIsMobileCustomizeOpen(false);
          cancelEditing();
        }}
        isSaving={isSaving}
      />

      <WidgetConfigDialog
        widget={configWidget}
        goals={goals}
        onClose={() => {
          setConfigWidget(null);
          // Return to the mobile customize sheet after configuring
          if (typeof window !== "undefined" && window.matchMedia("(max-width: 767px)").matches) {
            setIsMobileCustomizeOpen(true);
          }
        }}
        onSave={updateWidgetConfig}
      />
    </>
  );
}
