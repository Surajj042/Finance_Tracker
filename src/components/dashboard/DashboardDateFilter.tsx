"use client";

import React, { useEffect, useMemo, useState } from "react";
import { Calendar, ChevronDown, ChevronLeft, ChevronRight, Check, RotateCcw } from "lucide-react";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { usePreferences } from "@/components/providers/preferences-provider";
import {
  BudgetCycle,
  BudgetCycleConfig,
  DEFAULT_BUDGET_CYCLE,
  getCurrentCycle,
  getPreviousCycles,
  normalizeBudgetCycleConfig,
  shiftCycle,
} from "@/lib/budget-cycle";
import { cn } from "cn";

export interface PeriodFilter {
  type: "cycle" | "month" | "last30days" | "ytd" | "all";
  year: number;
  month: number; // 0-11 anchor month
  start?: string; // YYYY-MM-DD inclusive
  end?: string; // YYYY-MM-DD inclusive
  cycleConfig?: BudgetCycleConfig;
  label: string;
}

export function createCyclePeriod(
  cycle: BudgetCycle,
  type: "cycle" | "month" = "cycle",
  cycleConfig?: Partial<BudgetCycleConfig> | null
): PeriodFilter {
  return {
    type,
    year: cycle.anchorYear,
    month: cycle.anchorMonth,
    start: cycle.start,
    end: cycle.end,
    ...(cycleConfig ? { cycleConfig: normalizeBudgetCycleConfig(cycleConfig) } : {}),
    label: cycle.label,
  };
}

interface DashboardDateFilterProps {
  selectedPeriod: PeriodFilter;
  onPeriodChange: (period: PeriodFilter) => void;
  cycleConfig?: Partial<BudgetCycleConfig> | null;
  showRangePresets?: boolean;
  compactArrowsOnNarrow?: boolean;
  className?: string;
}

export function DashboardDateFilter({
  selectedPeriod,
  onPeriodChange,
  cycleConfig,
  showRangePresets = true,
  compactArrowsOnNarrow = true,
  className,
}: DashboardDateFilterProps) {
  const prefs = usePreferences();
  const resolvedConfig = useMemo(
    () => normalizeBudgetCycleConfig(cycleConfig ?? prefs?.budgetCycle ?? DEFAULT_BUDGET_CYCLE),
    [cycleConfig, prefs?.budgetCycle]
  );
  const isCustomCycle =
    resolvedConfig.cycleStartDay !== 1 || resolvedConfig.shiftWeekendToFriday;

  const [isOpen, setIsOpen] = useState(false);
  const [isMobile, setIsMobile] = useState(false);
  const [windowOffset, setWindowOffset] = useState(0);

  useEffect(() => {
    if (typeof window === "undefined" || !window.matchMedia) return;
    const mq = window.matchMedia("(max-width: 639px)");
    const update = () => setIsMobile(mq.matches);
    update();
    mq.addEventListener("change", update);
    return () => mq.removeEventListener("change", update);
  }, []);

  const handleOpenPicker = () => {
    if (typeof window !== "undefined" && window.matchMedia) {
      setIsMobile(window.matchMedia("(max-width: 639px)").matches);
    }
    setIsOpen(true);
  };

  const currentCycle = useMemo(
    () => getCurrentCycle(resolvedConfig),
    [resolvedConfig]
  );

  const activeAnchor = useMemo(
    () => ({
      anchorYear: selectedPeriod.year ?? currentCycle.anchorYear,
      anchorMonth: selectedPeriod.month ?? currentCycle.anchorMonth,
    }),
    [selectedPeriod.year, selectedPeriod.month, currentCycle.anchorYear, currentCycle.anchorMonth]
  );

  // 12 cycles in newest-first order, optionally scrolled back by windowOffset*12
  const cycleList = useMemo(() => {
    const endAnchor =
      windowOffset === 0
        ? currentCycle
        : shiftCycle(currentCycle, windowOffset * 12, resolvedConfig);
    const items = getPreviousCycles(12, resolvedConfig, endAnchor.end);
    return [...items].reverse();
  }, [currentCycle, resolvedConfig, windowOffset]);

  const handleShiftCycle = (delta: -1 | 1, e?: React.MouseEvent) => {
    if (e) e.stopPropagation();
    const base =
      selectedPeriod.type === "cycle" || selectedPeriod.type === "month"
        ? activeAnchor
        : currentCycle;
    const next = shiftCycle(base, delta, resolvedConfig);
    onPeriodChange(createCyclePeriod(next, "cycle", resolvedConfig));
  };

  const handleSelectCycle = (cycle: BudgetCycle) => {
    onPeriodChange(createCyclePeriod(cycle, "cycle", resolvedConfig));
    setIsOpen(false);
  };

  const setPreset = (preset: "current" | "previous" | "last30Days" | "ytd" | "all") => {
    const now = new Date();
    const cy = now.getFullYear();
    const cm = now.getMonth();

    if (preset === "current") {
      setWindowOffset(0);
      onPeriodChange(createCyclePeriod(currentCycle, "cycle", resolvedConfig));
    } else if (preset === "previous") {
      const prev = shiftCycle(currentCycle, -1, resolvedConfig);
      onPeriodChange(createCyclePeriod(prev, "cycle", resolvedConfig));
    } else if (preset === "last30Days") {
      onPeriodChange({
        type: "last30days",
        year: cy,
        month: cm,
        label: "Last 30 Days",
      });
    } else if (preset === "ytd") {
      onPeriodChange({
        type: "ytd",
        year: cy,
        month: cm,
        label: `Year to Date (${cy})`,
      });
    } else if (preset === "all") {
      onPeriodChange({
        type: "all",
        year: cy,
        month: cm,
        label: "All Time",
      });
    }
    setIsOpen(false);
  };

  const isOnCurrentCycle =
    (selectedPeriod.type === "cycle" || selectedPeriod.type === "month") &&
    selectedPeriod.year === currentCycle.anchorYear &&
    selectedPeriod.month === currentCycle.anchorMonth;

  const prevCycle = useMemo(
    () => shiftCycle(currentCycle, -1, resolvedConfig),
    [currentCycle, resolvedConfig]
  );
  const isOnPrevCycle =
    (selectedPeriod.type === "cycle" || selectedPeriod.type === "month") &&
    selectedPeriod.year === prevCycle.anchorYear &&
    selectedPeriod.month === prevCycle.anchorMonth;

  const pickerBody = (
    <div className="space-y-3">
      {/* Quick Presets */}
      <div>
        <div className="flex items-center justify-between mb-2">
          <p className="text-[11px] uppercase tracking-wider font-semibold text-muted-foreground">
            {isCustomCycle ? "Budget Cycles" : "Time Range"}
          </p>
          <div className="flex items-center gap-1 sm:hidden">
            <button
              type="button"
              onClick={() => handleShiftCycle(-1)}
              className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg border border-border bg-accent/40 hover:bg-accent text-foreground cursor-pointer"
              aria-label="Previous cycle"
            >
              <ChevronLeft size={16} />
            </button>
            <button
              type="button"
              onClick={() => handleShiftCycle(1)}
              className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg border border-border bg-accent/40 hover:bg-accent text-foreground cursor-pointer"
              aria-label="Next cycle"
            >
              <ChevronRight size={16} />
            </button>
          </div>
        </div>
        <div className="grid grid-cols-2 gap-1.5">
          <button
            type="button"
            onClick={() => setPreset("current")}
            className={cn(
              "px-3 py-2 min-h-[44px] sm:min-h-[34px] text-xs rounded-lg text-left font-medium transition-colors flex items-center justify-between cursor-pointer",
              isOnCurrentCycle
                ? "bg-primary text-primary-foreground"
                : "bg-accent/40 hover:bg-accent text-foreground"
            )}
          >
            <span>{isCustomCycle ? "Current Cycle" : "This Month"}</span>
            {isOnCurrentCycle && <Check size={12} />}
          </button>

          <button
            type="button"
            onClick={() => setPreset("previous")}
            className={cn(
              "px-3 py-2 min-h-[44px] sm:min-h-[34px] text-xs rounded-lg text-left font-medium transition-colors flex items-center justify-between cursor-pointer",
              isOnPrevCycle
                ? "bg-primary text-primary-foreground"
                : "bg-accent/40 hover:bg-accent text-foreground"
            )}
          >
            <span>{isCustomCycle ? "Previous Cycle" : "Last Month"}</span>
            {isOnPrevCycle && <Check size={12} />}
          </button>

          {showRangePresets && (
            <>
              <button
                type="button"
                onClick={() => setPreset("last30Days")}
                className={cn(
                  "px-3 py-2 min-h-[44px] sm:min-h-[34px] text-xs rounded-lg text-left font-medium transition-colors flex items-center justify-between cursor-pointer",
                  selectedPeriod.type === "last30days"
                    ? "bg-primary text-primary-foreground"
                    : "bg-accent/40 hover:bg-accent text-foreground"
                )}
              >
                <span>Last 30 Days</span>
                {selectedPeriod.type === "last30days" && <Check size={12} />}
              </button>

              <button
                type="button"
                onClick={() => setPreset("all")}
                className={cn(
                  "px-3 py-2 min-h-[44px] sm:min-h-[34px] text-xs rounded-lg text-left font-medium transition-colors flex items-center justify-between cursor-pointer",
                  selectedPeriod.type === "all"
                    ? "bg-primary text-primary-foreground"
                    : "bg-accent/40 hover:bg-accent text-foreground"
                )}
              >
                <span>All Time</span>
                {selectedPeriod.type === "all" && <Check size={12} />}
              </button>
            </>
          )}
        </div>
      </div>

      <div className="h-px bg-border/60" />

      {/* Last 12 Cycles Selector */}
      <div>
        <div className="flex items-center justify-between mb-2">
          <span className="text-xs font-semibold text-foreground">
            Last 12 {isCustomCycle ? "Cycles" : "Months"}
          </span>
          <div className="flex items-center gap-1 bg-accent/40 rounded-lg p-0.5">
            <button
              type="button"
              onClick={() => setWindowOffset((prev) => prev - 1)}
              className="p-1.5 sm:p-1 rounded hover:bg-accent text-muted-foreground hover:text-foreground cursor-pointer"
              title="Older cycles"
              aria-label="Older cycles"
            >
              <ChevronLeft size={13} />
            </button>
            <button
              type="button"
              onClick={() => setWindowOffset((prev) => Math.min(0, prev + 1))}
              disabled={windowOffset >= 0}
              className="p-1.5 sm:p-1 rounded hover:bg-accent text-muted-foreground hover:text-foreground disabled:opacity-40 cursor-pointer"
              title="Newer cycles"
              aria-label="Newer cycles"
            >
              <ChevronRight size={13} />
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 max-h-[260px] overflow-y-auto pr-0.5">
          {cycleList.map((cycle) => {
            const isSelected =
              (selectedPeriod.type === "cycle" || selectedPeriod.type === "month") &&
              selectedPeriod.year === cycle.anchorYear &&
              selectedPeriod.month === cycle.anchorMonth;
            const isCurrent =
              cycle.anchorYear === currentCycle.anchorYear &&
              cycle.anchorMonth === currentCycle.anchorMonth;

            return (
              <button
                key={`${cycle.anchorYear}-${cycle.anchorMonth}`}
                type="button"
                onClick={() => handleSelectCycle(cycle)}
                className={cn(
                  "px-2.5 py-2 min-h-[44px] sm:min-h-[36px] text-xs rounded-xl font-medium transition-all text-left flex items-center justify-between gap-1.5 cursor-pointer border",
                  isSelected
                    ? "bg-primary text-primary-foreground border-primary font-semibold shadow-xs"
                    : isCurrent
                      ? "border-primary/40 text-primary bg-primary/5 hover:bg-primary/10"
                      : "border-transparent hover:bg-accent/60 text-foreground bg-accent/20"
                )}
              >
                <span className="truncate">{cycle.label}</span>
                {isSelected && <Check size={12} className="shrink-0" />}
              </button>
            );
          })}
        </div>
      </div>

      {!isOnCurrentCycle && (
        <div className="pt-2 border-t border-border/60">
          <button
            type="button"
            onClick={() => setPreset("current")}
            className="w-full py-2 min-h-[44px] sm:min-h-[32px] text-xs text-muted-foreground hover:text-foreground flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
          >
            <RotateCcw size={12} />
            Reset to current {isCustomCycle ? "cycle" : "month"}
          </button>
        </div>
      )}
    </div>
  );

  const pillControl = (triggerEl: React.ReactNode) => (
    <div className="flex items-center rounded-full border border-border bg-accent/30 hover:bg-accent/60 transition-colors p-0.5 max-w-full">
      <button
        type="button"
        onClick={(e) => handleShiftCycle(-1, e)}
        title={isCustomCycle ? "Previous cycle" : "Previous month"}
        aria-label={isCustomCycle ? "Previous cycle" : "Previous month"}
        className={cn(
          compactArrowsOnNarrow ? "hidden min-[430px]:flex" : "flex",
          "p-1.5 rounded-full hover:bg-accent text-muted-foreground hover:text-foreground transition-colors cursor-pointer shrink-0"
        )}
      >
        <ChevronLeft size={13} />
      </button>

      {triggerEl}

      <button
        type="button"
        onClick={(e) => handleShiftCycle(1, e)}
        title={isCustomCycle ? "Next cycle" : "Next month"}
        aria-label={isCustomCycle ? "Next cycle" : "Next cycle"}
        className={cn(
          compactArrowsOnNarrow ? "hidden min-[430px]:flex" : "flex",
          "p-1.5 rounded-full hover:bg-accent text-muted-foreground hover:text-foreground transition-colors cursor-pointer shrink-0"
        )}
      >
        <ChevronRight size={13} />
      </button>
    </div>
  );

  return (
    <div className={cn("flex items-center gap-1 min-w-0", className)}>
      {isMobile ? (
        <>
          {pillControl(
            <button
              type="button"
              onClick={() => setIsOpen(true)}
              aria-label={`Select budget cycle: ${selectedPeriod.label}`}
              className="flex items-center gap-1.5 px-2.5 py-1.5 min-h-[36px] text-xs sm:text-sm font-medium text-foreground cursor-pointer outline-none select-none min-w-0"
            >
              <Calendar size={14} className="hidden min-[380px]:block text-primary shrink-0" />
              <span className="truncate max-w-[115px] min-[380px]:max-w-[140px]">
                {selectedPeriod.label}
              </span>
              <ChevronDown
                size={13}
                className={cn(
                  "text-muted-foreground transition-transform duration-200 shrink-0",
                  isOpen && "rotate-180 text-foreground"
                )}
              />
            </button>
          )}
          <Sheet open={isOpen} onOpenChange={setIsOpen}>
            <SheetContent
              side="bottom"
              className="rounded-t-2xl p-4 pb-safe max-h-[85dvh] overflow-y-auto border-border bg-card"
            >
              <SheetHeader className="text-left pb-3 border-b border-border/60 mb-3">
                <SheetTitle className="text-base font-semibold">
                  {isCustomCycle ? "Select Budget Cycle" : "Select Period"}
                </SheetTitle>
              </SheetHeader>
              {pickerBody}
            </SheetContent>
          </Sheet>
        </>
      ) : (
        <Popover
          open={isOpen}
          onOpenChange={(nextOpen) => {
            if (
              nextOpen &&
              typeof window !== "undefined" &&
              window.matchMedia &&
              window.matchMedia("(max-width: 639px)").matches
            ) {
              setIsMobile(true);
              setIsOpen(true);
              return;
            }
            setIsOpen(nextOpen);
          }}
        >
          {pillControl(
            <PopoverTrigger asChild>
              <button
                type="button"
                onClick={handleOpenPicker}
                aria-label={`Select budget cycle: ${selectedPeriod.label}`}
                className="flex items-center gap-1.5 sm:gap-2 px-2 sm:px-2.5 py-1 text-sm font-medium text-foreground cursor-pointer outline-none select-none min-w-0"
              >
                <Calendar size={14} className="hidden min-[380px]:block text-primary shrink-0" />
                <span className="truncate max-w-[140px] sm:max-w-none">{selectedPeriod.label}</span>
                <ChevronDown
                  size={13}
                  className={cn(
                    "text-muted-foreground transition-transform duration-200 shrink-0",
                    isOpen && "rotate-180 text-foreground"
                  )}
                />
              </button>
            </PopoverTrigger>
          )}
          <PopoverContent
            align="start"
            side="bottom"
            sideOffset={8}
            className="w-[340px] p-4 shadow-2xl border-border bg-card rounded-2xl"
          >
            {pickerBody}
          </PopoverContent>
        </Popover>
      )}
    </div>
  );
}
