"use client";

import React, { useState } from "react";
import { Search, Plus } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { WidgetConfig, DashboardLayout } from "@/components/dashboard/types";
import { usePrivacy } from "@/hooks/use-privacy";
import { MASKED_MONEY_INLINE } from "@/lib/currency";

interface WidgetLibraryDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  goals: any[];
  layout: DashboardLayout;
  onAddWidget: (type: WidgetConfig['type'], size: WidgetConfig['size'], title: string, settings?: Record<string, any>) => void;
}

export function WidgetLibraryDialog({
  open,
  onOpenChange,
  goals,
  layout,
  onAddWidget,
}: WidgetLibraryDialogProps) {
  const [widgetSearch, setWidgetSearch] = useState("");
  const [widgetFilter, setWidgetFilter] = useState("all");
  const { isPrivacyMode } = usePrivacy();

  const filterCategories = [
    { id: 'all', label: 'All' },
    { id: 'investments', label: 'NEPSE & Stocks' },
    { id: 'creative', label: 'Creative & Layout' },
    { id: 'goal', label: 'Goals' },
    { id: 'report', label: 'Reports' },
    { id: 'metric', label: 'Metrics' },
    { id: 'chart', label: 'Charts' },
    { id: 'list', label: 'Lists' },
  ];

  const libraryOptions = [
    // NEPSE & Stocks
    {
      type: 'nepse-ticker',
      category: 'investments',
      title: 'Live NEPSE Index Ticker',
      desc: 'Real-time Nepal Stock Exchange index, market status, and top daily movers',
      size: 'medium' as const,
      badge: 'NEPSE Live',
      unique: true,
    },
    {
      type: 'portfolio-holdings',
      category: 'investments',
      title: 'Portfolio Top Holdings',
      desc: 'Visual breakdown of top equity holdings, share quantities, and daily returns',
      size: 'medium' as const,
      badge: 'Securities',
      unique: true,
    },
    // Creative & Layout
    {
      type: 'divider',
      category: 'creative',
      title: 'Horizontal Line Divider',
      desc: 'Customizable section line divider (gradient, solid, dashed, glow)',
      size: 'full' as const,
      badge: 'Divider',
      unique: false,
      settings: { dividerStyle: 'gradient' },
    },
    {
      type: 'section-header',
      category: 'creative',
      title: 'Section Header Banner',
      desc: 'Header banner with accent indicator and subtitle to name chapters',
      size: 'full' as const,
      badge: 'Header',
      unique: false,
      settings: { subtitle: 'Custom dashboard chapter' },
    },
    {
      type: 'text',
      category: 'creative',
      title: 'Custom Text / Notes',
      desc: 'Freeform notes, memos, or financial reminders (content is optional)',
      size: 'small' as const,
      badge: 'Notes',
      settings: { content: '' },
      unique: false,
    },
    {
      type: 'quick-links',
      category: 'creative',
      title: 'Quick Shortcuts Bar',
      desc: 'One-click action buttons for Transactions, Budgets, Goals, & Reports',
      size: 'full' as const,
      badge: 'Shortcuts',
      unique: true,
    },
    {
      type: 'quick-add',
      category: 'creative',
      title: 'Quick Add Transaction Bar',
      desc: 'Natural-language quick entry bar with live preview chips and batch paste',
      size: 'full' as const,
      badge: 'Shortcuts',
      unique: true,
    },
    {
      type: 'one-tap-presets',
      category: 'creative',
      title: 'One-Tap Presets',
      desc: 'Pinned one-tap expense & income shortcuts with smart recurring suggestions',
      size: 'full' as const,
      badge: 'Shortcuts',
      unique: true,
    },
    {
      type: 'cycle-progress',
      category: 'metric',
      title: 'Budget Cycle Pace',
      desc: 'Cycle days remaining with time elapsed vs spend pace progress bars',
      size: 'full' as const,
      badge: 'Tracker',
      unique: true,
    },
    {
      type: 'milestone-countdown',
      category: 'creative',
      title: 'Milestone Countdown',
      desc: 'Days-remaining countdown tracker to paydays or financial targets',
      size: 'small' as const,
      badge: 'Tracker',
      unique: false,
      settings: { targetDate: '' },
    },
    // Goals (Dynamic from user's created goals)
    ...(goals && goals.length > 0 
      ? goals.map((g: any) => {
          const saved = (g.currentAmount || 0) / 100;
          const target = (g.targetAmount || 0) / 100;
          const pct = target > 0 ? Math.min((saved / target) * 100, 100) : 0;
          return {
            type: 'goal-card' as const,
            category: 'goal',
            title: g.name,
            desc: isPrivacyMode
              ? `Goal target: ${MASKED_MONEY_INLINE} • ${pct.toFixed(0)}% saved`
              : `Goal target: $${target.toLocaleString(undefined, { minimumFractionDigits: 0, maximumFractionDigits: 2 })} • ${pct.toFixed(0)}% saved`,
            size: 'small' as const,
            badge: 'Goal',
            goalId: g.id,
            unique: true,
            settings: {
              goalId: g.id,
            },
          };
        })
      : [
          {
            type: 'goal-card' as const,
            category: 'goal',
            title: 'Savings Goal Card',
            desc: 'Target progress donut card with quick add money',
            size: 'small' as const,
            badge: 'Goal',
            unique: true,
            settings: {},
          }
        ]
    ),
    {
      type: 'active-goals',
      category: 'goal',
      title: 'Active Goals Overview',
      desc: 'Multi-goal progress summary cards and milestones',
      size: 'medium' as const,
      badge: 'Goals',
      unique: true,
    },
    // Reports / Analytics
    {
      type: 'net-worth',
      category: 'report',
      title: 'Net Worth History',
      desc: 'Current net worth with 12-month area chart history',
      size: 'large' as const,
      badge: 'Report',
      unique: true,
    },
    {
      type: 'savings-rate',
      category: 'report',
      title: 'Savings Rate Trend',
      desc: 'Monthly savings rate percentage with trend line chart',
      size: 'small' as const,
      badge: 'Report',
      unique: true,
    },
    {
      type: 'category-breakdown-bars',
      category: 'report',
      title: 'Category Breakdown (Ranked)',
      desc: 'Top expense categories ranked with percentage progress bars',
      size: 'medium' as const,
      badge: 'Report',
      unique: true,
    },
    {
      type: 'income-vs-expenses',
      category: 'report',
      title: 'Income vs Expenses Comparison',
      desc: '12-month side-by-side comparison bar chart',
      size: 'large' as const,
      badge: 'Report',
      unique: true,
    },
    {
      type: 'insights',
      category: 'report',
      title: 'Financial Intelligence',
      desc: 'AI insights and anomaly highlights for your finances',
      size: 'full' as const,
      badge: 'Report',
      unique: true,
    },
    // Metrics
    {
      type: 'kpi-balance',
      category: 'metric',
      title: 'Total Balance Card',
      desc: 'Current total account balance & monthly trend',
      size: 'small' as const,
      badge: 'Metric',
      unique: true,
    },
    {
      type: 'kpi-spending',
      category: 'metric',
      title: 'Monthly Spending Card',
      desc: 'Current month expense total & trend',
      size: 'small' as const,
      badge: 'Metric',
      unique: true,
    },
    {
      type: 'kpi-income',
      category: 'metric',
      title: 'Monthly Income Card',
      desc: 'Monthly income / investment balance & trend',
      size: 'small' as const,
      badge: 'Metric',
      unique: true,
    },
    {
      type: 'single-kpi',
      category: 'metric',
      title: 'Custom Single KPI Card',
      desc: 'Configurable single KPI metric card (balance, spending, or income)',
      size: 'small' as const,
      badge: 'Metric',
      unique: false,
      settings: { metric: 'balance' },
    },
    {
      type: 'kpi-cards',
      category: 'metric',
      title: 'Financial Views (3 KPI Cards Combo)',
      desc: 'Legacy group containing all 3 KPI cards',
      size: 'full' as const,
      badge: 'Group',
      unique: true,
    },
    {
      type: 'summary',
      category: 'metric',
      title: 'Financial Summary (Single Big Card)',
      desc: 'Total balance, income, expenses banner',
      size: 'full' as const,
      badge: 'Banner',
      unique: true,
    },
    // Charts
    {
      type: 'cash-flow',
      category: 'chart',
      title: 'Cash Flow Area Chart',
      desc: 'Income vs Expenses over time (1M, 6M, 1Y)',
      size: 'large' as const,
      badge: 'Chart',
      settings: { dateRange: '6M', chartType: 'area' },
      unique: true,
    },
    {
      type: 'bar-chart',
      category: 'chart',
      title: 'Cash Flow Bar Chart',
      desc: 'Income vs Expenses comparison bars',
      size: 'large' as const,
      badge: 'Chart',
      unique: true,
    },
    {
      type: 'category-spending',
      category: 'chart',
      title: 'Category Spending',
      desc: 'Donut chart of spending across categories',
      size: 'medium' as const,
      badge: 'Chart',
      unique: true,
    },
    {
      type: 'pie-chart',
      category: 'chart',
      title: 'Expense Distribution (Pie)',
      desc: 'Pie chart of spending by category',
      size: 'medium' as const,
      badge: 'Chart',
      unique: true,
    },
    {
      type: 'donut-chart',
      category: 'chart',
      title: 'Expense Distribution (Donut)',
      desc: 'Donut chart of spending by category',
      size: 'medium' as const,
      badge: 'Chart',
      unique: true,
    },
    // Lists
    {
      type: 'recent-transactions',
      category: 'list',
      title: 'Recent Transactions',
      desc: 'List of latest transactions across accounts',
      size: 'small' as const,
      badge: 'List',
      settings: { maxItems: 4 },
      unique: true,
    },
  ];

  const multiInstanceTypes = new Set(['text', 'divider', 'section-header', 'milestone-countdown']);

  const availableOptions = libraryOptions.filter(opt => {
    if (multiInstanceTypes.has(opt.type)) {
      return true;
    }
    // If it's a specific goal card, check if this specific goal is already placed on the dashboard
    if (opt.type === 'goal-card' && (opt as any).goalId) {
      const targetGoalId = (opt as any).goalId;
      if (layout.widgets.some(w => w.type === 'goal-card' && (w.settings?.goalId === targetGoalId || w.title === opt.title))) {
        return false;
      }
      return true;
    }
    // For all other widgets, check if already placed on the dashboard
    if (layout.widgets.some(w => w.type === opt.type)) {
      return false;
    }
    return true;
  });

  const query = widgetSearch.trim().toLowerCase();
  const filtered = availableOptions.filter(opt => {
    if (widgetFilter !== 'all' && opt.category !== widgetFilter) {
      return false;
    }
    if (!query) return true;
    return (
      opt.title.toLowerCase().includes(query) ||
      opt.desc.toLowerCase().includes(query) ||
      opt.type.toLowerCase().includes(query) ||
      (opt.badge && opt.badge.toLowerCase().includes(query))
    );
  });

  const visibleCategories = filterCategories.filter((cat) => {
    if (cat.id === 'all') return true;
    return availableOptions.some(o => o.category === cat.id);
  });

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>Add Widget</DialogTitle>
        </DialogHeader>

        <div className="relative mt-2">
          <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
          <Input 
            placeholder="Search widgets (e.g. goal, net worth, chart)..." 
            value={widgetSearch}
            onChange={(e) => setWidgetSearch(e.target.value)}
            className="pl-8"
          />
        </div>

        {/* Category Filter Pills */}
        <div className="flex flex-wrap items-center gap-1.5 py-1 mt-2">
          {visibleCategories.map((cat) => {
            const isSelected = widgetFilter === cat.id;
            const count = cat.id === 'all' 
              ? availableOptions.length 
              : availableOptions.filter(o => o.category === cat.id).length;
            return (
              <button
                key={cat.id}
                type="button"
                onClick={() => setWidgetFilter(cat.id)}
                className={`px-2.5 py-1 text-xs rounded-full transition-all shrink-0 cursor-pointer flex items-center gap-1.5 border ${
                  isSelected 
                    ? "bg-primary text-primary-foreground border-primary font-medium shadow-sm" 
                    : "bg-accent/40 text-muted-foreground border-border/60 hover:bg-accent hover:text-foreground"
                }`}
              >
                <span>{cat.label}</span>
                <span className={`text-[10px] px-1.5 py-0.2 rounded-full font-numbers ${
                  isSelected ? "bg-primary-foreground/20 text-primary-foreground" : "bg-muted text-muted-foreground"
                }`}>
                  {count}
                </span>
              </button>
            );
          })}
        </div>

        <div className="grid grid-cols-1 gap-2.5 mt-3 max-h-[55vh] overflow-y-auto pr-1">
          {filtered.length === 0 ? (
            <div className="py-8 text-center text-sm text-muted-foreground">
              No widgets found {widgetSearch ? `matching "${widgetSearch}"` : "in this category"}
            </div>
          ) : (
            filtered.map((opt, i) => (
              <WidgetOption
                key={i}
                title={opt.title}
                desc={opt.desc}
                badge={opt.badge}
                onClick={() => {
                  onAddWidget(opt.type as any, opt.size as any, opt.title, opt.settings);
                }}
              />
            ))
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}

function WidgetOption({ title, desc, badge, onClick }: { title: string, desc: string, badge?: string, onClick: () => void }) {
  const getBadgeColor = (badge?: string) => {
    switch (badge?.toLowerCase()) {
      case 'divider':
        return 'bg-sky-500/10 text-sky-500 border-sky-500/20';
      case 'header':
        return 'bg-violet-500/10 text-violet-500 border-violet-500/20';
      case 'shortcuts':
        return 'bg-teal-500/10 text-teal-500 border-teal-500/20';
      case 'tracker':
        return 'bg-orange-500/10 text-orange-500 border-orange-500/20';
      case 'notes':
      case 'text':
        return 'bg-rose-500/10 text-rose-500 border-rose-500/20';
      case 'goal':
      case 'goals':
        return 'bg-blue-500/10 text-blue-500 border-blue-500/20';
      case 'report':
        return 'bg-emerald-500/10 text-emerald-500 border-emerald-500/20';
      case 'metric':
        return 'bg-amber-500/10 text-amber-500 border-amber-500/20';
      case 'chart':
        return 'bg-indigo-500/10 text-indigo-500 border-indigo-500/20';
      case 'list':
        return 'bg-purple-500/10 text-purple-500 border-purple-500/20';
      default:
        return 'bg-muted text-muted-foreground border-border/60';
    }
  };

  return (
    <div 
      className="flex items-center justify-between p-3 border border-border rounded-lg hover:border-primary/50 hover:bg-accent/30 cursor-pointer transition-colors group"
      onClick={onClick}
    >
      <div className="space-y-0.5 min-w-0 pr-2">
        <div className="flex items-center gap-2">
          <h4 className="text-sm font-medium line-clamp-1 group-hover:text-primary transition-colors">{title}</h4>
          {badge && (
            <span className={`text-[10px] uppercase font-semibold tracking-wider px-1.5 py-0.5 rounded border ${getBadgeColor(badge)}`}>
              {badge}
            </span>
          )}
        </div>
        <p className="text-xs text-muted-foreground line-clamp-1">{desc}</p>
      </div>
      <div className="w-7 h-7 rounded-full bg-accent/60 group-hover:bg-primary group-hover:text-primary-foreground text-muted-foreground flex items-center justify-center shrink-0 transition-colors">
        <Plus size={15} />
      </div>
    </div>
  );
}
