"use client";

import React, { useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import Image from "next/image";
import { 
  Calendar, ChevronDown, Plus, Coffee, ShoppingBag, 
  Zap, Car, Film, Smartphone, Shield, Plane, Tag
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ProfileDropdown } from "@/components/layout/ProfileDropdown";
import { NotificationDropdown } from "@/components/notifications/NotificationDropdown";
import { GlobalSearch } from "@/components/layout/global-search";
import { useNavPlacement } from "@/components/layout/nav-shell";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { ResponsiveContainer, PieChart as RechartsPie, Pie, Cell } from "recharts";
import { saveBudget, deleteBudget, saveGoal, updateGoalProgress, deleteGoal } from "../actions";
import { usePreferences } from "@/components/providers/preferences-provider";

const iconMap: Record<string, any> = {
  Coffee, ShoppingBag, Zap, Car, Film, Smartphone, Shield, Plane, Tag
};

export default function PlanningClient({ budgets, goals, categories, initialTab = "budgets", user }: { budgets: any[], goals: any[], categories: any[], initialTab?: string, user?: any }) {
  const { navPlacement } = useNavPlacement();
  const { formatCurrency, currencySymbol, preferences } = usePreferences();
  const warningThreshold = preferences.budgetWarningThreshold || 80;
  const [activeTab, setActiveTab] = useState(initialTab);
  
  const [isBudgetOpen, setIsBudgetOpen] = useState(false);
  const [selectedBudget, setSelectedBudget] = useState<any>(null);
  
  const [isGoalOpen, setIsGoalOpen] = useState(false);
  const [selectedGoal, setSelectedGoal] = useState<any>(null);
  
  const [isProgressOpen, setIsProgressOpen] = useState(false);
  const [progressGoal, setProgressGoal] = useState<any>(null);

  const totalBudget = budgets.reduce((acc, b) => acc + (b.amount / 100), 0);
  const totalSpent = budgets.reduce((acc, b) => acc + (b.spent / 100), 0);
  const percentSpent = totalBudget > 0 ? Math.min((totalSpent / totalBudget) * 100, 100) : 0;
  const currentMonthFormatted = new Date().toLocaleDateString('en-US', { month: 'long', year: 'numeric' });

  return (
    <>
      {navPlacement === 'side' && (
        <header className="h-16 border-b border-border px-4 md:px-8 flex items-center justify-between bg-background/80 backdrop-blur-md z-10 shrink-0">
          <div className="flex items-center gap-4">
            <div className="md:hidden">
              <Image src="/brand/icon.svg" alt="FinSpace Logo" width={32} height={32} className="rounded-full shadow-[0_0_15px_rgba(37,99,255,0.4)]" />
            </div>
            <div className="hidden sm:flex items-center gap-2 px-3 py-1.5 rounded-full border border-border bg-accent/30 text-sm cursor-pointer hover:bg-accent transition-colors">
              <Calendar size={14} className="text-muted-foreground" />
              <span>{currentMonthFormatted}</span>
              <ChevronDown size={14} className="text-muted-foreground" />
            </div>
          </div>
          
          <div className="flex items-center gap-2">
            <GlobalSearch />
            <NotificationDropdown goals={goals} />
            <ProfileDropdown user={user} />
          </div>
        </header>
      )}

      <div className="flex-1 overflow-y-auto w-full">
        <div className="px-4 sm:px-6 lg:px-8 py-6 md:py-8 pb-24 md:pb-12 max-w-7xl 2xl:max-w-[1600px] mx-auto w-full">
        <Tabs value={activeTab} onValueChange={setActiveTab} className="w-full">
          <div className="flex flex-col md:flex-row justify-between items-start md:items-end gap-6 mb-8 shrink-0 border-b border-border pb-6">
            <div>
              <div className="flex items-center gap-3 mb-3">
                <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight text-foreground">Planning</h1>
                {navPlacement === 'top' && (
                  <div className="flex items-center gap-2 px-3 py-1 rounded-full border border-border/80 bg-accent/30 text-xs font-medium cursor-pointer hover:bg-accent transition-colors">
                    <Calendar size={13} className="text-muted-foreground" />
                    <span>{currentMonthFormatted}</span>
                    <ChevronDown size={13} className="text-muted-foreground" />
                  </div>
                )}
              </div>
              <TabsList className="bg-accent/50 border border-border h-10 px-1">
                <TabsTrigger value="budgets" className="text-sm px-6">Budgets</TabsTrigger>
                <TabsTrigger value="goals" className="text-sm px-6">Savings Goals</TabsTrigger>
              </TabsList>
            </div>
            
            <div className="flex items-center w-full md:w-auto">
              <AnimatePresence mode="wait">
                {activeTab === "budgets" ? (
                  <motion.div key="b-btn" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
                    <Button onClick={() => { setSelectedBudget(null); setIsBudgetOpen(true); }} className="w-full md:w-auto shadow-[0_0_15px_rgba(37,99,255,0.25)] hover:shadow-[0_0_20px_rgba(37,99,255,0.4)] transition-all bg-primary text-primary-foreground">
                      <Plus size={16} className="mr-2" /> Create Budget
                    </Button>
                  </motion.div>
                ) : (
                  <motion.div key="g-btn" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
                    <Button onClick={() => { setSelectedGoal(null); setIsGoalOpen(true); }} className="w-full md:w-auto shadow-[0_0_15px_rgba(37,99,255,0.25)] hover:shadow-[0_0_20px_rgba(37,99,255,0.4)] transition-all bg-primary text-primary-foreground">
                      <Plus size={16} className="mr-2" /> Create Goal
                    </Button>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          </div>

          <TabsContent value="budgets" className="m-0 border-none outline-none focus-visible:ring-0">
            <motion.div initial={{ opacity: 0, y: 15 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.6, ease: [0.22, 1, 0.36, 1] }}>
              <div className="flex flex-col xl:flex-row justify-between items-start xl:items-end mb-12 gap-8">
                <div>
                  <p className="text-xs font-medium text-muted-foreground uppercase tracking-widest mb-3">Overall Budget</p>
                  <div className="flex items-end gap-2 mb-2">
                    <h1 className="text-5xl md:text-6xl font-medium tracking-tighter font-numbers">{formatCurrency(Math.round(totalSpent * 100))}</h1>
                    <span className="text-2xl text-muted-foreground font-numbers mb-1.5">/ {formatCurrency(Math.round(totalBudget * 100))}</span>
                  </div>
                  <p className="text-sm text-foreground/80">You have spent {percentSpent.toFixed(0)}% of your monthly budget.</p>
                </div>
                
                <div className="flex w-full xl:w-auto gap-10 overflow-x-auto pb-4 xl:pb-0 hide-scrollbar">
                   <div className="min-w-[120px]">
                     <p className="text-xs text-muted-foreground uppercase tracking-widest mb-2">Spent</p>
                     <p className="text-3xl font-medium font-numbers">{formatCurrency(Math.round(totalSpent * 100))}</p>
                   </div>
                   <div className="w-px bg-border shrink-0"></div>
                   <div className="min-w-[120px]">
                     <p className="text-xs text-muted-foreground uppercase tracking-widest mb-2">Remaining</p>
                     <p className="text-3xl font-medium font-numbers text-primary">{formatCurrency(Math.round(Math.max(0, totalBudget - totalSpent) * 100))}</p>
                   </div>
                </div>
              </div>

              <div className="w-full h-px bg-border mb-8" />

              <div>
                <h3 className="text-lg font-medium mb-6">Categories</h3>
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-x-12 gap-y-8">
                  {budgets.map((budget, i) => {
                    const category = categories.find(c => c.id === budget.categoryId);
                    const bTotal = budget.amount / 100;
                    const bSpent = budget.spent / 100;
                    const percent = bTotal > 0 ? Math.min((bSpent / bTotal) * 100, 100) : 0;
                    const isNearLimit = percent >= warningThreshold;
                    const Icon = category?.icon && iconMap[category.icon] ? iconMap[category.icon] : Tag;
                    
                    return (
                      <motion.div 
                        initial={{ opacity: 0, y: 10 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{ delay: i * 0.05, duration: 0.6 }}
                        key={budget.id} 
                        className="group cursor-pointer"
                        onClick={() => { setSelectedBudget(budget); setIsBudgetOpen(true); }}
                      >
                        <div className="flex justify-between items-center mb-3">
                          <div className="flex items-center gap-3">
                            <div className="w-8 h-8 rounded-full bg-accent flex items-center justify-center text-muted-foreground group-hover:text-primary group-hover:bg-primary/10 transition-colors">
                              <Icon size={14} />
                            </div>
                            <span className="font-medium text-sm">{category?.name || 'Unknown'}</span>
                          </div>
                          <div className="text-right">
                            <span className="font-medium font-numbers">{formatCurrency(budget.spent)}</span>
                            <span className="text-xs text-muted-foreground font-numbers ml-1">/ {formatCurrency(budget.amount)}</span>
                          </div>
                        </div>
                        <div className="h-1.5 w-full bg-accent/50 rounded-full overflow-hidden relative">
                          <motion.div 
                            initial={{ width: 0 }}
                            animate={{ width: `${percent}%` }}
                            transition={{ duration: 1.2, delay: i * 0.1 }}
                            className={`absolute top-0 left-0 h-full rounded-full ${isNearLimit ? 'bg-rose-500' : 'bg-primary'}`} 
                          />
                        </div>
                      </motion.div>
                    );
                  })}
                  {budgets.length === 0 && (
                    <div className="flex flex-col items-center justify-center text-center text-muted-foreground p-8 mt-12 bg-card/30 rounded-xl border border-border">
                      <Image src="/illustrations/empty-budgets.svg" alt="No budgets" width={160} height={160} className="mb-4 opacity-80" />
                      <p>No budgets found for this month.</p>
                    </div>
                  )}
                </div>
              </div>
            </motion.div>
          </TabsContent>

          <TabsContent value="goals" className="m-0 border-none outline-none focus-visible:ring-0">
            <motion.div initial={{ opacity: 0, y: 15 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.6 }}>
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                {goals.map((goal, i) => {
                  const saved = goal.currentAmount / 100;
                  const target = goal.targetAmount / 100;
                  const percent = target > 0 ? Math.min((saved / target) * 100, 100) : 0;
                  
                  return (
                    <motion.div 
                      key={goal.id}
                      initial={{ opacity: 0, scale: 0.95 }}
                      animate={{ opacity: 1, scale: 1 }}
                      transition={{ delay: i * 0.1, duration: 0.5 }}
                      className="bg-card/30 border border-border rounded-2xl p-6 relative overflow-hidden group hover:bg-card/50 transition-colors cursor-pointer"
                      onClick={() => { setProgressGoal(goal); setIsProgressOpen(true); }}
                    >
                      <div className="flex justify-between items-start mb-6 relative z-10">
                        <div>
                          <h3 className="font-medium text-lg mb-1">{goal.name}</h3>
                          <p className="text-xs text-muted-foreground">{goal.deadline ? new Date(goal.deadline).toLocaleDateString() : 'No deadline'}</p>
                        </div>
                        <Button variant="ghost" size="icon" onClick={(e) => { e.stopPropagation(); setSelectedGoal(goal); setIsGoalOpen(true); }}>
                           <Tag size={16} className="text-muted-foreground" />
                        </Button>
                      </div>
                      
                      <div className="h-32 mb-6 relative z-10">
                        <ResponsiveContainer width="100%" height="100%">
                          <RechartsPie>
                            <Pie
                              data={[
                                { value: saved, color: "#2563FF" },
                                { value: Math.max(0, target - saved), color: "rgba(255,255,255,0.05)" }
                              ]}
                              cx="50%" cy="50%" innerRadius={45} outerRadius={55}
                              startAngle={90} endAngle={-270} dataKey="value" stroke="none"
                            >
                              {([0, 1]).map((_, index) => (
                                <Cell key={`cell-${index}`} fill={index === 0 ? "#2563FF" : "rgba(255,255,255,0.05)"} />
                              ))}
                            </Pie>
                          </RechartsPie>
                        </ResponsiveContainer>
                        <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none">
                          <p className="text-xl font-medium font-numbers tracking-tight">{percent.toFixed(0)}%</p>
                        </div>
                      </div>
                      
                      <div className="space-y-3 relative z-10">
                        <div className="flex justify-between items-end">
                          <span className="font-medium font-numbers text-primary">{formatCurrency(goal.currentAmount)}</span>
                          <span className="text-xs text-muted-foreground font-numbers">/ {formatCurrency(goal.targetAmount)}</span>
                        </div>
                      </div>
                    </motion.div>
                  );
                })}
                {goals.length === 0 && (
                  <div className="col-span-full flex flex-col items-center justify-center text-center text-muted-foreground p-8 mt-4">
                    <Image src="/illustrations/empty-goals.svg" alt="No goals" width={160} height={160} className="mb-4 opacity-80" />
                    <p>No active savings goals.</p>
                  </div>
                )}
              </div>
            </motion.div>
          </TabsContent>
        </Tabs>
        </div>
      </div>

      {/* Budget Sheet */}
      <Sheet open={isBudgetOpen} onOpenChange={setIsBudgetOpen}>
        <SheetContent className="bg-background border-border sm:max-w-md w-full p-0 flex flex-col">
          <div className="p-6 border-b border-border">
            <SheetHeader>
              <SheetTitle className="text-xl">{selectedBudget ? 'Edit Budget' : 'Create Budget'}</SheetTitle>
            </SheetHeader>
          </div>
          <form key={selectedBudget?.id || "new"} className="p-6 flex-1 overflow-y-auto" action={async (formData) => {
            if (selectedBudget) formData.append('id', selectedBudget.id);
            await saveBudget(formData);
            setIsBudgetOpen(false);
          }}>
            <div className="space-y-6">
              <div className="space-y-2">
                <label className="text-sm font-medium">Category</label>
                <Select name="categoryId" defaultValue={selectedBudget?.categoryId}>
                  <SelectTrigger><SelectValue placeholder="Select Category" /></SelectTrigger>
                  <SelectContent>
                    {categories.filter(c => c.type === 'expense').map(c => (
                      <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <label className="text-sm font-medium">Amount</label>
                <div className="relative">
                  <span className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground text-xs">{currencySymbol}</span>
                  <Input name="amount" type="number" step="0.01" defaultValue={selectedBudget ? selectedBudget.amount / 100 : ''} required className="pl-7 font-numbers" />
                </div>
              </div>
              <div className="space-y-2">
                <label className="text-sm font-medium">Period</label>
                <Select name="period" defaultValue={selectedBudget?.period || 'monthly'}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="monthly">Monthly</SelectItem>
                    <SelectItem value="weekly">Weekly</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>
            <div className="pt-6 mt-6 border-t border-border flex justify-between">
              {selectedBudget && (
                <Button type="button" variant="destructive" onClick={async () => {
                  await deleteBudget(selectedBudget.id);
                  setIsBudgetOpen(false);
                }}>Delete</Button>
              )}
              <div className="ml-auto flex gap-2">
                <Button type="button" variant="outline" onClick={() => setIsBudgetOpen(false)}>Cancel</Button>
                <Button type="submit">Save</Button>
              </div>
            </div>
          </form>
        </SheetContent>
      </Sheet>

      {/* Goal Sheet */}
      <Sheet open={isGoalOpen} onOpenChange={setIsGoalOpen}>
        <SheetContent className="bg-background border-border sm:max-w-md w-full p-0 flex flex-col">
          <div className="p-6 border-b border-border">
            <SheetHeader>
              <SheetTitle className="text-xl">{selectedGoal ? 'Edit Goal' : 'Create Goal'}</SheetTitle>
            </SheetHeader>
          </div>
          <form key={selectedGoal?.id || "new"} className="p-6 flex-1 overflow-y-auto" action={async (formData) => {
            if (selectedGoal) formData.append('id', selectedGoal.id);
            await saveGoal(formData);
            setIsGoalOpen(false);
          }}>
            <div className="space-y-6">
              <div className="space-y-2">
                <label className="text-sm font-medium">Goal Name</label>
                <Input name="name" defaultValue={selectedGoal?.name || ''} required />
              </div>
              <div className="space-y-2">
                <label className="text-sm font-medium">Target Amount</label>
                <div className="relative">
                  <span className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground text-xs">{currencySymbol}</span>
                  <Input name="targetAmount" type="number" step="0.01" defaultValue={selectedGoal ? selectedGoal.targetAmount / 100 : ''} required className="pl-7 font-numbers" />
                </div>
              </div>
              <div className="space-y-2">
                <label className="text-sm font-medium">Target Date</label>
                <Input name="deadline" type="date" defaultValue={selectedGoal?.deadline ? new Date(selectedGoal.deadline).toISOString().split('T')[0] : ''} />
              </div>
            </div>
            <div className="pt-6 mt-6 border-t border-border flex justify-between">
              {selectedGoal && (
                <Button type="button" variant="destructive" onClick={async () => {
                  await deleteGoal(selectedGoal.id);
                  setIsGoalOpen(false);
                }}>Delete</Button>
              )}
              <div className="ml-auto flex gap-2">
                <Button type="button" variant="outline" onClick={() => setIsGoalOpen(false)}>Cancel</Button>
                <Button type="submit">Save</Button>
              </div>
            </div>
          </form>
        </SheetContent>
      </Sheet>

      {/* Add Progress Sheet */}
      <Sheet open={isProgressOpen} onOpenChange={setIsProgressOpen}>
        <SheetContent className="bg-background border-border sm:max-w-md w-full p-0 flex flex-col">
          <div className="p-6 border-b border-border">
            <SheetHeader>
              <SheetTitle className="text-xl">Add Progress</SheetTitle>
            </SheetHeader>
          </div>
          <form className="p-6 flex-1 overflow-y-auto" action={async (formData) => {
            if(progressGoal) formData.append('id', progressGoal.id);
            await updateGoalProgress(formData);
            setIsProgressOpen(false);
          }}>
            <div className="space-y-6">
              <div className="space-y-2">
                <label className="text-sm font-medium">Amount to Add</label>
                <div className="relative">
                  <span className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground text-xs">{currencySymbol}</span>
                  <Input name="addAmount" type="number" step="0.01" required className="pl-7 font-numbers" />
                </div>
              </div>
            </div>
            <div className="pt-6 mt-6 border-t border-border flex justify-end gap-2">
              <Button type="button" variant="outline" onClick={() => setIsProgressOpen(false)}>Cancel</Button>
              <Button type="submit">Add to Goal</Button>
            </div>
          </form>
        </SheetContent>
      </Sheet>
    </>
  );
}
