"use client";

import React from "react";
import Link from "next/link";
import { 
  ArrowUpRight, 
  Wallet, 
  Target, 
  PieChart as PieIcon, 
  Receipt, 
  Clock
} from "lucide-react";
import { WidgetConfig } from "../types";
import { cn } from "cn";
import { useQuickActions } from "@/components/layout/nav-shell";
import { usePreferences } from "@/components/providers/preferences-provider";
import { differenceInCalendarDays, format, parseISO } from "date-fns";
import { getCurrentCycle, toLocalDateString } from "@/lib/budget-cycle";

/** Parses a date-only setting as a local calendar date, not UTC midnight. */
function parseMilestoneDate(value: string): Date {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!match) return new Date(value);
  return new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
}

/**
 * 1. Horizontal Line / Divider Widget
 * Gives users the ability to separate sections with customizable line styles
 */
export function DividerWidget({ 
  widget, 
  isEditing 
}: { 
  widget: WidgetConfig; 
  isEditing?: boolean; 
}) {
  const style = widget.settings?.dividerStyle || "gradient";
  const label = widget.settings?.dividerLabel || (
    widget.title && !["Divider", "Horizontal Line", "Line"].includes(widget.title) 
      ? widget.title 
      : ""
  );

  const renderLine = () => {
    switch (style) {
      case "dashed":
        return <div className="w-full border-t border-dashed border-border" />;
      case "dots":
        return <div className="w-full border-t border-dotted border-border" />;
      case "glow":
        return (
          <div className="w-full h-[2px] bg-gradient-to-r from-transparent via-cyan-400 to-transparent shadow-[0_0_10px_rgba(6,182,212,0.8)]" />
        );
      case "solid":
        return <div className="w-full border-t border-border/80" />;
      case "gradient":
      default:
        return (
          <div className="w-full h-[1.5px] bg-gradient-to-r from-transparent via-primary/60 to-transparent" />
        );
    }
  };

  if (label) {
    return (
      <div className={cn("w-full flex items-center justify-center my-auto", isEditing ? "py-2" : "py-4")}>
        <div className="relative flex items-center justify-center w-full">
          <div className="absolute inset-0 flex items-center">
            {renderLine()}
          </div>
          <span className="relative bg-background px-3.5 py-0.5 rounded-full border border-border/60 text-[11px] font-semibold tracking-wider uppercase text-muted-foreground shadow-xs">
            {label}
          </span>
        </div>
      </div>
    );
  }

  return (
    <div className={cn("w-full flex items-center justify-center my-auto", isEditing ? "py-2" : "py-3")}>
      {renderLine()}
    </div>
  );
}

/**
 * 2. Section Header Widget
 * Elegant chapter/section heading banner with optional subtitle
 */
export function SectionHeaderWidget({ 
  widget 
}: { 
  widget: WidgetConfig; 
}) {
  return (
    <div className="w-full flex flex-col justify-center py-1">
      <div className="flex items-center justify-between pb-2 border-b border-border/60">
        <div className="flex items-center gap-2.5">
          <div className="w-2.5 h-2.5 rounded-full bg-primary ring-4 ring-primary/10 shrink-0" />
          <div className="min-w-0">
            <h3 className="text-base sm:text-lg font-semibold tracking-tight text-foreground truncate">
              {widget.title || "Section Header"}
            </h3>
            {widget.settings?.subtitle && (
              <p className="text-xs text-muted-foreground mt-0.5 truncate">
                {widget.settings.subtitle}
              </p>
            )}
          </div>
        </div>
        <span className="text-[10px] font-semibold tracking-wider uppercase text-muted-foreground px-2 py-0.5 rounded bg-accent/40 border border-border/40 shrink-0 hidden sm:inline-block">
          Section
        </span>
      </div>
    </div>
  );
}

/**
 * 3. Quick Action Shortcuts Bar
 * One-click interactive buttons for common finance workflows
 */
export function QuickLinksWidget() {
  const { openAddTransaction } = useQuickActions();

  const links = [
    { label: "Add Transaction", onClick: openAddTransaction, icon: Receipt, color: "text-blue-500 bg-blue-500/10 border-blue-500/20" },
    { label: "View Budgets", href: "/dashboard/budgets", icon: PieIcon, color: "text-emerald-500 bg-emerald-500/10 border-emerald-500/20" },
    { label: "Savings Goals", href: "/dashboard/goals", icon: Target, color: "text-purple-500 bg-purple-500/10 border-purple-500/20" },
    { label: "Analytics", href: "/dashboard/reports", icon: ArrowUpRight, color: "text-amber-500 bg-amber-500/10 border-amber-500/20" },
    { label: "Accounts", href: "/dashboard/accounts", icon: Wallet, color: "text-rose-500 bg-rose-500/10 border-rose-500/20" },
  ];

  return (
    <div className="w-full h-full flex flex-col justify-center">
      <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
        {links.map((item, idx) => {
          const Icon = item.icon;
          const content = (
            <>
              <div className={cn("p-1.5 rounded-lg border shrink-0 transition-transform group-hover:scale-105", item.color)}>
                <Icon size={14} />
              </div>
              <span className="text-xs font-medium text-foreground truncate group-hover:text-primary transition-colors">
                {item.label}
              </span>
            </>
          );

          if (item.onClick) {
            return (
              <button
                key={idx}
                type="button"
                onClick={item.onClick}
                className="flex items-center gap-2 p-2.5 rounded-xl border border-border/70 bg-card/60 hover:bg-accent hover:border-primary/40 transition-all group text-left cursor-pointer"
              >
                {content}
              </button>
            );
          }

          return (
            <Link
              key={idx}
              href={item.href!}
              className="flex items-center gap-2 p-2.5 rounded-xl border border-border/70 bg-card/60 hover:bg-accent hover:border-primary/40 transition-all group"
            >
              {content}
            </Link>
          );
        })}
      </div>
    </div>
  );
}

/**
 * 4. Milestone / Countdown Tracker Widget
 * Shows days remaining to financial targets, paydays, or milestones
 */
export function MilestoneCountdownWidget({ 
  widget,
  budgetCycle: propBudgetCycle,
}: { 
  widget: WidgetConfig; 
  budgetCycle?: Partial<import("@/lib/budget-cycle").BudgetCycleConfig> | null;
}) {
  const prefs = usePreferences();
  const budgetCycle = propBudgetCycle ?? prefs?.budgetCycle;
  const targetDateStr = widget.settings?.targetDate || "";
  
  const { daysRemaining, isPassed, formattedTarget } = React.useMemo(() => {
    const todayLocal = parseISO(toLocalDateString(new Date()));
    if (!targetDateStr) {
      // Default to end of active budget cycle
      const activeCycle = getCurrentCycle(budgetCycle);
      const cycleEnd = parseISO(activeCycle.end);
      const diff = differenceInCalendarDays(cycleEnd, todayLocal);
      return {
        daysRemaining: Math.max(0, diff),
        isPassed: false,
        formattedTarget: format(cycleEnd, "MMM d, yyyy"),
      };
    }

    const target = parseISO(toLocalDateString(parseMilestoneDate(targetDateStr)));
    const diff = differenceInCalendarDays(target, todayLocal);
    return {
      daysRemaining: Math.abs(diff),
      isPassed: diff < 0,
      formattedTarget: format(target, "MMM d, yyyy"),
    };
  }, [targetDateStr, budgetCycle]);

  return (
    <Link 
      href="/dashboard/goals"
      className="w-full h-full flex flex-col justify-between group cursor-pointer block p-1 -m-1 rounded-xl hover:bg-accent/30 transition-all"
      title="View in Savings Goals"
    >
      <div className="flex items-center justify-between pb-1 border-b border-border/50">
        <div className="flex items-center gap-2">
          <Clock size={14} className="text-primary" />
          <h4 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground group-hover:text-primary transition-colors truncate">
            {widget.title || "Financial Milestone"}
          </h4>
        </div>
        <div className="flex items-center gap-1">
          <span className="text-[10px] text-muted-foreground font-numbers">
            {formattedTarget}
          </span>
          <ArrowUpRight size={12} className="text-muted-foreground/40 group-hover:text-primary transition-colors" />
        </div>
      </div>

      <div className="my-auto py-2 flex items-center justify-center gap-4">
        <div className="flex flex-col items-center">
          <span className="text-3xl sm:text-4xl font-bold font-numbers tracking-tight text-foreground group-hover:text-primary transition-colors">
            {daysRemaining}
          </span>
          <span className="text-xs uppercase tracking-wider text-muted-foreground font-medium mt-0.5">
            {isPassed ? "Days Ago" : daysRemaining === 1 ? "Day Remaining" : "Days Remaining"}
          </span>
        </div>
      </div>

      <div className="pt-2 border-t border-border/50 text-[11px] text-muted-foreground text-center group-hover:text-primary transition-colors">
        {isPassed ? "Milestone reached • View Goals →" : "Keep on track • View Goals →"}
      </div>
    </Link>
  );
}
