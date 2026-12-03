"use client";

import React, { useState, useEffect, useMemo } from "react";
import Image from "next/image";
import { Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { createCyclePeriod } from "@/components/dashboard/DashboardDateFilter";
import { getCurrentCycle } from "@/lib/budget-cycle";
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
import { WidgetWrapper, getPromotedFullIds } from "@/components/dashboard/WidgetWrapper";
import { useDashboardData } from "./use-dashboard-data";
import { DashboardWidgetContent } from "./components/dashboard-widget-content";
import { saveDashboardLayout } from "./layout-actions";
import { toast } from "sonner";
import { useNavPlacement } from "@/components/layout/nav-shell";
import { DashboardHeader, DashboardTopHeader } from "./components/dashboard-header";
import { MobileCustomizeSheet } from "./components/mobile-customize-sheet";
import { WidgetLibraryDialog } from "./components/widget-library-dialog";
import { WidgetConfigDialog } from "./components/widget-config-dialog";
import { AnomalyAlertsCard } from "@/components/dashboard/anomaly-alerts-card";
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
  const {
    effectiveBudgetCycle,
    isCustomCycle,
    filteredAccounts,
    accountScopedTransactions,
    scopedAggregates,
    selectedPeriod,
    setSelectedPeriod,
    filteredTransactions,
  } = useDashboardData({ accounts, transactions, profile, aggregates });

  // Which layout bucket saves apply to. Uses the same UA signal as the
  // server-side render (getDashboardDevice) so a save always lands in the
  // bucket that device reads back — not the viewport width.
  const currentDevice = (): "desktop" | "mobile" =>
    typeof window !== "undefined" && /Mobi|Android|iPhone/i.test(navigator.userAgent)
      ? "mobile"
      : "desktop";

  // Phones & tablets (< lg) edit through the touch-friendly customize sheet,
  // keeping the top bar clean while the sheet is open.
  const [isMobileViewport, setIsMobileViewport] = useState(false);
  useEffect(() => {
    const mq = window.matchMedia("(max-width: 1023px)");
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
    if (!window.matchMedia("(max-width: 1023px)").matches) return;
    const rafId = window.requestAnimationFrame(() => setIsMobileCustomizeOpen(true));
    return () => window.cancelAnimationFrame(rafId);
  }, [initialEditMode]);

  // Desktop uses the inline edit header; phones & tablets use the customize sheet.
  const headerIsEditing = isEditing && !isMobileViewport;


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

  // Phones & tablets use the touch-friendly customize sheet; lg+ keeps drag-to-edit.
  const startCustomize = () => {
    startEditing();
    if (typeof window !== "undefined" && window.matchMedia("(max-width: 1023px)").matches) {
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
    // On phones & tablets, return to the customize sheet so the user can keep arranging
    // and save — the desktop-style edit banner isn't the compact editor.
    if (typeof window !== "undefined" && window.matchMedia("(max-width: 1023px)").matches) {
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

  const { promotePhone, promoteTablet } = useMemo(
    () => getPromotedFullIds(layout.widgets),
    [layout.widgets]
  );


  return (
    <>
      {/* Compact header is the only chrome on phones/tablets; desktop sidebar
          placement shows it too, while top placement hides it at lg+. */}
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

      <main className="flex-1 overflow-y-auto w-full relative z-0">
        <div className="px-4 sm:px-6 lg:px-8 pt-6 md:pt-8 pb-[calc(7rem+env(safe-area-inset-bottom))] lg:pb-12 max-w-7xl 2xl:max-w-[1600px] mx-auto w-full">
          {navPlacement === 'top' && (
            <div className="hidden lg:block">
              <DashboardTopHeader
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
            </div>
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

          {isEditing && !isMobileViewport && (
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
                    promotePhone={promotePhone.has(widget.id)}
                    promoteTablet={promoteTablet.has(widget.id)}
                    onRemove={removeWidget}
                    onDuplicate={duplicateWidget}
                    onConfigure={setConfigWidget}
                    onResize={handleResize}
                    onHeightChange={handleHeightChange}
                  >
                    <DashboardWidgetContent
                      widget={widget}
                      isEditing={isEditing}
                      accounts={accounts || []}
                      categories={categories || []}
                      transactions={transactions || []}
                      filteredAccounts={filteredAccounts}
                      filteredTransactions={filteredTransactions}
                      accountScopedTransactions={accountScopedTransactions}
                      scopedAggregates={scopedAggregates}
                      aggregates={aggregates}
                      selectedPeriod={selectedPeriod}
                      effectiveBudgetCycle={effectiveBudgetCycle}
                      goals={goals || []}
                      budgets={budgets || []}
                      holdings={holdings || []}
                      nepseMarket={nepseMarket}
                      dismissedSuggestions={dismissedSuggestions || []}
                      onConfigure={setConfigWidget}
                    />
                  </WidgetWrapper>
                ))}
              </div>
            </SortableContext>
          </DndContext>
        </div>
      </main>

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
          // Return to the compact customize sheet after configuring on mobile/tablet
          if (typeof window !== "undefined" && window.matchMedia("(max-width: 1023px)").matches) {
            setIsMobileCustomizeOpen(true);
          }
        }}
        onSave={updateWidgetConfig}
      />
    </>
  );
}
