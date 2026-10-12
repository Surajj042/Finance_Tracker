"use client";

import React, { useState, useEffect } from "react";
import Image from "next/image";
import { useRouter } from "next/navigation";
import { 
  Calendar, ChevronDown, Bell, Search, Edit2, Check, LayoutGrid, Plus, X, GraduationCap, ArrowRight, Trash2, Building
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ProfileDropdown } from "@/components/layout/ProfileDropdown";
import { NotificationDropdown } from "@/components/notifications/NotificationDropdown";
import { GlobalSearch } from "@/components/layout/global-search";
import { DashboardDateFilter, PeriodFilter } from "@/components/dashboard/DashboardDateFilter";
import { 
  DndContext, 
  closestCenter, 
  KeyboardSensor, 
  PointerSensor, 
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
import { WidgetConfig, DEFAULT_LAYOUT, DashboardLayout } from "@/components/dashboard/types";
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
  MilestoneCountdownWidget
} from "@/components/dashboard/widgets";
import { saveDashboardLayout } from "./layout-actions";
import { toast } from "sonner";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { useNavPlacement } from "@/components/layout/nav-shell";
import { WelcomeModal } from "@/components/onboarding/welcome-modal";

export default function DashboardClient({ accounts, categories, transactions, goals = [], user, profile, initialLayout }: any) {
  const router = useRouter();
  const { navPlacement } = useNavPlacement();
  const [isWelcomeTourOpen, setIsWelcomeTourOpen] = useState(false);
  const [activeCategories, setActiveCategories] = useState(categories);
  const [showTrainingDock, setShowTrainingDock] = useState(true);

  useEffect(() => {
    setActiveCategories(categories);
  }, [categories]);

  useEffect(() => {
    if (typeof window === "undefined") return;

    // Check if ?tour=true is in URL
    const urlParams = new URLSearchParams(window.location.search);
    const hasTourParam = urlParams.get('tour') === 'true';

    // Check if user has already seen the welcome tour
    const prefs = (profile?.preferences as Record<string, any>) || {};
    const localWelcomed = user?.id ? localStorage.getItem(`finspace_welcomed_${user.id}`) === 'true' : false;
    const hasSeenTour = Boolean(prefs.hasSeenWelcomeTour) || localWelcomed;

    if (hasTourParam || !hasSeenTour) {
      setIsWelcomeTourOpen(true);
      if (hasTourParam) {
        window.history.replaceState({}, '', window.location.pathname);
      }
    }

    const handleOpenTourEvent = () => {
      setIsWelcomeTourOpen(true);
    };

    window.addEventListener("finspace_open_tour", handleOpenTourEvent);
    return () => {
      window.removeEventListener("finspace_open_tour", handleOpenTourEvent);
    };
  }, [profile, user]);

  const [isEditing, setIsEditing] = useState(false);
  const [layout, setLayout] = useState<DashboardLayout>(initialLayout || DEFAULT_LAYOUT);
  const [lastSavedLayout, setLastSavedLayout] = useState<DashboardLayout>(initialLayout || DEFAULT_LAYOUT);
  const [isSaving, setIsSaving] = useState(false);
  const [isWidgetLibraryOpen, setIsWidgetLibraryOpen] = useState(false);
  const [widgetSearch, setWidgetSearch] = useState("");
  const [widgetFilter, setWidgetFilter] = useState("all");
  const [configWidget, setConfigWidget] = useState<WidgetConfig | null>(null);

  const [selectedPeriod, setSelectedPeriod] = useState<PeriodFilter>(() => {
    const d = new Date();
    const monthNames = [
      "January", "February", "March", "April", "May", "June",
      "July", "August", "September", "October", "November", "December"
    ];
    return {
      type: "month",
      year: d.getFullYear(),
      month: d.getMonth(),
      label: `${monthNames[d.getMonth()]} ${d.getFullYear()}`
    };
  });

  const filteredTransactions = React.useMemo(() => {
    if (!transactions || transactions.length === 0) return [];
    if (selectedPeriod.type === "all") return transactions;
    if (selectedPeriod.type === "month") {
      return transactions.filter((t: any) => {
        const d = new Date(t.date);
        return d.getFullYear() === selectedPeriod.year && d.getMonth() === selectedPeriod.month;
      });
    }
    if (selectedPeriod.type === "last30days") {
      const thirtyDaysAgo = new Date();
      thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);
      return transactions.filter((t: any) => new Date(t.date) >= thirtyDaysAgo);
    }
    if (selectedPeriod.type === "ytd") {
      return transactions.filter((t: any) => {
        const d = new Date(t.date);
        return d.getFullYear() === selectedPeriod.year;
      });
    }
    return transactions;
  }, [transactions, selectedPeriod]);

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 5 } }),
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

  const cancelEditing = () => {
    setLayout(lastSavedLayout);
    setIsEditing(false);
  };

  const resetLayout = () => {
    setLayout(DEFAULT_LAYOUT);
    toast.info("Reset to default layout. Click Save to keep or Cancel to undo.");
  };

  const saveLayout = async () => {
    setIsSaving(true);
    try {
      await saveDashboardLayout(layout);
      setLastSavedLayout(layout);
      toast.success("Dashboard layout saved");
      setIsEditing(false);
    } catch (e) {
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
      case 'kpi-cards': return <KpiCardsWidget widget={widget} accounts={accounts} transactions={filteredTransactions} allTransactions={transactions} selectedPeriod={selectedPeriod} isEditing={isEditing} />;
      case 'kpi-balance': return <SingleKpiWidget type="balance" widget={widget} accounts={accounts} transactions={filteredTransactions} allTransactions={transactions} selectedPeriod={selectedPeriod} isEditing={isEditing} />;
      case 'kpi-spending': return <SingleKpiWidget type="spending" widget={widget} accounts={accounts} transactions={filteredTransactions} allTransactions={transactions} selectedPeriod={selectedPeriod} isEditing={isEditing} />;
      case 'kpi-income': return <SingleKpiWidget type="income" widget={widget} accounts={accounts} transactions={filteredTransactions} allTransactions={transactions} selectedPeriod={selectedPeriod} isEditing={isEditing} />;
      case 'text': return <TextWidget widget={widget} isEditing={isEditing} onEdit={() => setConfigWidget(widget)} />;
      case 'summary': return <SummaryWidget widget={widget} accounts={accounts} transactions={filteredTransactions} />;
      case 'cash-flow': return <CashFlowWidget widget={widget} transactions={filteredTransactions} />;
      case 'category-spending': return <CategorySpendingWidget widget={widget} transactions={filteredTransactions} categories={categories} />;
      case 'recent-transactions': return <RecentTransactionsWidget widget={widget} transactions={filteredTransactions} categories={categories} />;
      case 'active-goals': return <GoalsWidget widget={widget} goals={goals} />;
      case 'bar-chart': return <BarChartWidget widget={widget} transactions={filteredTransactions} />;
      case 'pie-chart': return <PieChartWidget widget={widget} transactions={filteredTransactions} categories={categories} />;
      case 'donut-chart': return <DonutChartWidget widget={widget} transactions={filteredTransactions} categories={categories} />;
      case 'goal-card': return <GoalCardWidget widget={widget} goals={goals} categories={categories} />;
      case 'net-worth': return <NetWorthWidget widget={widget} accounts={accounts} transactions={transactions} />;
      case 'savings-rate': return <SavingsRateWidget widget={widget} transactions={transactions} />;
      case 'category-breakdown-bars': return <CategoryBreakdownBarsWidget widget={widget} transactions={filteredTransactions} categories={categories} />;
      case 'income-vs-expenses': return <IncomeVsExpenseWidget widget={widget} transactions={filteredTransactions} />;
      case 'insights': return <InsightsWidget widget={widget} transactions={filteredTransactions} categories={categories} />;
      case 'divider': return <DividerWidget widget={widget} isEditing={isEditing} />;
      case 'section-header': return <SectionHeaderWidget widget={widget} />;
      case 'quick-links': return <QuickLinksWidget />;
      case 'milestone-countdown': return <MilestoneCountdownWidget widget={widget} />;
      default: return null;
    }
  };

  return (
    <>
      {navPlacement === 'side' && (
        <header className="h-16 border-b border-border px-4 md:px-8 flex items-center justify-between bg-background/80 backdrop-blur-md z-20 sticky top-0 shrink-0">
          <div className="flex items-center gap-4">
            <div className="md:hidden">
              <Image src="/brand/icon.svg" alt="FinSpace" width={32} height={32} className="rounded-full shadow-[0_0_15px_rgba(37,99,255,0.4)]" />
            </div>
            <h1 className="text-lg font-medium hidden sm:block">Dashboard</h1>
            <DashboardDateFilter 
              selectedPeriod={selectedPeriod} 
              onPeriodChange={setSelectedPeriod} 
              className="ml-2" 
            />
          </div>
          
          <div className="flex items-center gap-2">
            {isEditing ? (
              <div className="flex items-center gap-1.5">
                <Button variant="ghost" size="sm" onClick={resetLayout} className="text-xs text-muted-foreground hover:text-foreground">
                  Reset
                </Button>
                <Button variant="outline" size="sm" onClick={cancelEditing} className="gap-1.5 text-xs border-border/80 hover:bg-accent cursor-pointer">
                  <X size={14} /> Cancel
                </Button>
                <Button size="sm" onClick={saveLayout} disabled={isSaving} className="gap-1.5 text-xs shadow-sm cursor-pointer">
                  <Check size={14} /> {isSaving ? "Saving..." : "Save"}
                </Button>
              </div>
            ) : (
              <Button 
                variant="ghost" 
                size="icon" 
                onClick={startEditing} 
                className="rounded-full hover:bg-accent hover:text-primary transition-colors cursor-pointer"
                title="Customize Dashboard"
                aria-label="Customize Dashboard"
              >
                <Edit2 size={18} />
              </Button>
            )}

            <GlobalSearch />
            <NotificationDropdown transactions={transactions} goals={goals} />
            <ProfileDropdown user={user} />
          </div>
        </header>
      )}

      <div className="flex-1 overflow-y-auto w-full relative z-0">
        <div className="px-4 sm:px-6 lg:px-8 py-6 md:py-8 pb-24 md:pb-12 max-w-7xl 2xl:max-w-[1600px] mx-auto w-full">
          {navPlacement === 'top' && (
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6 md:mb-8 shrink-0">
            <div>
              <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight text-foreground">Overview</h1>
              <p className="text-sm text-muted-foreground mt-1">Real-time financial intelligence and portfolio health</p>
            </div>
            <div className="flex items-center gap-2.5 flex-wrap sm:flex-nowrap">
              <DashboardDateFilter 
                selectedPeriod={selectedPeriod} 
                onPeriodChange={setSelectedPeriod} 
              />
              {isEditing ? (
                <div className="flex items-center gap-1.5">
                  <Button variant="ghost" size="sm" onClick={resetLayout} className="text-xs text-muted-foreground hover:text-foreground">
                    Reset
                  </Button>
                  <Button variant="outline" size="sm" onClick={cancelEditing} className="gap-1.5 text-xs border-border/80 hover:bg-accent cursor-pointer">
                    <X size={14} /> Cancel
                  </Button>
                  <Button size="sm" onClick={saveLayout} disabled={isSaving} className="gap-1.5 text-xs shadow-sm cursor-pointer">
                    <Check size={14} /> {isSaving ? "Saving..." : "Save"}
                  </Button>
                </div>
              ) : (
                <Button 
                  variant="outline" 
                  size="sm" 
                  onClick={startEditing} 
                  className="rounded-lg gap-2 border-border/80 hover:bg-accent hover:text-primary transition-colors cursor-pointer"
                  title="Customize Dashboard"
                >
                  <Edit2 size={14} />
                  <span className="hidden sm:inline">Customize</span>
                </Button>
              )}
            </div>
          </div>
        )}
        {/* Background accent */}
        <div className="absolute top-0 right-0 w-full max-w-2xl h-[600px] opacity-[0.03] dark:opacity-10 pointer-events-none -z-10 [mask-image:radial-gradient(ellipse_at_top_right,black_0%,transparent_70%)]">
          <Image src="/images/dashboard/dashboard-accent.jpg" alt="" fill className="object-cover object-right-top" priority />
        </div>

        {filteredTransactions.length === 0 && transactions?.length > 0 && (
          <div className="mb-6 flex items-center justify-between p-3.5 rounded-xl border border-border bg-accent/20 text-xs text-muted-foreground animate-in fade-in duration-200">
            <span>No transactions recorded for <strong>{selectedPeriod.label}</strong>.</span>
            <button 
              type="button" 
              onClick={() => {
                const d = new Date();
                const monthNames = [
                  "January", "February", "March", "April", "May", "June",
                  "July", "August", "September", "October", "November", "December"
                ];
                setSelectedPeriod({
                  type: "month",
                  year: d.getFullYear(),
                  month: d.getMonth(),
                  label: `${monthNames[d.getMonth()]} ${d.getFullYear()}`
                });
              }} 
              className="text-primary hover:underline font-medium cursor-pointer"
            >
              Reset to current month
            </button>
          </div>
        )}

        {isEditing && (
          <div className="mb-6 flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-accent/40 p-4 rounded-xl border border-border border-dashed animate-in fade-in duration-200">
            <div>
              <h2 className="font-medium text-sm text-foreground">Edit Mode Active</h2>
              <p className="text-xs text-muted-foreground">Drag to reorder, configure settings, or add new widgets.</p>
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
            <div className="grid grid-cols-1 md:grid-cols-12 gap-6 lg:gap-8 auto-rows-auto">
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

      {/* Widget Library Dialog */}
      <Dialog open={isWidgetLibraryOpen} onOpenChange={setIsWidgetLibraryOpen}>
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
          {(() => {
            const filterCategories = [
              { id: 'all', label: 'All' },
              { id: 'creative', label: 'Creative & Layout' },
              { id: 'goal', label: 'Goals' },
              { id: 'report', label: 'Reports' },
              { id: 'metric', label: 'Metrics' },
              { id: 'chart', label: 'Charts' },
              { id: 'list', label: 'Lists' },
            ];

            const libraryOptions = [
              // Creative & Layout
              {
                type: 'divider',
                category: 'creative',
                title: 'Horizontal Line Divider',
                desc: 'Customizable section line divider (gradient, solid, dashed, glow)',
                size: 'full',
                badge: 'Divider',
                unique: false,
                settings: { dividerStyle: 'gradient' },
              },
              {
                type: 'section-header',
                category: 'creative',
                title: 'Section Header Banner',
                desc: 'Header banner with accent indicator and subtitle to name chapters',
                size: 'full',
                badge: 'Header',
                unique: false,
                settings: { subtitle: 'Custom dashboard chapter' },
              },
              {
                type: 'text',
                category: 'creative',
                title: 'Custom Text / Notes',
                desc: 'Freeform notes, memos, or financial reminders (content is optional)',
                size: 'small',
                badge: 'Notes',
                settings: { content: '' },
                unique: false,
              },
              {
                type: 'quick-links',
                category: 'creative',
                title: 'Quick Shortcuts Bar',
                desc: 'One-click action buttons for Transactions, Budgets, Goals, & Reports',
                size: 'full',
                badge: 'Shortcuts',
                unique: true,
              },
              {
                type: 'milestone-countdown',
                category: 'creative',
                title: 'Milestone Countdown',
                desc: 'Days-remaining countdown tracker to paydays or financial targets',
                size: 'small',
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
                      desc: `Goal target: $${target.toLocaleString(undefined, { minimumFractionDigits: 0, maximumFractionDigits: 2 })} • ${pct.toFixed(0)}% saved`,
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
                size: 'medium',
                badge: 'Goals',
                unique: true,
              },
              // Reports / Analytics
              {
                type: 'net-worth',
                category: 'report',
                title: 'Net Worth History',
                desc: 'Current net worth with 12-month area chart history',
                size: 'large',
                badge: 'Report',
                unique: true,
              },
              {
                type: 'savings-rate',
                category: 'report',
                title: 'Savings Rate Trend',
                desc: 'Monthly savings rate percentage with trend line chart',
                size: 'small',
                badge: 'Report',
                unique: true,
              },
              {
                type: 'category-breakdown-bars',
                category: 'report',
                title: 'Category Breakdown (Ranked)',
                desc: 'Top expense categories ranked with percentage progress bars',
                size: 'medium',
                badge: 'Report',
                unique: true,
              },
              {
                type: 'income-vs-expenses',
                category: 'report',
                title: 'Income vs Expenses Comparison',
                desc: '12-month side-by-side comparison bar chart',
                size: 'large',
                badge: 'Report',
                unique: true,
              },
              {
                type: 'insights',
                category: 'report',
                title: 'Financial Intelligence',
                desc: 'AI insights and anomaly highlights for your finances',
                size: 'full',
                badge: 'Report',
                unique: true,
              },
              // Metrics
              {
                type: 'kpi-balance',
                category: 'metric',
                title: 'Total Balance Card',
                desc: 'Current total account balance & monthly trend',
                size: 'small',
                badge: 'Metric',
                unique: true,
              },
              {
                type: 'kpi-spending',
                category: 'metric',
                title: 'Monthly Spending Card',
                desc: 'Current month expense total & trend',
                size: 'small',
                badge: 'Metric',
                unique: true,
              },
              {
                type: 'kpi-income',
                category: 'metric',
                title: 'Monthly Income Card',
                desc: 'Monthly income / investment balance & trend',
                size: 'small',
                badge: 'Metric',
                unique: true,
              },
              {
                type: 'kpi-cards',
                category: 'metric',
                title: 'Financial Views (3 KPI Cards Combo)',
                desc: 'Legacy group containing all 3 KPI cards',
                size: 'full',
                badge: 'Group',
                unique: true,
              },
              {
                type: 'summary',
                category: 'metric',
                title: 'Financial Summary (Single Big Card)',
                desc: 'Total balance, income, expenses banner',
                size: 'full',
                badge: 'Banner',
                unique: true,
              },
              // Charts
              {
                type: 'cash-flow',
                category: 'chart',
                title: 'Cash Flow Area Chart',
                desc: 'Income vs Expenses over time (1M, 6M, 1Y)',
                size: 'large',
                badge: 'Chart',
                settings: { dateRange: '6M', chartType: 'area' },
                unique: true,
              },
              {
                type: 'bar-chart',
                category: 'chart',
                title: 'Cash Flow Bar Chart',
                desc: 'Income vs Expenses comparison bars',
                size: 'large',
                badge: 'Chart',
                unique: true,
              },
              {
                type: 'category-spending',
                category: 'chart',
                title: 'Category Spending',
                desc: 'Donut chart of spending across categories',
                size: 'medium',
                badge: 'Chart',
                unique: true,
              },
              {
                type: 'pie-chart',
                category: 'chart',
                title: 'Expense Distribution (Pie)',
                desc: 'Pie chart of spending by category',
                size: 'medium',
                badge: 'Chart',
                unique: true,
              },
              {
                type: 'donut-chart',
                category: 'chart',
                title: 'Expense Distribution (Donut)',
                desc: 'Donut chart of spending by category',
                size: 'medium',
                badge: 'Chart',
                unique: true,
              },
              // Lists
              {
                type: 'recent-transactions',
                category: 'list',
                title: 'Recent Transactions',
                desc: 'List of latest transactions across accounts',
                size: 'small',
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
              <>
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
                          addWidget(opt.type as any, opt.size as any, opt.title, opt.settings);
                        }}
                      />
                    ))
                  )}
                </div>
              </>
            );
          })()}
        </DialogContent>
      </Dialog>

      {/* Widget Config Dialog */}
      <Dialog open={!!configWidget} onOpenChange={() => setConfigWidget(null)}>
        <DialogContent className="sm:max-w-sm">
          <DialogHeader>
            <DialogTitle>Configure Widget</DialogTitle>
          </DialogHeader>
          {configWidget && (
            <div className="space-y-4 mt-4">
              <div className="space-y-2">
                <label className="text-sm font-medium text-muted-foreground">Widget Title</label>
                <Input 
                  value={configWidget.title} 
                  onChange={(e) => setConfigWidget({...configWidget, title: e.target.value})} 
                />
              </div>

              {configWidget.type === 'divider' && (
                <>
                  <div className="space-y-2">
                    <label className="text-sm font-medium text-muted-foreground">Line Style</label>
                    <Select 
                      value={configWidget.settings?.dividerStyle || 'gradient'} 
                      onValueChange={(val: any) => setConfigWidget({
                        ...configWidget, 
                        settings: { ...configWidget.settings, dividerStyle: val }
                      })}
                    >
                      <SelectTrigger><SelectValue /></SelectTrigger>
                      <SelectContent>
                        <SelectItem value="gradient">Luxurious Gradient (Accent)</SelectItem>
                        <SelectItem value="solid">Solid Line</SelectItem>
                        <SelectItem value="dashed">Dashed Line</SelectItem>
                        <SelectItem value="dots">Dotted Line</SelectItem>
                        <SelectItem value="glow">Neon Glow (Cyan)</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>

                  <div className="space-y-2">
                    <label className="text-sm font-medium text-muted-foreground">Center Label (Optional)</label>
                    <Input 
                      placeholder="e.g. Monthly Analytics, Savings Goals..." 
                      value={configWidget.settings?.dividerLabel ?? ""} 
                      onChange={(e) => setConfigWidget({
                        ...configWidget,
                        settings: { ...configWidget.settings, dividerLabel: e.target.value }
                      })} 
                    />
                    <p className="text-[11px] text-muted-foreground">Leave empty for a clean dividing line.</p>
                  </div>
                </>
              )}

              {configWidget.type === 'section-header' && (
                <div className="space-y-2">
                  <label className="text-sm font-medium text-muted-foreground">Subtitle (Optional)</label>
                  <Input 
                    placeholder="e.g. Real-time metrics and financial intelligence" 
                    value={configWidget.settings?.subtitle ?? ""} 
                    onChange={(e) => setConfigWidget({
                      ...configWidget,
                      settings: { ...configWidget.settings, subtitle: e.target.value }
                    })} 
                  />
                </div>
              )}

              {configWidget.type === 'milestone-countdown' && (
                <div className="space-y-2">
                  <label className="text-sm font-medium text-muted-foreground">Target Date</label>
                  <Input 
                    type="date" 
                    value={configWidget.settings?.targetDate ?? ""} 
                    onChange={(e) => setConfigWidget({
                      ...configWidget,
                      settings: { ...configWidget.settings, targetDate: e.target.value }
                    })} 
                  />
                  <p className="text-[11px] text-muted-foreground">Defaults to end of current month if empty.</p>
                </div>
              )}

              {configWidget.type === 'goal-card' && (
                <div className="space-y-2">
                  <label className="text-sm font-medium text-muted-foreground">Select Goal to Track</label>
                  {goals && goals.length > 0 ? (
                    <Select 
                      value={configWidget.settings?.goalId || goals[0]?.id || ""} 
                      onValueChange={(val: string) => {
                        const selGoal = goals.find((g: any) => g.id === val);
                        setConfigWidget({
                          ...configWidget, 
                          title: selGoal ? selGoal.name : configWidget.title,
                          settings: { ...configWidget.settings, goalId: val }
                        });
                      }}
                    >
                      <SelectTrigger><SelectValue placeholder="Choose a goal" /></SelectTrigger>
                      <SelectContent>
                        {goals.map((g: any) => (
                          <SelectItem key={g.id} value={g.id}>{g.name}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  ) : (
                    <p className="text-xs text-muted-foreground">No goals found. Create goals in the Goals section.</p>
                  )}
                </div>
              )}

              {configWidget.type === 'text' && (
                <div className="space-y-2">
                  <label className="text-sm font-medium text-muted-foreground flex items-center justify-between">
                    <span>Note / Text Content</span>
                    <span className="text-xs text-muted-foreground/60 font-normal">Optional</span>
                  </label>
                  <Textarea 
                    rows={5}
                    placeholder="Type your notes, reminders, or goals (optional)..." 
                    value={configWidget.settings?.content ?? ""} 
                    onChange={(e) => setConfigWidget({
                      ...configWidget,
                      settings: { ...configWidget.settings, content: e.target.value }
                    })} 
                  />
                </div>
              )}
              
              <div className="space-y-2">
                <label className="text-sm font-medium text-muted-foreground">Widget Size</label>
                <Select value={configWidget.size} onValueChange={(val: any) => setConfigWidget({...configWidget, size: val})}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="small">Small (1/3 Width)</SelectItem>
                    <SelectItem value="medium">Medium (1/2 Width)</SelectItem>
                    <SelectItem value="large">Large (2/3 Width)</SelectItem>
                    <SelectItem value="full">Full Width</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <label className="text-sm font-medium text-muted-foreground">Widget Height (px)</label>
                  {configWidget.height && (
                    <button
                      type="button"
                      onClick={() => setConfigWidget({ ...configWidget, height: undefined })}
                      className="text-xs text-primary hover:underline"
                    >
                      Reset to Default
                    </button>
                  )}
                </div>
                <Input 
                  type="number"
                  placeholder="Auto"
                  value={configWidget.height || ""} 
                  onChange={(e) => {
                    const val = e.target.value ? parseInt(e.target.value, 10) : undefined;
                    setConfigWidget({ ...configWidget, height: val });
                  }} 
                />
              </div>

              {(configWidget.type === 'cash-flow' || configWidget.type === 'category-spending') && (
                <div className="space-y-2">
                  <label className="text-sm font-medium text-muted-foreground">Date Range (Cosmetic for demo)</label>
                  <Select 
                    value={configWidget.settings?.dateRange || '1M'} 
                    onValueChange={(val: any) => setConfigWidget({
                      ...configWidget, 
                      settings: { ...configWidget.settings, dateRange: val }
                    })}
                  >
                    <SelectTrigger><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="7D">Last 7 Days</SelectItem>
                      <SelectItem value="1M">Last Month</SelectItem>
                      <SelectItem value="3M">Last 3 Months</SelectItem>
                      <SelectItem value="ALL">All Time</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              )}

              {configWidget.type === 'recent-transactions' && (
                <div className="space-y-2">
                  <label className="text-sm font-medium text-muted-foreground">Transactions to Display</label>
                  <Select 
                    value={String(configWidget.settings?.maxItems || 4)} 
                    onValueChange={(val: any) => setConfigWidget({
                      ...configWidget, 
                      settings: { ...configWidget.settings, maxItems: parseInt(val, 10) }
                    })}
                  >
                    <SelectTrigger><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="3">3 Transactions</SelectItem>
                      <SelectItem value="4">4 Transactions (Default)</SelectItem>
                      <SelectItem value="5">5 Transactions</SelectItem>
                      <SelectItem value="6">6 Transactions</SelectItem>
                      <SelectItem value="8">8 Transactions</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              )}

              <Button className="w-full mt-4" onClick={() => updateWidgetConfig(configWidget.id, configWidget)}>
                Save Settings
              </Button>
            </div>
          )}
        </DialogContent>
      </Dialog>

      {/* Floating Training Quick Dock */}
      {showTrainingDock && (
        <div className="fixed bottom-6 right-6 z-30 flex items-center gap-2">
          <div className="flex items-center gap-2 p-1.5 pl-3 rounded-2xl bg-card/95 border border-border/80 shadow-2xl backdrop-blur-xl">
            <button
              onClick={() => setIsWelcomeTourOpen(true)}
              className="flex items-center gap-2.5 text-xs font-semibold text-foreground hover:text-primary transition-colors cursor-pointer mr-1"
              title="Open Training Lab"
            >
              <div className="w-6 h-6 rounded-lg bg-primary/15 border border-primary/25 flex items-center justify-center text-primary">
                <GraduationCap size={14} />
              </div>
              <span className="hidden sm:inline">Training Lab</span>
              <span className="text-[10px] font-bold px-1.5 py-0.5 rounded-full bg-primary/10 text-primary">
                3 Practice Lessons
              </span>
            </button>

            <div className="h-4 w-px bg-border/80 hidden sm:block" />

            <div className="hidden sm:flex items-center gap-1">
              <Button
                variant="ghost"
                size="sm"
                onClick={() => router.push("/dashboard/accounts")}
                className="h-7 px-2 text-[11px] font-medium text-muted-foreground hover:text-foreground"
              >
                + Account
              </Button>
              <Button
                variant="ghost"
                size="sm"
                onClick={() => router.push("/dashboard/transactions?add=true")}
                className="h-7 px-2 text-[11px] font-medium text-muted-foreground hover:text-foreground"
              >
                + Transaction
              </Button>
            </div>

            <button
              onClick={() => setShowTrainingDock(false)}
              className="p-1 rounded-md text-muted-foreground hover:text-foreground hover:bg-accent/60 transition-colors ml-1 cursor-pointer"
              title="Dismiss Training Dock"
            >
              <X size={13} />
            </button>
          </div>
        </div>
      )}

      <WelcomeModal
        isOpen={isWelcomeTourOpen}
        onClose={() => setIsWelcomeTourOpen(false)}
        user={user}
        profile={profile}
        categories={activeCategories}
        accounts={accounts}
        onCategoriesUpdated={(updated) => setActiveCategories(updated)}
        onAccountsUpdated={() => router.refresh()}
      />
    </>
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
