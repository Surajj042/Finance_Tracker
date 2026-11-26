"use client";

import React from "react";
import Link from "next/link";
import { ResponsiveContainer, PieChart, Pie, Cell } from "recharts";
import { Plus, Tag, Calendar as CalendarIcon, Target, ArrowUpRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { WidgetConfig } from "../types";
import { useQuickActions } from "@/components/layout/nav-shell";
import { usePrivacy } from "@/hooks/use-privacy";
import { Money } from "@/components/ui/money";
import { cn } from "cn";

export function GoalCardWidget({ 
  widget, 
  goals = [], 
  categories = [] 
}: { 
  widget: WidgetConfig; 
  goals: any[]; 
  categories: any[]; 
}) {
  const { openAddGoal } = useQuickActions();
  const { isPrivacyMode, settings: privacySettings } = usePrivacy();
  const goal = React.useMemo(() => {
    if (goals.length === 0) return null;
    if (widget.settings?.goalId) {
      const match = goals.find(g => g.id === widget.settings?.goalId);
      if (match) return match;
    }
    if (widget.title) {
      const matchByName = goals.find(g => g.name.toLowerCase() === widget.title.toLowerCase());
      if (matchByName) return matchByName;
    }
    // Prefer first incomplete goal
    return goals.find(g => {
      const cur = g.currentAmount ?? g.current_amount ?? 0;
      const tgt = g.targetAmount ?? g.target_amount ?? 0;
      return g.status !== 'completed' && cur < tgt;
    }) || goals[0];
  }, [goals, widget.settings?.goalId, widget.title]);

  if (!goal) {
    return (
      <div className="w-full h-full flex flex-col items-center justify-center text-center p-4">
        <div className="w-10 h-10 rounded-full bg-primary/10 text-primary flex items-center justify-center mb-2.5">
          <Target className="w-5 h-5" />
        </div>
        <h4 className="text-sm font-medium text-foreground mb-1">No Active Goals</h4>
        <p className="text-xs text-muted-foreground mb-4 max-w-[200px]">
          Create a savings goal to track your financial targets.
        </p>
        <Button size="sm" className="text-xs cursor-pointer" onClick={openAddGoal}>
          <Plus size={14} className="mr-1.5" /> Create Goal
        </Button>
      </div>
    );
  }

  const rawSaved = goal.currentAmount ?? goal.current_amount ?? 0;
  const rawTarget = goal.targetAmount ?? goal.target_amount ?? 0;
  const saved = rawSaved / 100;
  const target = rawTarget / 100;
  const remaining = Math.max(0, target - saved);
  const percent = target > 0 ? Math.min((saved / target) * 100, 100) : 0;
  const isCompleted = saved >= target;
  const categoryId = goal.categoryId || goal.category_id;
  const category = categories.find(c => c.id === categoryId);
  const categoryName = category?.name || "Uncategorized";
  const deadlineStr = goal.deadline ? new Date(goal.deadline).toLocaleDateString() : null;

  const chartData = [
    { value: Math.max(0.001, saved), color: isCompleted ? "#10B981" : "var(--primary, #5B8CFF)" },
    { value: Math.max(0.001, remaining), color: "var(--border)" }
  ];

  return (
    <div className="w-full h-full flex flex-col justify-between">
      {/* Header Info */}
      <Link href="/dashboard/goals" className="pb-2 block group/g cursor-pointer" title="View in Goals Suite">
        {widget.title !== goal.name && (
          <h4 className="text-sm font-semibold text-foreground group-hover/g:text-primary transition-colors truncate mb-0.5 flex items-center gap-1">
            {goal.name}
            <ArrowUpRight size={13} className="text-muted-foreground/40 group-hover/g:text-primary transition-colors" />
          </h4>
        )}
        <div className="flex items-center gap-2.5 text-xs text-muted-foreground">
          <span className="inline-flex items-center gap-1">
            <Tag size={12} /> {categoryName}
          </span>
          {deadlineStr && (
            <span className="inline-flex items-center gap-1">
              <CalendarIcon size={12} /> {deadlineStr}
            </span>
          )}
        </div>
      </Link>

      {/* Donut Progress Chart */}
      <div className="h-28 sm:h-32 w-full relative flex items-center justify-center my-auto">
        <div className={cn("h-full w-full transition-[filter,opacity] duration-200 motion-reduce:transition-none", isPrivacyMode && privacySettings.blurCharts && "blur-md opacity-70 pointer-events-none select-none")}>
          <ResponsiveContainer width="100%" height="100%">
            <PieChart>
              <Pie
                data={chartData}
                cx="50%"
                cy="50%"
                innerRadius={42}
                outerRadius={54}
                startAngle={90}
                endAngle={-270}
                dataKey="value"
                stroke="none"
              >
                <Cell fill={isCompleted ? "#10B981" : "var(--primary, #5B8CFF)"} />
                <Cell fill="var(--border)" />
              </Pie>
            </PieChart>
          </ResponsiveContainer>
        </div>
        <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none">
          <span className="text-2xl font-semibold font-numbers text-foreground tracking-tight">
            {percent.toFixed(0)}%
          </span>
        </div>
      </div>

      {/* Target & Saved Details */}
      <div className="space-y-1 pt-1">
        <div className="flex justify-between items-baseline">
          <span className="text-lg font-semibold font-numbers text-primary">
            <Money cents={rawSaved} variant="display" />
          </span>
          <span className="text-xs text-muted-foreground font-numbers">
            Target: <Money cents={rawTarget} />
          </span>
        </div>
        <div className="flex justify-between text-xs text-muted-foreground font-numbers">
          <span>Remaining: <Money cents={Math.max(0, rawTarget - rawSaved)} /></span>
          {isCompleted && <span className="text-emerald-500 font-medium">Goal Achieved!</span>}
        </div>
      </div>

      {/* Action Footer */}
      <div className="pt-3 border-t border-border/50 mt-3">
        <Link href="/dashboard/goals" className="w-full block">
          <Button variant="secondary" size="sm" className="w-full text-xs hover:bg-primary hover:text-primary-foreground transition-colors">
            <Plus size={14} className="mr-1.5" /> Add Money
          </Button>
        </Link>
      </div>
    </div>
  );
}

export function GoalsWidget({ widget, goals }: { widget: WidgetConfig, goals: any[] }) {
  const activeGoals = React.useMemo(() => {
    return goals.filter(g => {
      const cur = g.currentAmount ?? g.current_amount ?? 0;
      const tgt = g.targetAmount ?? g.target_amount ?? 0;
      return g.status !== 'completed' && cur < tgt;
    }).slice(0, widget.settings?.maxItems || 3);
  }, [goals, widget.settings?.maxItems]);

  if (activeGoals.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center h-full text-center p-4">
        <Target className="w-8 h-8 text-muted-foreground/40 mb-2" />
        <p className="text-sm font-medium text-foreground">No active goals</p>
        <p className="text-xs text-muted-foreground mb-3">Track progress toward financial targets</p>
        <Link href="/dashboard/goals">
          <Button size="sm" variant="outline" className="text-xs cursor-pointer">
            Open Goals Suite <ArrowUpRight size={13} className="ml-1" />
          </Button>
        </Link>
      </div>
    );
  }

  return (
    <div className="w-full h-full flex flex-col justify-between">
      <div className="w-full space-y-3.5 flex-1 overflow-y-auto hide-scrollbar">
        {activeGoals.map((goal, i) => {
          const cur = goal.currentAmount ?? goal.current_amount ?? 0;
          const tgt = goal.targetAmount ?? goal.target_amount ?? 0;
          const percent = tgt > 0 ? Math.min((cur / tgt) * 100, 100) : 0;
          return (
            <Link 
              key={goal.id || i}
              href="/dashboard/goals"
              className="block p-2 -mx-2 rounded-xl hover:bg-accent/40 transition-colors group cursor-pointer"
              title="Open in Goals Suite"
            >
              <div className="flex justify-between items-center mb-1.5">
                <span className="text-sm font-medium group-hover:text-primary transition-colors flex items-center gap-1">
                  {goal.name}
                  <ArrowUpRight size={12} className="opacity-0 group-hover:opacity-100 transition-opacity" />
                </span>
                <span className="text-xs font-numbers text-muted-foreground">
                  <Money cents={cur} /> / <Money cents={tgt} />
                </span>
              </div>
              <div className="h-1.5 w-full bg-accent/50 rounded-full overflow-hidden">
                <div className="h-full bg-primary rounded-full transition-all duration-1000" style={{ width: `${percent}%` }} />
              </div>
            </Link>
          );
        })}
      </div>

      <div className="pt-2 border-t border-border/40 mt-3 text-center">
        <Link href="/dashboard/goals" className="text-xs font-medium text-primary hover:underline inline-flex items-center gap-1">
          Open Goals Suite <ArrowUpRight size={12} />
        </Link>
      </div>
    </div>
  );
}

