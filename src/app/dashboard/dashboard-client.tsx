"use client";

import React, { useState, useEffect } from "react";
import Image from "next/image";
import { 
  Calendar, ChevronDown, Bell, Search, Edit2, Check, LayoutGrid, Plus, X
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ProfileDropdown } from "@/components/layout/ProfileDropdown";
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
import { CashFlowWidget, CategorySpendingWidget, GoalsWidget, RecentTransactionsWidget, SummaryWidget, BarChartWidget, PieChartWidget, DonutChartWidget } from "@/components/dashboard/widgets";
import { saveDashboardLayout } from "./layout-actions";
import { toast } from "sonner";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

export default function DashboardClient({ accounts, categories, transactions, goals = [], user, initialLayout }: any) {
  const [isEditing, setIsEditing] = useState(false);
  const [layout, setLayout] = useState<DashboardLayout>(initialLayout || DEFAULT_LAYOUT);
  const [isSaving, setIsSaving] = useState(false);
  const [isWidgetLibraryOpen, setIsWidgetLibraryOpen] = useState(false);
  const [configWidget, setConfigWidget] = useState<WidgetConfig | null>(null);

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

  const saveLayout = async () => {
    setIsSaving(true);
    try {
      await saveDashboardLayout(layout);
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

  const addWidget = (type: WidgetConfig['type'], size: WidgetConfig['size'], title: string) => {
    setLayout(prev => ({ 
      widgets: [...prev.widgets, { id: `${type}-${Date.now()}`, type, size, title, settings: {} }] 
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

  const renderWidget = (widget: WidgetConfig) => {
    switch (widget.type) {
      case 'summary': return <SummaryWidget widget={widget} accounts={accounts} transactions={transactions} />;
      case 'cash-flow': return <CashFlowWidget widget={widget} transactions={transactions} />;
      case 'category-spending': return <CategorySpendingWidget widget={widget} transactions={transactions} categories={categories} />;
      case 'recent-transactions': return <RecentTransactionsWidget widget={widget} transactions={transactions} categories={categories} />;
      case 'active-goals': return <GoalsWidget widget={widget} goals={goals} />;
      // Dynamic imports for new widgets (bar, pie, donut) if implemented, else fallback to placeholders
      case 'bar-chart': return <BarChartWidget widget={widget} transactions={transactions} />;
      case 'pie-chart': return <PieChartWidget widget={widget} transactions={transactions} categories={categories} />;
      case 'donut-chart': return <DonutChartWidget widget={widget} transactions={transactions} categories={categories} />;
      default: return null;
    }
  };

  const now = new Date();

  return (
    <>
      <header className="h-16 border-b border-border px-4 md:px-8 flex items-center justify-between bg-background/80 backdrop-blur-md z-20 sticky top-0">
        <div className="flex items-center gap-4">
          <div className="md:hidden">
            <Image src="/brand/icon.svg" alt="FinSpace" width={32} height={32} className="rounded-full shadow-[0_0_15px_rgba(37,99,255,0.4)]" />
          </div>
          <h1 className="text-lg font-medium hidden sm:block">Dashboard</h1>
          <div className="hidden sm:flex items-center gap-2 px-3 py-1.5 rounded-full border border-border bg-accent/30 text-sm cursor-pointer hover:bg-accent transition-colors ml-4">
            <Calendar size={14} className="text-muted-foreground" />
            <span>{now.toLocaleString('default', { month: 'long', year: 'numeric' })}</span>
          </div>
        </div>
        
        <div className="flex items-center gap-3">
          {isEditing ? (
            <>
              <Button variant="ghost" onClick={() => setLayout(initialLayout || DEFAULT_LAYOUT)}>Reset</Button>
              <Button onClick={saveLayout} disabled={isSaving} className="gap-2">
                <Check size={16} /> {isSaving ? "Saving..." : "Save Layout"}
              </Button>
            </>
          ) : (
            <Button variant="outline" onClick={() => setIsEditing(true)} className="gap-2 bg-transparent">
              <Edit2 size={16} /> Customize
            </Button>
          )}
          <ProfileDropdown user={user} />
        </div>
      </header>

      <div className="flex-1 overflow-y-auto p-4 md:p-8 lg:px-12 pb-24 md:pb-8 relative z-0">
        {/* Background accent */}
        <div className="absolute top-0 right-0 w-full max-w-2xl h-[600px] opacity-[0.03] dark:opacity-10 pointer-events-none -z-10 [mask-image:radial-gradient(ellipse_at_top_right,black_0%,transparent_70%)]">
          <Image src="/images/dashboard/dashboard-accent.jpg" alt="" fill className="object-cover object-right-top" priority />
        </div>

        {isEditing && (
          <div className="mb-6 flex justify-between items-center bg-accent/50 p-4 rounded-xl border border-border border-dashed">
            <div>
              <h2 className="font-medium text-sm">Edit Mode Active</h2>
              <p className="text-xs text-muted-foreground">Drag to reorder, configure settings, or add new widgets.</p>
            </div>
            <Button size="sm" onClick={() => setIsWidgetLibraryOpen(true)} className="gap-2">
              <Plus size={16} /> Add Widget
            </Button>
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
                >
                  {renderWidget(widget)}
                </WidgetWrapper>
              ))}
            </div>
          </SortableContext>
        </DndContext>
      </div>

      {/* Widget Library Dialog */}
      <Dialog open={isWidgetLibraryOpen} onOpenChange={setIsWidgetLibraryOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Add Widget</DialogTitle>
          </DialogHeader>
          <div className="grid grid-cols-1 gap-3 mt-4 max-h-[60vh] overflow-y-auto">
            {!layout.widgets.some(w => w.type === 'summary') && <WidgetOption title="Financial Summary" desc="Total balance, income, expenses" onClick={() => addWidget('summary', 'full', 'Financial Summary')} />}
            {!layout.widgets.some(w => w.type === 'cash-flow') && <WidgetOption title="Cash Flow Area Chart" desc="Income vs Expenses over time" onClick={() => addWidget('cash-flow', 'large', 'Cash Flow')} />}
            {!layout.widgets.some(w => w.type === 'bar-chart') && <WidgetOption title="Cash Flow Bar Chart" desc="Income vs Expenses by period" onClick={() => addWidget('bar-chart', 'large', 'Income vs Expenses')} />}
            {!layout.widgets.some(w => w.type === 'recent-transactions') && <WidgetOption title="Recent Transactions" desc="List of latest transactions" onClick={() => addWidget('recent-transactions', 'medium', 'Recent Transactions')} />}
            {!layout.widgets.some(w => w.type === 'category-spending') && <WidgetOption title="Category Spending" desc="Donut chart of spending" onClick={() => addWidget('category-spending', 'medium', 'Category Spending')} />}
            {!layout.widgets.some(w => w.type === 'pie-chart') && <WidgetOption title="Expense Distribution (Pie)" desc="Pie chart of spending by category" onClick={() => addWidget('pie-chart', 'medium', 'Expense Distribution')} />}
            {!layout.widgets.some(w => w.type === 'donut-chart') && <WidgetOption title="Expense Distribution (Donut)" desc="Donut chart of spending by category" onClick={() => addWidget('donut-chart', 'medium', 'Expense Distribution')} />}
            {!layout.widgets.some(w => w.type === 'active-goals') && <WidgetOption title="Active Goals" desc="Progress of current savings goals" onClick={() => addWidget('active-goals', 'medium', 'Active Goals')} />}
          </div>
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
              
              <div className="space-y-2">
                <label className="text-sm font-medium text-muted-foreground">Widget Size</label>
                <Select value={configWidget.size} onValueChange={(val: any) => setConfigWidget({...configWidget, size: val})}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="small">Small</SelectItem>
                    <SelectItem value="medium">Medium</SelectItem>
                    <SelectItem value="large">Large</SelectItem>
                    <SelectItem value="full">Full Width</SelectItem>
                  </SelectContent>
                </Select>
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

              <Button className="w-full mt-4" onClick={() => updateWidgetConfig(configWidget.id, configWidget)}>
                Save Settings
              </Button>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </>
  );
}

function WidgetOption({ title, desc, onClick }: { title: string, desc: string, onClick: () => void }) {
  return (
    <div 
      className="flex items-center justify-between p-3 border border-border rounded-lg hover:border-primary/50 hover:bg-accent/30 cursor-pointer transition-colors"
      onClick={onClick}
    >
      <div>
        <h4 className="text-sm font-medium">{title}</h4>
        <p className="text-xs text-muted-foreground">{desc}</p>
      </div>
      <Plus size={16} className="text-muted-foreground" />
    </div>
  );
}
