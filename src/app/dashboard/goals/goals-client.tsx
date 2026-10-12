"use client";

import React, { useState, useMemo } from "react";
import { motion, AnimatePresence } from "framer-motion";
import Image from "next/image";
import { 
  Plus, Tag, Check, Calendar as CalendarIcon, MoreVertical, Edit2, Trash2, Search, Filter, SortDesc, X, Wallet, Bell
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { ProfileDropdown } from "@/components/layout/ProfileDropdown";
import { NotificationDropdown } from "@/components/notifications/NotificationDropdown";
import { GlobalSearch } from "@/components/layout/global-search";
import { useNavPlacement } from "@/components/layout/nav-shell";
import { ResponsiveContainer, PieChart as RechartsPie, Pie, Cell } from "recharts";
import { saveGoal, updateGoalProgress, deleteGoal } from "../actions";

export default function GoalsClient({ goals, categories, user }: { goals: any[], categories: any[], user?: any }) {
  const { navPlacement } = useNavPlacement();
  const [isGoalOpen, setIsGoalOpen] = useState(false);
  const [selectedGoal, setSelectedGoal] = useState<any>(null);
  
  const [isProgressOpen, setIsProgressOpen] = useState(false);
  const [progressGoal, setProgressGoal] = useState<any>(null);
  
  const [isDeleteOpen, setIsDeleteOpen] = useState(false);
  const [goalToDelete, setGoalToDelete] = useState<any>(null);

  const [searchQuery, setSearchQuery] = useState("");
  const [filterCategory, setFilterCategory] = useState("all");
  const [filterStatus, setFilterStatus] = useState("all");
  const [sortBy, setSortBy] = useState("newest");

  const now = new Date();

  const getComputedStatus = (goal: any) => {
    if (goal.currentAmount >= goal.targetAmount) return "Completed";
    if (goal.deadline && new Date(goal.deadline) < now) return "Overdue";
    return "Active";
  };

  const processedGoals = useMemo(() => {
    let result = [...goals].map(goal => ({
      ...goal,
      computedStatus: getComputedStatus(goal),
      saved: goal.currentAmount / 100,
      target: goal.targetAmount / 100,
      remaining: Math.max(0, (goal.targetAmount - goal.currentAmount) / 100),
      percent: goal.targetAmount > 0 ? Math.min((goal.currentAmount / goal.targetAmount) * 100, 100) : 0,
      categoryName: categories.find(c => c.id === goal.categoryId)?.name || 'Uncategorized'
    }));

    if (searchQuery) {
      result = result.filter(g => g.name.toLowerCase().includes(searchQuery.toLowerCase()));
    }
    if (filterCategory !== "all") {
      result = result.filter(g => g.categoryId === filterCategory);
    }
    if (filterStatus !== "all") {
      result = result.filter(g => g.computedStatus.toLowerCase() === filterStatus.toLowerCase());
    }

    result.sort((a, b) => {
      if (sortBy === "target-desc") return b.target - a.target;
      if (sortBy === "target-asc") return a.target - b.target;
      if (sortBy === "progress-desc") return b.percent - a.percent;
      if (sortBy === "date-asc" && a.deadline && b.deadline) return new Date(a.deadline).getTime() - new Date(b.deadline).getTime();
      return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(); // newest
    });

    return result;
  }, [goals, categories, searchQuery, filterCategory, filterStatus, sortBy]);

  const totalTarget = goals.filter(g => getComputedStatus(g) === "Active").reduce((sum, g) => sum + (g.targetAmount / 100), 0);
  const totalSaved = goals.filter(g => getComputedStatus(g) === "Active").reduce((sum, g) => sum + (g.currentAmount / 100), 0);
  const remaining = Math.max(0, totalTarget - totalSaved);
  const completedCount = goals.filter(g => getComputedStatus(g) === "Completed").length;

  return (
    <div className="flex-1 flex flex-col min-w-0">
      {navPlacement === 'side' && (
        <header className="h-16 border-b border-border px-4 md:px-8 flex items-center justify-between bg-background/80 backdrop-blur-md z-10 shrink-0">
          <div className="flex items-center gap-4">
            <div className="md:hidden">
              <Image src="/brand/icon.svg" alt="FinSpace Logo" width={32} height={32} className="rounded-full shadow-[0_0_15px_rgba(37,99,255,0.4)]" />
            </div>
            <h1 className="text-lg font-medium hidden sm:block">Goals</h1>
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
        <div className="flex flex-col md:flex-row justify-between items-start md:items-end gap-6 mb-8 shrink-0 border-b border-border pb-6">
          <div>
            <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight text-foreground mb-1">Savings Goals</h1>
            <p className="text-muted-foreground text-sm">Turn your plans into progress.</p>
          </div>
        
        <Button onClick={() => { setSelectedGoal(null); setIsGoalOpen(true); }} className="w-full md:w-auto shadow-[0_0_15px_rgba(37,99,255,0.25)] hover:shadow-[0_0_20px_rgba(37,99,255,0.4)] transition-all bg-primary text-primary-foreground">
          <Plus size={16} className="mr-2" /> Create Goal
        </Button>
      </div>

      {/* Summary Metrics */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-8">
        <div className="bg-card/30 border border-border rounded-xl p-4 md:p-5 flex flex-col">
          <span className="text-xs text-muted-foreground uppercase tracking-widest mb-2 flex items-center gap-2">
            <TargetIcon /> Total Target
          </span>
          <span className="text-2xl md:text-3xl font-medium font-numbers truncate">
            ${totalTarget.toLocaleString(undefined, {minimumFractionDigits: 2, maximumFractionDigits: 2})}
          </span>
        </div>
        <div className="bg-card/30 border border-border rounded-xl p-4 md:p-5 flex flex-col">
          <span className="text-xs text-muted-foreground uppercase tracking-widest mb-2 flex items-center gap-2">
            <Wallet size={14} /> Total Saved
          </span>
          <span className="text-2xl md:text-3xl font-medium font-numbers text-primary truncate">
            ${totalSaved.toLocaleString(undefined, {minimumFractionDigits: 2, maximumFractionDigits: 2})}
          </span>
        </div>
        <div className="bg-card/30 border border-border rounded-xl p-4 md:p-5 flex flex-col">
          <span className="text-xs text-muted-foreground uppercase tracking-widest mb-2 flex items-center gap-2">
            <Tag size={14} /> Remaining
          </span>
          <span className="text-2xl md:text-3xl font-medium font-numbers truncate">
            ${remaining.toLocaleString(undefined, {minimumFractionDigits: 2, maximumFractionDigits: 2})}
          </span>
        </div>
        <div className="bg-card/30 border border-border rounded-xl p-4 md:p-5 flex flex-col">
          <span className="text-xs text-muted-foreground uppercase tracking-widest mb-2 flex items-center gap-2">
            <Check size={14} /> Completed
          </span>
          <span className="text-2xl md:text-3xl font-medium font-numbers truncate">
            {completedCount}
          </span>
        </div>
      </div>

      {/* Controls */}
      <div className="flex flex-wrap items-center gap-3 mb-6 bg-accent/20 p-2 rounded-xl border border-border">
        <div className="relative flex-1 min-w-[200px]">
          <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
          <Input 
            placeholder="Search goals..." 
            className="pl-9 bg-background/50 border-border"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
          />
        </div>
        
        <Select value={filterStatus} onValueChange={(val) => val && setFilterStatus(val)}>
          <SelectTrigger className="w-[140px] bg-background/50 border-border">
            <div className="flex items-center gap-2"><Filter size={14}/> <SelectValue placeholder="Status" /></div>
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All Statuses</SelectItem>
            <SelectItem value="active">Active</SelectItem>
            <SelectItem value="completed">Completed</SelectItem>
            <SelectItem value="overdue">Overdue</SelectItem>
          </SelectContent>
        </Select>

        <Select value={filterCategory} onValueChange={(val) => val && setFilterCategory(val)}>
          <SelectTrigger className="w-[150px] bg-background/50 border-border">
            <div className="flex items-center gap-2"><Tag size={14}/> <SelectValue placeholder="Category" /></div>
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All Categories</SelectItem>
            {categories.filter(c => c.type === 'expense').map(c => (
              <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>
            ))}
          </SelectContent>
        </Select>

        <Select value={sortBy} onValueChange={(val) => val && setSortBy(val)}>
          <SelectTrigger className="w-[160px] bg-background/50 border-border">
            <div className="flex items-center gap-2"><SortDesc size={14}/> <SelectValue placeholder="Sort by" /></div>
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="newest">Newest First</SelectItem>
            <SelectItem value="target-desc">Target Amount (High-Low)</SelectItem>
            <SelectItem value="target-asc">Target Amount (Low-High)</SelectItem>
            <SelectItem value="progress-desc">Progress %</SelectItem>
            <SelectItem value="date-asc">Target Date</SelectItem>
          </SelectContent>
        </Select>

        {(searchQuery || filterCategory !== "all" || filterStatus !== "all" || sortBy !== "newest") && (
          <Button variant="ghost" size="sm" onClick={() => {
            setSearchQuery(""); setFilterCategory("all"); setFilterStatus("all"); setSortBy("newest");
          }} className="text-muted-foreground">
            <X size={14} className="mr-1" /> Clear
          </Button>
        )}
      </div>

      {/* Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
        <AnimatePresence>
          {processedGoals.map((goal, i) => (
            <motion.div 
              key={goal.id}
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              transition={{ delay: i * 0.05, duration: 0.4 }}
              className={`bg-card/30 border border-border rounded-2xl p-6 relative overflow-hidden group hover:bg-card/50 transition-colors flex flex-col ${goal.computedStatus === 'Completed' ? 'opacity-80' : ''}`}
            >
              <div className="flex justify-between items-start mb-4 relative z-10">
                <div className="pr-8">
                  <div className="flex items-center gap-2 mb-1">
                    <h3 className="font-medium text-lg truncate">{goal.name}</h3>
                    {goal.computedStatus === 'Completed' && <span className="bg-emerald-500/10 text-emerald-500 text-[10px] px-1.5 py-0.5 rounded font-medium uppercase tracking-wider">Done</span>}
                    {goal.computedStatus === 'Overdue' && <span className="bg-rose-500/10 text-rose-500 text-[10px] px-1.5 py-0.5 rounded font-medium uppercase tracking-wider">Overdue</span>}
                  </div>
                  {goal.description && <p className="text-sm text-muted-foreground line-clamp-1 mb-2">{goal.description}</p>}
                  <div className="flex flex-wrap items-center gap-3 text-xs text-muted-foreground">
                    <span className="flex items-center gap-1.5"><Tag size={12} /> {goal.categoryName}</span>
                    {goal.deadline && (
                      <span className={`flex items-center gap-1.5 ${goal.computedStatus === 'Overdue' ? 'text-rose-500' : ''}`}>
                        <CalendarIcon size={12} /> {new Date(goal.deadline).toLocaleDateString()}
                      </span>
                    )}
                  </div>
                </div>
                
                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <Button variant="ghost" size="icon" className="absolute top-0 right-0 h-8 w-8 text-muted-foreground opacity-0 group-hover:opacity-100 transition-opacity">
                      <MoreVertical size={16} />
                    </Button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end">
                    <DropdownMenuItem onClick={() => { setSelectedGoal(goal); setIsGoalOpen(true); }}>
                      <Edit2 size={14} className="mr-2" /> Edit Goal
                    </DropdownMenuItem>
                    <DropdownMenuItem className="text-rose-500" onClick={() => { setGoalToDelete(goal); setIsDeleteOpen(true); }}>
                      <Trash2 size={14} className="mr-2" /> Delete Goal
                    </DropdownMenuItem>
                  </DropdownMenuContent>
                </DropdownMenu>
              </div>
              
              <div className="flex-1 flex flex-col justify-center py-4 relative z-10">
                <div className="h-32 mb-4 relative">
                  <ResponsiveContainer width="100%" height="100%">
                    <RechartsPie>
                      <Pie
                        data={[
                          { value: goal.saved, color: goal.computedStatus === 'Completed' ? "#10b981" : "#2563FF" },
                          { value: goal.remaining, color: "rgba(255,255,255,0.05)" }
                        ]}
                        cx="50%" cy="50%" innerRadius={45} outerRadius={55}
                        startAngle={90} endAngle={-270} dataKey="value" stroke="none"
                      >
                        {([0, 1]).map((_, index) => (
                          <Cell key={`cell-${index}`} fill={index === 0 ? (goal.computedStatus === 'Completed' ? "#10b981" : "#2563FF") : "rgba(255,255,255,0.05)"} />
                        ))}
                      </Pie>
                    </RechartsPie>
                  </ResponsiveContainer>
                  <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none">
                    <p className="text-2xl font-medium font-numbers tracking-tight">{goal.percent.toFixed(0)}%</p>
                  </div>
                </div>
                
                <div className="space-y-1">
                  <div className="flex justify-between items-end">
                    <span className="font-medium font-numbers text-primary text-lg">${goal.saved.toLocaleString(undefined, {minimumFractionDigits:2, maximumFractionDigits:2})}</span>
                    <span className="text-sm text-muted-foreground font-numbers">Target: ${goal.target.toLocaleString(undefined, {minimumFractionDigits:2, maximumFractionDigits:2})}</span>
                  </div>
                  <div className="flex justify-between text-xs text-muted-foreground font-numbers">
                    <span>Remaining: ${goal.remaining.toLocaleString(undefined, {minimumFractionDigits:2, maximumFractionDigits:2})}</span>
                  </div>
                </div>
              </div>
              
              {goal.computedStatus !== 'Completed' && (
                <div className="pt-4 border-t border-border mt-auto relative z-10">
                  <Button variant="secondary" className="w-full" onClick={() => { setProgressGoal(goal); setIsProgressOpen(true); }}>
                    <Plus size={14} className="mr-2" /> Add Money
                  </Button>
                </div>
              )}
            </motion.div>
          ))}
        </AnimatePresence>
        
        {processedGoals.length === 0 && (
          <div className="col-span-full flex flex-col items-center justify-center text-center text-muted-foreground p-12 bg-card/20 rounded-2xl border border-border border-dashed">
            <Image src="/illustrations/empty-goals.svg" alt="No goals" width={160} height={160} className="mb-4 opacity-80" />
            <h3 className="text-xl font-medium text-foreground mb-2">No goals found</h3>
            <p className="max-w-sm mb-6">You don&apos;t have any savings goals matching these criteria. Start by creating a new goal.</p>
            <Button onClick={() => { setSelectedGoal(null); setIsGoalOpen(true); }} className="bg-primary text-primary-foreground">
              <Plus size={16} className="mr-2" /> Create Goal
            </Button>
          </div>
        )}
        </div>
      </div>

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
                <label className="text-sm font-medium">Goal Name <span className="text-rose-500">*</span></label>
                <Input name="name" defaultValue={selectedGoal?.name || ''} required placeholder="e.g. Emergency Fund" />
              </div>
              <div className="space-y-2">
                <label className="text-sm font-medium">Target Amount <span className="text-rose-500">*</span></label>
                <Input name="targetAmount" type="number" step="0.01" min="0.01" defaultValue={selectedGoal ? selectedGoal.targetAmount / 100 : ''} required placeholder="0.00" />
              </div>
              {!selectedGoal && (
                <div className="space-y-2">
                  <label className="text-sm font-medium text-muted-foreground">Initial Saved Amount (Optional)</label>
                  <Input name="currentAmount" type="number" step="0.01" min="0" defaultValue="0" />
                </div>
              )}
              <div className="space-y-2">
                <label className="text-sm font-medium">Category</label>
                <Select name="categoryId" defaultValue={selectedGoal?.categoryId || undefined}>
                  <SelectTrigger><SelectValue placeholder="Select Category" /></SelectTrigger>
                  <SelectContent>
                    {categories.filter(c => c.type === 'expense').map(c => (
                      <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <label className="text-sm font-medium">Target Date</label>
                <Input name="deadline" type="date" defaultValue={selectedGoal?.deadline ? new Date(selectedGoal.deadline).toISOString().split('T')[0] : ''} />
              </div>
              <div className="space-y-2">
                <label className="text-sm font-medium">Description</label>
                <Input name="description" defaultValue={selectedGoal?.description || ''} placeholder="Brief description..." />
              </div>
            </div>
            <div className="pt-6 mt-6 border-t border-border flex justify-end gap-2">
              <Button type="button" variant="outline" onClick={() => setIsGoalOpen(false)}>Cancel</Button>
              <Button type="submit">{selectedGoal ? 'Save Changes' : 'Create Goal'}</Button>
            </div>
          </form>
        </SheetContent>
      </Sheet>

      {/* Add Progress Sheet */}
      <Sheet open={isProgressOpen} onOpenChange={setIsProgressOpen}>
        <SheetContent className="bg-background border-border sm:max-w-md w-full p-0 flex flex-col">
          <div className="p-6 border-b border-border">
            <SheetHeader>
              <SheetTitle className="text-xl">Add Money</SheetTitle>
              <p className="text-sm text-muted-foreground mt-1">
                Contribute to {progressGoal?.name}
              </p>
            </SheetHeader>
          </div>
          <form className="p-6 flex-1 overflow-y-auto" action={async (formData) => {
            if(progressGoal) formData.append('id', progressGoal.id);
            await updateGoalProgress(formData);
            setIsProgressOpen(false);
          }}>
            <div className="bg-accent/20 border border-border p-4 rounded-lg mb-6 flex justify-between items-center">
              <div>
                <p className="text-xs text-muted-foreground uppercase tracking-wider mb-1">Current Progress</p>
                <p className="font-medium font-numbers text-lg">{progressGoal?.percent.toFixed(1)}%</p>
              </div>
              <div className="text-right">
                <p className="text-xs text-muted-foreground uppercase tracking-wider mb-1">Remaining</p>
                <p className="font-medium font-numbers text-lg">${progressGoal?.remaining.toLocaleString(undefined, {minimumFractionDigits:2, maximumFractionDigits:2})}</p>
              </div>
            </div>
            
            <div className="space-y-6">
              <div className="space-y-2">
                <label className="text-sm font-medium">Contribution Amount <span className="text-rose-500">*</span></label>
                <Input name="addAmount" type="number" step="0.01" min="0.01" required placeholder="0.00" />
              </div>
              <div className="space-y-2">
                <label className="text-sm font-medium">Date</label>
                <Input name="date" type="date" defaultValue={new Date().toISOString().split('T')[0]} />
              </div>
              <div className="space-y-2">
                <label className="text-sm font-medium">Note (Optional)</label>
                <Input name="note" placeholder="What's this for?" />
              </div>
            </div>
            <div className="pt-6 mt-6 border-t border-border flex justify-end gap-2">
              <Button type="button" variant="outline" onClick={() => setIsProgressOpen(false)}>Cancel</Button>
              <Button type="submit">Confirm Contribution</Button>
            </div>
          </form>
        </SheetContent>
      </Sheet>

      {/* Delete Confirmation Sheet */}
      <Sheet open={isDeleteOpen} onOpenChange={setIsDeleteOpen}>
        <SheetContent className="bg-background border-border sm:max-w-md w-full p-0 flex flex-col">
          <div className="p-6 border-b border-border">
            <SheetHeader>
              <SheetTitle className="text-xl text-rose-500">Delete Goal</SheetTitle>
            </SheetHeader>
          </div>
          <div className="p-6 flex-1 overflow-y-auto">
            <p className="mb-4">Are you sure you want to delete <strong>{goalToDelete?.name}</strong>?</p>
            <p className="text-sm text-muted-foreground mb-6">
              Deleting this goal will remove it from your savings dashboard. 
              This action will not delete any related financial transactions from your main accounts.
            </p>
            <div className="pt-6 mt-6 border-t border-border flex justify-end gap-2">
              <Button type="button" variant="outline" onClick={() => setIsDeleteOpen(false)}>Cancel</Button>
              <Button type="button" variant="destructive" onClick={async () => {
                if (goalToDelete) {
                  await deleteGoal(goalToDelete.id);
                  setIsDeleteOpen(false);
                }
              }}>Delete Goal</Button>
            </div>
          </div>
        </SheetContent>
      </Sheet>
    </div>
    </div>
  );
}

function TargetIcon() {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="12" r="10"/><circle cx="12" cy="12" r="6"/><circle cx="12" cy="12" r="2"/></svg>
  )
}
