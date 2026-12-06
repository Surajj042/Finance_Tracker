"use client";

import React, {
  useCallback,
  useEffect,
  useMemo,
  useReducer,
  useRef,
  useState,
} from "react";
import Image from "next/image";
import {
  DndContext,
  type DragEndEvent,
  type DragMoveEvent,
  DragOverlay,
  type DragStartEvent,
  PointerSensor,
  TouchSensor,
  useSensor,
  useSensors,
} from "@dnd-kit/core";
import {
  Laptop,
  LayoutGrid,
  Plus,
  Redo2,
  RotateCcw,
  Smartphone,
  Tablet,
  Undo2,
} from "lucide-react";
import { toast } from "sonner";
import { createCyclePeriod } from "@/components/dashboard/DashboardDateFilter";
import { WidgetCard } from "@/components/dashboard/widget-card";
import { useNavPlacement } from "@/components/layout/nav-shell";
import { ConfirmDialog } from "@/components/modals/confirm-dialog";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { getCurrentCycle } from "@/lib/budget-cycle";
import {
  estimateContainerPixels,
  findKeyboardMoveTarget,
  getGridRowCount,
  moveWidgetInGrid,
  packGridItems,
} from "@/lib/dashboard/grid-engine";
import {
  createInitialEditorState,
  layoutEditorReducer,
} from "@/lib/dashboard/layout-reducer";
import {
  type BreakpointLayoutV2,
  type MultiDeviceLayoutsV2,
  PRESET_META,
} from "@/lib/dashboard/layout-schema";
import {
  type BreakpointId,
  computeSizeTier,
  GRID_SPECS,
  type PresetId,
  WIDGET_REGISTRY,
  type WidgetType,
} from "@/lib/dashboard/widget-registry";
import { AddWidgetDrawer } from "./components/add-widget-drawer";
import { DashboardHeader, DashboardTopHeader } from "./components/dashboard-header";
import {
  DashboardWidgetContent,
  type DashboardWidgetDataProps,
} from "./components/dashboard-widget-content";
import { saveDashboardLayout } from "./layout-actions";
import { useDashboardData } from "./use-dashboard-data";

function detectViewportBreakpoint(): BreakpointId {
  if (typeof window === "undefined") return "desktop";
  const w = window.innerWidth;
  if (w < 768) return "mobile";
  if (w < 1024) return "tablet";
  return "desktop";
}

function clearEditQueryParam() {
  if (typeof window !== "undefined" && window.location.search.includes("edit=")) {
    window.history.replaceState(null, "", window.location.pathname);
  }
}

export default function DashboardClient({
  accounts = [],
  categories = [],
  transactions = [],
  goals = [],
  user,
  profile,
  initialLayouts,
  initialBreakpoint = "desktop",
  nepseMarket = null,
  holdings = [],
  aggregates = null,
  budgets = [],
  recurring = [],
  ious = [],
  anomalies = [],
  dismissedSuggestions = [],
  initialEditMode = false,
}: {
  accounts?: any[];
  categories?: any[];
  transactions?: any[];
  goals?: any[];
  user?: any;
  profile?: any;
  initialLayouts?: Partial<MultiDeviceLayoutsV2>;
  initialBreakpoint?: BreakpointId;
  nepseMarket?: any;
  holdings?: any[];
  aggregates?: any;
  budgets?: any[];
  recurring?: any[];
  ious?: any[];
  anomalies?: any[];
  dismissedSuggestions?: string[];
  initialEditMode?: boolean;
}) {
  const { navPlacement } = useNavPlacement();
  const {
    effectiveBudgetCycle,
    isCustomCycle,
    selectedAccountFilter,
    setSelectedAccountFilter,
    filteredAccounts,
    accountScopedTransactions,
    scopedAggregates,
    selectedPeriod,
    setSelectedPeriod,
    filteredTransactions,
  } = useDashboardData({ accounts, transactions, profile, aggregates });

  const [breakpoint, setBreakpoint] = useState<BreakpointId>(initialBreakpoint);
  const [previewBreakpoint, setPreviewBreakpoint] = useState<BreakpointId | null>(null);
  const [isEditing, setIsEditing] = useState<boolean>(Boolean(initialEditMode));
  const [isAddOpen, setIsAddOpen] = useState(false);
  const [isResetConfirmOpen, setIsResetConfirmOpen] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [liveAnnouncement, setLiveAnnouncement] = useState("");

  const activeBreakpoint: BreakpointId =
    isEditing && previewBreakpoint ? previewBreakpoint : breakpoint;

  const [editorState, dispatch] = useReducer(
    layoutEditorReducer,
    initialLayouts ?? {},
    createInitialEditorState
  );

  // Baseline committed layouts so edits stay in-memory until the user clicks Done
  const [savedLayouts, setSavedLayouts] = useState<Record<BreakpointId, BreakpointLayoutV2>>(() => ({
    mobile: editorState.mobile.present,
    tablet: editorState.tablet.present,
    desktop: editorState.desktop.present,
  }));

  // Measure live grid container width for exact pointer drag/resize cell steps
  const gridRef = useRef<HTMLDivElement | null>(null);
  const [gridWidthPx, setGridWidthPx] = useState<number>(
    GRID_SPECS[initialBreakpoint].nominalWidthPx
  );

  useEffect(() => {
    const syncViewport = () => {
      const nextBp = detectViewportBreakpoint();
      setBreakpoint((prev) => (prev === nextBp ? prev : nextBp));
    };
    syncViewport();
    window.addEventListener("resize", syncViewport, { passive: true });
    return () => window.removeEventListener("resize", syncViewport);
  }, []);

  useEffect(() => {
    const el = gridRef.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    const measure = () => {
      const w = Math.round(el.getBoundingClientRect().width);
      if (w > 100) setGridWidthPx(w);
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, [activeBreakpoint]);

  const hasUnsavedChanges =
    editorState.mobile.present !== savedLayouts.mobile ||
    editorState.tablet.present !== savedLayouts.tablet ||
    editorState.desktop.present !== savedLayouts.desktop;

  // Warn before accidental tab close or reload when layout edits are unsaved
  useEffect(() => {
    if (!isEditing || !hasUnsavedChanges) return;
    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = "";
    };
    window.addEventListener("beforeunload", onBeforeUnload);
    return () => window.removeEventListener("beforeunload", onBeforeUnload);
  }, [isEditing, hasUnsavedChanges]);

  // Undo / Redo keyboard shortcuts while in Edit Mode
  useEffect(() => {
    if (!isEditing) return;
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.isContentEditable)
      ) {
        return;
      }
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "z") {
        e.preventDefault();
        if (e.shiftKey) {
          dispatch({ type: "REDO", breakpoint: activeBreakpoint });
          setLiveAnnouncement("Redid layout change");
        } else {
          dispatch({ type: "UNDO", breakpoint: activeBreakpoint });
          setLiveAnnouncement("Undid layout change");
        }
      } else if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "y") {
        e.preventDefault();
        dispatch({ type: "REDO", breakpoint: activeBreakpoint });
        setLiveAnnouncement("Redid layout change");
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [isEditing, activeBreakpoint]);

  const activeHistory = editorState[activeBreakpoint];
  const committedItems = activeHistory.present.items;
  const spec = GRID_SPECS[activeBreakpoint];

  // Live snapped drag / resize preview (updates only on cell crossings, never per pixel)
  const [dragPreview, setDragPreview] = useState<{
    id: string;
    x: number;
    y: number;
    w: number;
    h: number;
  } | null>(null);

  const [resizePreview, setResizePreview] = useState<{
    id: string;
    x: number;
    y: number;
    w: number;
    h: number;
  } | null>(null);

  const displayItems = useMemo(() => {
    if (dragPreview) {
      return moveWidgetInGrid(
        committedItems,
        dragPreview.id,
        dragPreview.x,
        dragPreview.y,
        activeBreakpoint
      );
    }
    if (resizePreview) {
      const resized = committedItems.map((it) =>
        it.id === resizePreview.id
          ? { ...it, w: resizePreview.w, h: resizePreview.h }
          : it
      );
      return packGridItems(resized, activeBreakpoint, resizePreview.id);
    }
    return committedItems;
  }, [committedItems, dragPreview, resizePreview, activeBreakpoint]);

  const activePlaceholder = useMemo(() => {
    const activeId = dragPreview?.id ?? resizePreview?.id;
    if (!activeId) return null;
    return displayItems.find((it) => it.id === activeId) ?? null;
  }, [dragPreview, resizePreview, displayItems]);

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 180, tolerance: 8 } })
  );

  const colStepPx = Math.max(
    48,
    (gridWidthPx - spec.gap * (spec.cols - 1)) / spec.cols + spec.gap
  );
  const rowStepPx = spec.rowHeight + spec.gap;

  const handleDragStart = (event: DragStartEvent) => {
    const found = committedItems.find((it) => it.id === String(event.active.id));
    if (!found) return;
    setDragPreview({
      id: found.id,
      x: found.x,
      y: found.y,
      w: found.w,
      h: found.h,
    });
  };

  const handleDragMove = (event: DragMoveEvent) => {
    const found = committedItems.find((it) => it.id === String(event.active.id));
    if (!found) return;
    const nextX = Math.max(
      0,
      Math.min(spec.cols - found.w, found.x + Math.round(event.delta.x / colStepPx))
    );
    const nextY = Math.max(0, found.y + Math.round(event.delta.y / rowStepPx));
    setDragPreview((prev) => {
      if (prev && prev.id === found.id && prev.x === nextX && prev.y === nextY) {
        return prev;
      }
      return { id: found.id, x: nextX, y: nextY, w: found.w, h: found.h };
    });
  };

  const handleDragEnd = (event: DragEndEvent) => {
    const preview = dragPreview;
    setDragPreview(null);
    if (!preview) return;
    const found = committedItems.find((it) => it.id === String(event.active.id));
    if (!found) return;
    const resolved = moveWidgetInGrid(
      committedItems,
      found.id,
      preview.x,
      preview.y,
      activeBreakpoint
    );
    const landed = resolved.find((it) => it.id === found.id);
    if (landed && (landed.x !== found.x || landed.y !== found.y)) {
      dispatch({
        type: "MOVE_WIDGET",
        breakpoint: activeBreakpoint,
        id: found.id,
        x: preview.x,
        y: preview.y,
      });
      const def = WIDGET_REGISTRY[found.type];
      setLiveAnnouncement(
        `Moved ${found.title || def.title} to column ${landed.x + 1}, row ${landed.y + 1}.`
      );
    }
  };

  const handleMoveByKeyboard = useCallback(
    (id: string, dx: number, dy: number) => {
      const found = committedItems.find((it) => it.id === id);
      if (!found) return;
      const target = findKeyboardMoveTarget(committedItems, id, dx, dy, activeBreakpoint);
      if (!target) return;
      const resolved = moveWidgetInGrid(committedItems, id, target.x, target.y, activeBreakpoint);
      const landed = resolved.find((it) => it.id === id);
      if (!landed || (landed.x === found.x && landed.y === found.y)) return;
      dispatch({ type: "MOVE_WIDGET", breakpoint: activeBreakpoint, id, x: target.x, y: target.y });
      const def = WIDGET_REGISTRY[found.type];
      setLiveAnnouncement(
        `Moved ${found.title || def.title} to column ${landed.x + 1}, row ${landed.y + 1}.`
      );
    },
    [committedItems, activeBreakpoint]
  );

  const handleResizePreview = useCallback(
    (id: string, w: number, h: number) => {
      const found = committedItems.find((it) => it.id === id);
      if (!found) return;
      setResizePreview((prev) => {
        if (prev && prev.id === id && prev.w === w && prev.h === h) return prev;
        return { id, x: found.x, y: found.y, w, h };
      });
    },
    [committedItems]
  );

  const handleResizeCommit = useCallback(
    (id: string, w: number, h: number) => {
      setResizePreview(null);
      const found = committedItems.find((it) => it.id === id);
      if (!found) return;
      dispatch({ type: "RESIZE_WIDGET", breakpoint: activeBreakpoint, id, w, h });
      const def = WIDGET_REGISTRY[found.type];
      const est = estimateContainerPixels(w, h, activeBreakpoint, gridWidthPx);
      const tier = computeSizeTier(est.width, est.height, def);
      setLiveAnnouncement(
        `${found.title || def.title} resized to ${w} columns by ${h} rows, ${tier} tier.`
      );
    },
    [committedItems, activeBreakpoint, gridWidthPx]
  );

  const handleResizeCancel = useCallback(() => {
    setResizePreview(null);
  }, []);

  const handleRemoveWidget = useCallback(
    (id: string) => {
      const found = committedItems.find((it) => it.id === id);
      dispatch({ type: "REMOVE_WIDGET", breakpoint: activeBreakpoint, id });
      if (found) {
        setLiveAnnouncement(`Removed ${found.title || WIDGET_REGISTRY[found.type].title} widget.`);
      }
    },
    [committedItems, activeBreakpoint]
  );

  const handleUpdateSettings = useCallback(
    (id: string, settings: Record<string, unknown>) => {
      dispatch({ type: "UPDATE_WIDGET_SETTINGS", breakpoint: activeBreakpoint, id, settings });
    },
    [activeBreakpoint]
  );

  const handleAddWidget = useCallback(
    (widgetType: WidgetType) => {
      dispatch({ type: "ADD_WIDGET", breakpoint: activeBreakpoint, widgetType });
      setLiveAnnouncement(`Added ${WIDGET_REGISTRY[widgetType].title} widget.`);
      setIsAddOpen(false);
    },
    [activeBreakpoint]
  );

  const handleApplyPreset = (preset: PresetId) => {
    dispatch({ type: "APPLY_PRESET", breakpoint: activeBreakpoint, preset });
    setLiveAnnouncement(`Applied ${preset} layout preset.`);
  };

  const handleStartEditing = () => {
    setSavedLayouts({
      mobile: editorState.mobile.present,
      tablet: editorState.tablet.present,
      desktop: editorState.desktop.present,
    });
    setPreviewBreakpoint(null);
    setIsEditing(true);
  };

  const handleCancelEditing = () => {
    for (const bp of ["mobile", "tablet", "desktop"] as const) {
      if (editorState[bp].present !== savedLayouts[bp]) {
        dispatch({ type: "HYDRATE_BREAKPOINT", breakpoint: bp, layout: savedLayouts[bp] });
      }
    }
    setDragPreview(null);
    setResizePreview(null);
    setPreviewBreakpoint(null);
    setIsAddOpen(false);
    clearEditQueryParam();
    setIsEditing(false);
    setLiveAnnouncement("Discarded dashboard layout changes.");
  };

  const handleSaveEditing = async () => {
    const changedBreakpoints = (["mobile", "tablet", "desktop"] as const).filter(
      (bp) => editorState[bp].present !== savedLayouts[bp]
    );

    if (changedBreakpoints.length === 0) {
      setDragPreview(null);
      setResizePreview(null);
      setPreviewBreakpoint(null);
      setIsAddOpen(false);
      clearEditQueryParam();
      setIsEditing(false);
      return;
    }

    setIsSaving(true);
    try {
      await Promise.all(
        changedBreakpoints.map((bp) => saveDashboardLayout(editorState[bp].present, bp))
      );
      setSavedLayouts({
        mobile: editorState.mobile.present,
        tablet: editorState.tablet.present,
        desktop: editorState.desktop.present,
      });
      setDragPreview(null);
      setResizePreview(null);
      setPreviewBreakpoint(null);
      setIsAddOpen(false);
      clearEditQueryParam();
      setIsEditing(false);
      toast.success("Dashboard layout saved");
    } catch {
      toast.error("Could not save dashboard layout");
    } finally {
      setIsSaving(false);
    }
  };

  const widgetData = useMemo<DashboardWidgetDataProps>(
    () => ({
      accounts,
      categories,
      transactions,
      filteredAccounts,
      filteredTransactions,
      accountScopedTransactions,
      scopedAggregates,
      aggregates,
      selectedPeriod,
      effectiveBudgetCycle,
      goals,
      budgets,
      recurring,
      ious,
      anomalies,
      holdings,
      nepseMarket,
      dismissedSuggestions,
    }),
    [
      accounts,
      categories,
      transactions,
      filteredAccounts,
      filteredTransactions,
      accountScopedTransactions,
      scopedAggregates,
      aggregates,
      selectedPeriod,
      effectiveBudgetCycle,
      goals,
      budgets,
      recurring,
      ious,
      anomalies,
      holdings,
      nepseMarket,
      dismissedSuggestions,
    ]
  );

  const availableGoals = useMemo(
    () =>
      (goals || [])
        .filter((g) => g.status !== "completed" && g.status !== "archived")
        .map((g) => ({ id: String(g.id), name: String(g.name || "Goal") })),
    [goals]
  );

  const placedTypes = useMemo(
    () => new Set(committedItems.map((it) => it.type)),
    [committedItems]
  );

  const draggingItem = dragPreview
    ? committedItems.find((it) => it.id === dragPreview.id) ?? null
    : null;

  const BpIcon =
    activeBreakpoint === "mobile"
      ? Smartphone
      : activeBreakpoint === "tablet"
        ? Tablet
        : Laptop;

  const totalRows = getGridRowCount(displayItems);
  const guideCellCount = Math.min(totalRows + 1, 20) * spec.cols;
  const isCrossDevicePreview = isEditing && activeBreakpoint !== breakpoint;

  return (
    <>
      <DashboardHeader
        navPlacement={navPlacement}
        selectedPeriod={selectedPeriod}
        onPeriodChange={setSelectedPeriod}
        cycleConfig={effectiveBudgetCycle}
        accounts={accounts}
        selectedAccountFilter={selectedAccountFilter}
        onAccountFilterChange={setSelectedAccountFilter}
        isEditing={isEditing}
        isSaving={isSaving}
        onStartEditing={handleStartEditing}
        onSaveEditing={handleSaveEditing}
        onCancelEditing={handleCancelEditing}
        transactions={transactions}
        goals={goals}
        user={user}
      />

      <main className="flex-1 overflow-y-auto w-full relative z-0">
        <div className="px-4 sm:px-6 lg:px-8 pt-6 md:pt-8 pb-[calc(7rem+env(safe-area-inset-bottom))] lg:pb-12 max-w-7xl 2xl:max-w-[1600px] mx-auto w-full">
          {navPlacement === "top" && (
            <div className="hidden lg:block">
              <DashboardTopHeader
                navPlacement={navPlacement}
                selectedPeriod={selectedPeriod}
                onPeriodChange={setSelectedPeriod}
                cycleConfig={effectiveBudgetCycle}
                accounts={accounts}
                selectedAccountFilter={selectedAccountFilter}
                onAccountFilterChange={setSelectedAccountFilter}
                isEditing={isEditing}
                isSaving={isSaving}
                onStartEditing={handleStartEditing}
                onSaveEditing={handleSaveEditing}
                onCancelEditing={handleCancelEditing}
                transactions={transactions}
                goals={goals}
                user={user}
              />
            </div>
          )}

          {/* Subtle ambient accent */}
          <div className="absolute top-0 right-0 w-full max-w-2xl h-[600px] opacity-[0.03] dark:opacity-10 pointer-events-none -z-10 [mask-image:radial-gradient(ellipse_at_top_right,black_0%,transparent_70%)]">
            <Image
              src="/images/dashboard/dashboard-accent.jpg"
              alt=""
              fill
              sizes="(max-width: 768px) 100vw, 672px"
              className="object-cover object-right-top"
              priority
            />
          </div>

          {filteredTransactions.length === 0 && transactions.length > 0 && (
            <div className="mb-5 flex items-center justify-between p-3.5 rounded-xl border border-border bg-accent/20 text-xs text-muted-foreground">
              <span>
                No transactions recorded for <strong>{selectedPeriod.label}</strong>.
              </span>
              <button
                type="button"
                onClick={() =>
                  setSelectedPeriod(
                    createCyclePeriod(getCurrentCycle(effectiveBudgetCycle), "cycle", effectiveBudgetCycle)
                  )
                }
                className="text-primary hover:underline font-medium cursor-pointer"
              >
                Reset to current {isCustomCycle ? "cycle" : "month"}
              </button>
            </div>
          )}

          {/* Edit Mode Customization Toolbar */}
          {isEditing && (
            <div
              role="region"
              aria-label="Dashboard customization toolbar"
              className="mb-5 flex flex-col gap-3 rounded-xl border border-primary/35 border-dashed bg-card/90 p-3.5 sm:p-4 shadow-xs"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <div className="p-1.5 rounded-lg bg-primary/10 text-primary shrink-0">
                    <BpIcon size={15} aria-hidden="true" />
                  </div>
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="text-xs sm:text-sm font-semibold text-foreground">
                        Editing {spec.label} Layout ({spec.cols}-col grid)
                      </span>
                      {hasUnsavedChanges && (
                        <span className="text-[11px] font-medium text-amber-600 dark:text-amber-400">
                          Unsaved changes
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-muted-foreground">
                      Drag headers to move or swap, use S·M·L or corners to resize. Click Done to save.
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-1.5 flex-wrap">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={activeHistory.past.length === 0}
                    onClick={() => {
                      dispatch({ type: "UNDO", breakpoint: activeBreakpoint });
                      setLiveAnnouncement("Undid layout change");
                    }}
                    aria-label="Undo layout change"
                    title="Undo (Ctrl+Z)"
                    className="gap-1 text-xs cursor-pointer"
                  >
                    <Undo2 size={14} />
                    <span className="hidden sm:inline">Undo</span>
                  </Button>

                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={activeHistory.future.length === 0}
                    onClick={() => {
                      dispatch({ type: "REDO", breakpoint: activeBreakpoint });
                      setLiveAnnouncement("Redid layout change");
                    }}
                    aria-label="Redo layout change"
                    title="Redo (Ctrl+Shift+Z)"
                    className="gap-1 text-xs cursor-pointer"
                  >
                    <Redo2 size={14} />
                    <span className="hidden sm:inline">Redo</span>
                  </Button>

                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => setIsResetConfirmOpen(true)}
                    aria-label="Reset layout to default"
                    className="gap-1 text-xs cursor-pointer"
                  >
                    <RotateCcw size={13} />
                    <span className="hidden sm:inline">Reset</span>
                  </Button>

                  <Button
                    type="button"
                    size="sm"
                    onClick={() => setIsAddOpen(true)}
                    className="gap-1.5 text-xs cursor-pointer"
                  >
                    <Plus size={14} /> Add Widget
                  </Button>
                </div>
              </div>

              {/* Device Layout Switcher + Preset Layouts Strip */}
              <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-border/50">
                <div
                  role="group"
                  aria-label="Device layout switcher"
                  className="inline-flex items-center gap-1 rounded-lg bg-accent/40 p-0.5 border border-border/60"
                >
                  {(
                    [
                      { id: "desktop", label: "Desktop", Icon: Laptop },
                      { id: "tablet", label: "Tablet", Icon: Tablet },
                      { id: "mobile", label: "Mobile", Icon: Smartphone },
                    ] as const
                  ).map(({ id, label, Icon }) => {
                    const selected = activeBreakpoint === id;
                    return (
                      <button
                        key={id}
                        type="button"
                        data-swatch="true"
                        aria-pressed={selected}
                        onClick={() => {
                          setDragPreview(null);
                          setResizePreview(null);
                          setPreviewBreakpoint(id === breakpoint ? null : id);
                          setGridWidthPx(GRID_SPECS[id].nominalWidthPx);
                        }}
                        className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-medium transition-colors cursor-pointer ${
                          selected
                            ? "bg-background text-foreground shadow-2xs font-semibold"
                            : "text-muted-foreground hover:text-foreground"
                        }`}
                      >
                        <Icon size={12} aria-hidden="true" />
                        <span>{label}</span>
                      </button>
                    );
                  })}
                </div>

                <div className="flex items-center gap-1.5 flex-wrap">
                  <span className="text-[11px] font-medium text-muted-foreground inline-flex items-center gap-1 mr-1">
                    <LayoutGrid size={12} /> Presets:
                  </span>
                  {PRESET_META.map((p) => {
                    const isCurrent = activeHistory.present.preset === p.id;
                    return (
                      <button
                        key={p.id}
                        type="button"
                        data-swatch="true"
                        onClick={() => handleApplyPreset(p.id)}
                        title={p.description}
                        className={`px-2.5 py-1 rounded-full text-xs font-medium border transition-colors cursor-pointer ${
                          isCurrent
                            ? "bg-primary/12 border-primary/50 text-primary"
                            : "bg-accent/35 border-border/60 text-muted-foreground hover:text-foreground"
                        }`}
                      >
                        {p.label}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          )}

          {/* Screen-reader live region for keyboard resize & drag announcements */}
          <div role="status" aria-live="polite" aria-atomic="true" className="sr-only">
            {liveAnnouncement}
          </div>

          {/* Empty dashboard state if user removed every card */}
          {displayItems.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-border bg-card/50 p-10 text-center space-y-3">
              <p className="text-sm font-medium text-foreground">
                Your {spec.label.toLowerCase()} dashboard is empty
              </p>
              <p className="text-xs text-muted-foreground max-w-sm mx-auto">
                Add widgets from the library or restore the default layout.
              </p>
              <div className="flex items-center justify-center gap-2 pt-1">
                <Button size="sm" onClick={() => setIsAddOpen(true)} className="gap-1.5 cursor-pointer">
                  <Plus size={14} /> Add Widget
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => dispatch({ type: "RESET_DEFAULT", breakpoint: activeBreakpoint })}
                  className="cursor-pointer"
                >
                  Restore Default
                </Button>
              </div>
            </div>
          ) : (
            <DndContext
              id="dashboard-grid-v2"
              sensors={sensors}
              onDragStart={handleDragStart}
              onDragMove={handleDragMove}
              onDragEnd={handleDragEnd}
              onDragCancel={() => setDragPreview(null)}
            >
              <div
                className={
                  isCrossDevicePreview
                    ? activeBreakpoint === "mobile"
                      ? "max-w-[380px] mx-auto w-full rounded-2xl border border-dashed border-border/70 p-3 bg-accent/10"
                      : activeBreakpoint === "tablet"
                        ? "max-w-[780px] mx-auto w-full rounded-2xl border border-dashed border-border/70 p-3 bg-accent/10"
                        : "overflow-x-auto w-full"
                    : "w-full"
                }
              >
                <div
                  ref={gridRef}
                  data-testid="dashboard-grid"
                  data-breakpoint={activeBreakpoint}
                  style={{
                    gridTemplateColumns: `repeat(${spec.cols}, minmax(0, 1fr))`,
                    gridAutoRows: `${spec.rowHeight}px`,
                    gap: `${spec.gap}px`,
                    minHeight: isEditing ? `${totalRows * rowStepPx}px` : undefined,
                  }}
                  className={`grid w-full relative ${
                    isCrossDevicePreview && activeBreakpoint === "desktop" ? "min-w-[1040px]" : ""
                  }`}
                >
                  {/* Subtle grid cell track guides shown only during active drag or resize */}
                  {isEditing && activePlaceholder && (
                    <div
                      aria-hidden="true"
                      data-testid="grid-track-guides"
                      style={{
                        gridTemplateColumns: `repeat(${spec.cols}, minmax(0, 1fr))`,
                        gridAutoRows: `${spec.rowHeight}px`,
                        gap: `${spec.gap}px`,
                      }}
                      className="pointer-events-none absolute inset-0 grid z-0"
                    >
                      {Array.from({ length: guideCellCount }).map((_, idx) => (
                        <div
                          key={idx}
                          className="rounded-xl border border-dashed border-primary/20 bg-primary/[0.015]"
                        />
                      ))}
                    </div>
                  )}

                  {/* Visual snap-to-grid placeholder during active drag or resize */}
                  {activePlaceholder && (
                    <div
                      aria-hidden="true"
                      data-testid="grid-snap-placeholder"
                      style={{
                        gridColumn: `${activePlaceholder.x + 1} / span ${activePlaceholder.w}`,
                        gridRow: `${activePlaceholder.y + 1} / span ${activePlaceholder.h}`,
                      }}
                      className="rounded-xl border-2 border-dashed border-primary/60 bg-primary/[0.06] pointer-events-none z-20 flex items-center justify-center"
                    >
                      <span className="text-xs font-numbers font-semibold text-primary px-2 py-0.5 rounded-full bg-background/90 border border-primary/30 shadow-2xs">
                        {activePlaceholder.w} × {activePlaceholder.h}
                      </span>
                    </div>
                  )}

                  {displayItems.map((item) => (
                    <WidgetCard
                      key={item.id}
                      item={item}
                      breakpoint={activeBreakpoint}
                      gridWidthPx={gridWidthPx}
                      isEditing={isEditing}
                      isActivePreview={activePlaceholder?.id === item.id}
                      onMoveByKeyboard={handleMoveByKeyboard}
                      onResizePreview={handleResizePreview}
                      onResizeCommit={handleResizeCommit}
                      onResizeCancel={handleResizeCancel}
                      onRemove={handleRemoveWidget}
                      onUpdateSettings={handleUpdateSettings}
                      availableGoals={availableGoals}
                    >
                      <DashboardWidgetContent
                        type={item.type}
                        data={widgetData}
                        settings={item.settings}
                      />
                    </WidgetCard>
                  ))}
                </div>
              </div>

              <DragOverlay dropAnimation={null}>
                {draggingItem ? (
                  <Card className="p-3.5 border-primary shadow-lg bg-card/95 backdrop-blur-xs opacity-90 pointer-events-none">
                    <div className="flex items-center justify-between gap-3">
                      <span className="text-xs font-semibold text-foreground truncate">
                        {draggingItem.title || WIDGET_REGISTRY[draggingItem.type].title}
                      </span>
                      <span className="text-[10px] font-numbers px-1.5 py-0.5 rounded bg-primary/15 text-primary font-semibold">
                        {draggingItem.w}×{draggingItem.h}
                      </span>
                    </div>
                  </Card>
                ) : null}
              </DragOverlay>
            </DndContext>
          )}
        </div>
      </main>

      <AddWidgetDrawer
        open={isAddOpen}
        onOpenChange={setIsAddOpen}
        breakpoint={activeBreakpoint}
        placedTypes={placedTypes}
        onAddWidget={handleAddWidget}
        widgetData={widgetData}
      />

      <ConfirmDialog
        open={isResetConfirmOpen}
        onOpenChange={setIsResetConfirmOpen}
        title={`Reset ${spec.label} Layout?`}
        description={`Restore the default Balanced widget arrangement for ${spec.label.toLowerCase()}? You can still undo right after resetting.`}
        confirmLabel="Reset Layout"
        variant="destructive"
        onConfirm={() => {
          setIsResetConfirmOpen(false);
          dispatch({ type: "RESET_DEFAULT", breakpoint: activeBreakpoint });
          setLiveAnnouncement(`Reset ${spec.label} layout to default.`);
        }}
      />
    </>
  );
}
