"use client";

import React from "react";
import Link from "next/link";
import { ResponsiveContainer, PieChart, Pie, Cell } from "recharts";
import { Plus, Tag, Calendar as CalendarIcon, Target } from "lucide-react";
import { Button } from "@/components/ui/button";
import { WidgetConfig } from "../types";
import { useQuickActions } from "@/components/layout/nav-shell";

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
    return goals.find(g => g.status !== 'completed' && g.currentAmount < g.targetAmount) || goals[0];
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

  const saved = (goal.currentAmount || 0) / 100;
  const target = (goal.targetAmount || 0) / 100;
  const remaining = Math.max(0, target - saved);
  const percent = target > 0 ? Math.min((saved / target) * 100, 100) : 0;
  const isCompleted = saved >= target;
  const category = categories.find(c => c.id === goal.categoryId);
  const categoryName = category?.name || "Uncategorized";
  const deadlineStr = goal.deadline ? new Date(goal.deadline).toLocaleDateString() : null;

  const chartData = [
    { value: Math.max(0.001, saved), color: isCompleted ? "#10B981" : "var(--primary, #5B8CFF)" },
    { value: Math.max(0.001, remaining), color: "var(--border)" }
  ];

  return (
    <div className="w-full h-full flex flex-col justify-between">
      {/* Header Info */}
      <div className="pb-2">
        {widget.title !== goal.name && (
          <h4 className="text-sm font-semibold text-foreground truncate mb-0.5">{goal.name}</h4>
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
      </div>

      {/* Donut Progress Chart */}
      <div className="h-28 sm:h-32 w-full relative flex items-center justify-center my-auto">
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
            ${saved.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
          </span>
          <span className="text-xs text-muted-foreground font-numbers">
            Target: ${target.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
          </span>
        </div>
        <div className="flex justify-between text-xs text-muted-foreground font-numbers">
          <span>Remaining: ${remaining.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</span>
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
    return goals.filter(g => g.status !== 'completed' && g.currentAmount < g.targetAmount).slice(0, widget.settings?.maxItems || 3);
  }, [goals, widget.settings?.maxItems]);

  if (activeGoals.length === 0) {
    return <div className="flex items-center justify-center h-full text-muted-foreground">No active goals</div>;
  }

  return (
    <div className="w-full h-full overflow-y-auto hide-scrollbar space-y-4">
      {activeGoals.map((goal, i) => {
        const percent = goal.targetAmount > 0 ? Math.min((goal.currentAmount / goal.targetAmount) * 100, 100) : 0;
        return (
          <div key={i}>
            <div className="flex justify-between items-center mb-1.5">
              <span className="text-sm font-medium">{goal.name}</span>
              <span className="text-xs font-numbers text-muted-foreground">
                ${(goal.currentAmount / 100).toLocaleString(undefined, {maximumFractionDigits:0})} / ${(goal.targetAmount / 100).toLocaleString(undefined, {maximumFractionDigits:0})}
              </span>
            </div>
            <div className="h-1.5 w-full bg-accent/50 rounded-full overflow-hidden">
              <div className="h-full bg-primary rounded-full transition-all duration-1000" style={{ width: `${percent}%` }} />
            </div>
          </div>
        );
      })}
    </div>
  );
}

