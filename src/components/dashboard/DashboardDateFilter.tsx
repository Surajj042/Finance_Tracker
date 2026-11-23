"use client";

import React, { useState } from "react";
import { 
  Calendar, ChevronDown, ChevronLeft, ChevronRight, Check, RotateCcw
} from "lucide-react";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { cn } from "cn";

export interface PeriodFilter {
  type: "month" | "last30days" | "ytd" | "all";
  year: number;
  month: number; // 0-11
  label: string;
}

const MONTH_NAMES = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December"
];

const SHORT_MONTH_NAMES = [
  "Jan", "Feb", "Mar", "Apr", "May", "Jun",
  "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"
];

interface DashboardDateFilterProps {
  selectedPeriod: PeriodFilter;
  onPeriodChange: (period: PeriodFilter) => void;
  className?: string;
}

export function DashboardDateFilter({
  selectedPeriod,
  onPeriodChange,
  className
}: DashboardDateFilterProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [navYear, setNavYear] = useState(selectedPeriod.year);

  const handleSelectMonth = (monthIndex: number) => {
    const newPeriod: PeriodFilter = {
      type: "month",
      year: navYear,
      month: monthIndex,
      label: `${MONTH_NAMES[monthIndex]} ${navYear}`
    };
    onPeriodChange(newPeriod);
    setIsOpen(false);
  };

  const handlePrevMonth = (e?: React.MouseEvent) => {
    if (e) e.stopPropagation();
    let newMonth = selectedPeriod.month - 1;
    let newYear = selectedPeriod.year;
    if (newMonth < 0) {
      newMonth = 11;
      newYear -= 1;
    }
    const newPeriod: PeriodFilter = {
      type: "month",
      year: newYear,
      month: newMonth,
      label: `${MONTH_NAMES[newMonth]} ${newYear}`
    };
    setNavYear(newYear);
    onPeriodChange(newPeriod);
  };

  const handleNextMonth = (e?: React.MouseEvent) => {
    if (e) e.stopPropagation();
    let newMonth = selectedPeriod.month + 1;
    let newYear = selectedPeriod.year;
    if (newMonth > 11) {
      newMonth = 0;
      newYear += 1;
    }
    const newPeriod: PeriodFilter = {
      type: "month",
      year: newYear,
      month: newMonth,
      label: `${MONTH_NAMES[newMonth]} ${newYear}`
    };
    setNavYear(newYear);
    onPeriodChange(newPeriod);
  };

  const setPreset = (preset: "thisMonth" | "lastMonth" | "last30Days" | "ytd" | "all") => {
    const now = new Date();
    const currentYear = now.getFullYear();
    const currentMonth = now.getMonth();

    if (preset === "thisMonth") {
      setNavYear(currentYear);
      onPeriodChange({
        type: "month",
        year: currentYear,
        month: currentMonth,
        label: `${MONTH_NAMES[currentMonth]} ${currentYear}`
      });
    } else if (preset === "lastMonth") {
      let lmMonth = currentMonth - 1;
      let lmYear = currentYear;
      if (lmMonth < 0) {
        lmMonth = 11;
        lmYear -= 1;
      }
      setNavYear(lmYear);
      onPeriodChange({
        type: "month",
        year: lmYear,
        month: lmMonth,
        label: `${MONTH_NAMES[lmMonth]} ${lmYear}`
      });
    } else if (preset === "last30Days") {
      onPeriodChange({
        type: "last30days",
        year: currentYear,
        month: currentMonth,
        label: "Last 30 Days"
      });
    } else if (preset === "ytd") {
      onPeriodChange({
        type: "ytd",
        year: currentYear,
        month: currentMonth,
        label: `Year to Date (${currentYear})`
      });
    } else if (preset === "all") {
      onPeriodChange({
        type: "all",
        year: currentYear,
        month: currentMonth,
        label: "All Time"
      });
    }
    setIsOpen(false);
  };

  return (
    <div className={cn("flex items-center gap-1 min-w-0", className)}>
      <Popover open={isOpen} onOpenChange={setIsOpen}>
        <div className="flex items-center rounded-full border border-border bg-accent/30 hover:bg-accent/60 transition-colors p-0.5">
          {/* Quick previous month arrow — hidden on very narrow screens to fit the header */}
          <button
            type="button"
            onClick={handlePrevMonth}
            title="Previous month"
            className="hidden min-[430px]:flex p-1.5 rounded-full hover:bg-accent text-muted-foreground hover:text-foreground transition-colors cursor-pointer"
          >
            <ChevronLeft size={13} />
          </button>

          {/* Trigger button opening popup */}
          <PopoverTrigger asChild>
            <button
              type="button"
              className="flex items-center gap-1.5 sm:gap-2 px-2 sm:px-2.5 py-1 text-sm font-medium text-foreground cursor-pointer outline-none select-none min-w-0"
            >
              <Calendar size={14} className="hidden min-[380px]:block text-primary shrink-0" />
              <span className="truncate max-w-[72px] min-[380px]:max-w-[110px] sm:max-w-none">{selectedPeriod.label}</span>
              <ChevronDown
                size={13}
                className={cn(
                  "text-muted-foreground transition-transform duration-200 shrink-0",
                  isOpen && "rotate-180 text-foreground"
                )}
              />
            </button>
          </PopoverTrigger>

          {/* Quick next month arrow */}
          <button
            type="button"
            onClick={handleNextMonth}
            title="Next month"
            className="hidden min-[430px]:flex p-1.5 rounded-full hover:bg-accent text-muted-foreground hover:text-foreground transition-colors cursor-pointer"
          >
            <ChevronRight size={13} />
          </button>
        </div>

        <PopoverContent 
          align="start" 
          side="bottom"
          sideOffset={8}
          className="w-[320px] p-4 shadow-2xl border-border bg-card rounded-2xl"
        >
          {/* Quick presets */}
          <div className="mb-4">
            <p className="text-[11px] uppercase tracking-wider font-semibold text-muted-foreground mb-2">
              Time Range
            </p>
            <div className="grid grid-cols-2 gap-1.5">
              <button
                type="button"
                onClick={() => setPreset("thisMonth")}
                className={cn(
                  "px-2.5 py-1.5 text-xs rounded-lg text-left font-medium transition-colors flex items-center justify-between cursor-pointer",
                  selectedPeriod.type === "month" && 
                  selectedPeriod.year === new Date().getFullYear() && 
                  selectedPeriod.month === new Date().getMonth()
                    ? "bg-primary text-primary-foreground"
                    : "bg-accent/40 hover:bg-accent text-foreground"
                )}
              >
                <span>This Month</span>
                {selectedPeriod.type === "month" && 
                 selectedPeriod.year === new Date().getFullYear() && 
                 selectedPeriod.month === new Date().getMonth() && (
                  <Check size={12} />
                )}
              </button>

              <button
                type="button"
                onClick={() => setPreset("lastMonth")}
                className={cn(
                  "px-2.5 py-1.5 text-xs rounded-lg text-left font-medium transition-colors flex items-center justify-between cursor-pointer",
                  selectedPeriod.type === "month" && 
                  (selectedPeriod.month === (new Date().getMonth() - 1 + 12) % 12)
                    ? "bg-primary text-primary-foreground"
                    : "bg-accent/40 hover:bg-accent text-foreground"
                )}
              >
                <span>Last Month</span>
              </button>

              <button
                type="button"
                onClick={() => setPreset("last30Days")}
                className={cn(
                  "px-2.5 py-1.5 text-xs rounded-lg text-left font-medium transition-colors flex items-center justify-between cursor-pointer",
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
                  "px-2.5 py-1.5 text-xs rounded-lg text-left font-medium transition-colors flex items-center justify-between cursor-pointer",
                  selectedPeriod.type === "all"
                    ? "bg-primary text-primary-foreground"
                    : "bg-accent/40 hover:bg-accent text-foreground"
                )}
              >
                <span>All Time</span>
                {selectedPeriod.type === "all" && <Check size={12} />}
              </button>
            </div>
          </div>

          <div className="h-px bg-border/60 my-3" />

          {/* Month & Year Navigation Grid */}
          <div>
            <div className="flex items-center justify-between mb-3">
              <span className="text-xs font-semibold text-foreground">
                Select Month
              </span>
              <div className="flex items-center gap-1 bg-accent/40 rounded-lg p-0.5">
                <button
                  type="button"
                  onClick={() => setNavYear(prev => prev - 1)}
                  className="p-1 rounded hover:bg-accent text-muted-foreground hover:text-foreground cursor-pointer"
                  title="Previous year"
                >
                  <ChevronLeft size={13} />
                </button>
                <span className="text-xs font-semibold px-1.5 min-w-[40px] text-center">
                  {navYear}
                </span>
                <button
                  type="button"
                  onClick={() => setNavYear(prev => prev + 1)}
                  className="p-1 rounded hover:bg-accent text-muted-foreground hover:text-foreground cursor-pointer"
                  title="Next year"
                >
                  <ChevronRight size={13} />
                </button>
              </div>
            </div>

            {/* 12 Months Grid */}
            <div className="grid grid-cols-3 gap-1.5">
              {SHORT_MONTH_NAMES.map((name, index) => {
                const isSelected = 
                  selectedPeriod.type === "month" && 
                  selectedPeriod.year === navYear && 
                  selectedPeriod.month === index;
                
                const isCurrentCalendarMonth = 
                  new Date().getFullYear() === navYear && 
                  new Date().getMonth() === index;

                return (
                  <button
                    key={name}
                    type="button"
                    onClick={() => handleSelectMonth(index)}
                    className={cn(
                      "py-2 px-2 text-xs rounded-xl font-medium transition-all text-center relative cursor-pointer",
                      isSelected
                        ? "bg-primary text-primary-foreground font-semibold shadow-xs"
                        : "hover:bg-accent/60 text-foreground",
                      !isSelected && isCurrentCalendarMonth && "border border-primary/40 text-primary"
                    )}
                  >
                    {name}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Reset button if not on default month */}
          {(selectedPeriod.type !== "month" || 
            selectedPeriod.year !== new Date().getFullYear() || 
            selectedPeriod.month !== new Date().getMonth()) && (
            <div className="mt-3 pt-3 border-t border-border/60">
              <button
                type="button"
                onClick={() => setPreset("thisMonth")}
                className="w-full py-1.5 text-xs text-muted-foreground hover:text-foreground flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
              >
                <RotateCcw size={12} />
                Reset to current month
              </button>
            </div>
          )}
        </PopoverContent>
      </Popover>
    </div>
  );
}
