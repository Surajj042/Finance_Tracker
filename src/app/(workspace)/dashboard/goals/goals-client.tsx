"use client";

import { CompactHeader } from "@/components/layout/compact-header";

import React, { useState, useMemo } from "react";
import { AnimatePresence } from "framer-motion";
import Image from "next/image";
import { Plus, Tag, Search, Filter, SortDesc, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { ProfileDropdown } from "@/components/layout/ProfileDropdown";
import { NotificationDropdown } from "@/components/notifications/NotificationDropdown";
import { GlobalSearch } from "@/components/layout/global-search";
import { PrivacyToggle } from "@/components/layout/privacy-toggle";
import { useNavPlacement } from "@/components/layout/nav-shell";
import { GoalStatsSummary } from "@/components/goals/goal-stats-summary";
import { GoalCardItem } from "@/components/goals/goal-card-item";
import { GoalFormSheet } from "@/components/goals/goal-form-sheet";
import { GoalProgressSheet } from "@/components/goals/goal-progress-sheet";
import { GoalDeleteSheet } from "@/components/goals/goal-delete-sheet";
import { calculateGoalProgress } from "@/lib/financial";

function getComputedStatus(goal: any, now = new Date()) {
  const current = goal.currentAmount ?? goal.current_amount ?? 0;
  const target = goal.targetAmount ?? goal.target_amount ?? 0;
  if (current >= target && target > 0) return "Completed";
  if (goal.deadline && new Date(goal.deadline) < now) return "Overdue";
  return "Active";
}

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

  const processedGoals = useMemo(() => {
    let result = [...goals].map(goal => {
      const current = goal.currentAmount ?? goal.current_amount ?? 0;
      const target = goal.targetAmount ?? goal.target_amount ?? 0;
      const categoryId = goal.categoryId ?? goal.category_id;
      const progress = calculateGoalProgress(target, current);
      return {
        ...goal,
        currentAmount: current,
        targetAmount: target,
        categoryId,
        computedStatus: getComputedStatus(goal),
        saved: current / 100,
        target: target / 100,
        remaining: progress.remainingCents / 100,
        percent: progress.percent,
        categoryName: categories.find(c => c.id === categoryId)?.name || 'Uncategorized'
      };
    });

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
      return new Date(b.createdAt || b.created_at).getTime() - new Date(a.createdAt || a.created_at).getTime(); // newest
    });

    return result;
  }, [goals, categories, searchQuery, filterCategory, filterStatus, sortBy]);

  // Include Active and Overdue unfunded goals consistently with SavingsGoalsWidget
  const unfundedGoals = goals.filter(g => getComputedStatus(g) !== "Completed" && g.status !== "archived");
  const totalTargetCents = unfundedGoals.reduce((sum, g) => sum + (g.targetAmount ?? g.target_amount ?? 0), 0);
  const totalSavedCents = unfundedGoals.reduce((sum, g) => sum + (g.currentAmount ?? g.current_amount ?? 0), 0);
  const remainingCents = Math.max(0, totalTargetCents - totalSavedCents);
  const totalTarget = totalTargetCents / 100;
  const totalSaved = totalSavedCents / 100;
  const remaining = remainingCents / 100;
  const completedCount = goals.filter(g => getComputedStatus(g) === "Completed").length;

  return (
    <>
      <CompactHeader placement={navPlacement} className={`h-16 border-b border-border px-4 md:px-8 flex items-center justify-between max-lg:bg-background max-lg:backdrop-blur-none bg-background/80 backdrop-blur-md z-10 shrink-0 ${navPlacement === 'top' ? 'lg:hidden' : ''}`}>
          <div className="flex items-center gap-4">
            <div className="lg:hidden">
              <Image src="/brand/icon.svg" alt="FinSpace Logo" width={32} height={32} className="rounded-full shadow-[0_0_15px_rgba(37,99,255,0.4)]" />
            </div>
            <h1 className="text-lg font-medium hidden sm:block">Goals</h1>
          </div>
          
          <div className="flex items-center gap-2 shrink-0">
            <div className="hidden min-[360px]:flex">
              <PrivacyToggle />
            </div>
            <GlobalSearch />
            <NotificationDropdown goals={goals} />
            <ProfileDropdown user={user} />
          </div>
      </CompactHeader>

      <main className="flex-1 overflow-y-auto w-full">
        <div className="px-4 sm:px-6 lg:px-8 pt-6 md:pt-8 pb-[calc(7rem+env(safe-area-inset-bottom))] lg:pb-12 max-w-7xl 2xl:max-w-[1600px] mx-auto w-full">
          <div className="flex flex-col md:flex-row justify-between items-start md:items-end gap-6 mb-8 shrink-0 border-b border-border pb-6">
            <div>
              <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight text-foreground mb-1">Savings Goals</h1>
              <p className="text-muted-foreground text-sm">Turn your plans into progress.</p>
            </div>
          
            <Button 
              onClick={() => { setSelectedGoal(null); setIsGoalOpen(true); }} 
              className="w-full md:w-auto shadow-[0_0_15px_rgba(37,99,255,0.25)] hover:shadow-[0_0_20px_rgba(37,99,255,0.4)] transition-all bg-primary text-primary-foreground cursor-pointer"
            >
              <Plus size={16} className="mr-2" /> Create Goal
            </Button>
          </div>

          <GoalStatsSummary
            totalTarget={totalTarget}
            totalSaved={totalSaved}
            remaining={remaining}
            completedCount={completedCount}
          />

          {/* Controls */}
          <div className="flex flex-wrap items-center gap-3 mb-6 bg-accent/20 p-2 rounded-xl border border-border">
            <div className="relative flex-1 min-w-0 w-full sm:w-auto sm:min-w-[200px]">
              <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
              <Input 
                placeholder="Search goals..." 
                className="pl-9 bg-background/50 border-border"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
              />
            </div>
            
            <Select value={filterStatus} onValueChange={(val) => val && setFilterStatus(val)}>
              <SelectTrigger aria-label="Filter by status" className="w-[140px] bg-background/50 border-border">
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
              <SelectTrigger aria-label="Filter by category" className="w-[150px] bg-background/50 border-border">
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
              <SelectTrigger aria-label="Sort goals" className="w-[160px] bg-background/50 border-border">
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
              <Button 
                variant="ghost" 
                size="sm" 
                onClick={() => {
                  setSearchQuery(""); setFilterCategory("all"); setFilterStatus("all"); setSortBy("newest");
                }} 
                className="text-muted-foreground cursor-pointer"
              >
                <X size={14} className="mr-1" /> Clear
              </Button>
            )}
          </div>

          {/* Grid */}
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            <AnimatePresence>
              {processedGoals.map((goal, i) => (
                <GoalCardItem
                  key={goal.id}
                  goal={goal}
                  index={i}
                  onEdit={(g) => { setSelectedGoal(g); setIsGoalOpen(true); }}
                  onDelete={(g) => { setGoalToDelete(g); setIsDeleteOpen(true); }}
                  onAddMoney={(g) => { setProgressGoal(g); setIsProgressOpen(true); }}
                />
              ))}
            </AnimatePresence>
            
            {processedGoals.length === 0 && (
              <div className="col-span-full flex flex-col items-center justify-center text-center text-muted-foreground p-12 bg-card/20 rounded-2xl border border-border border-dashed">
                <Image src="/illustrations/empty-goals.svg" alt="No goals" width={160} height={160} className="mb-4 opacity-80" />
                <h3 className="text-xl font-medium text-foreground mb-2">No goals found</h3>
                <p className="max-w-sm mb-6">You don&apos;t have any savings goals matching these criteria. Start by creating a new goal.</p>
                <Button onClick={() => { setSelectedGoal(null); setIsGoalOpen(true); }} className="bg-primary text-primary-foreground cursor-pointer">
                  <Plus size={16} className="mr-2" /> Create Goal
                </Button>
              </div>
            )}
          </div>
        </div>
      </main>

      <GoalFormSheet
        open={isGoalOpen}
        onOpenChange={setIsGoalOpen}
        selectedGoal={selectedGoal}
        categories={categories}
      />

      <GoalProgressSheet
        open={isProgressOpen}
        onOpenChange={setIsProgressOpen}
        progressGoal={progressGoal}
      />

      <GoalDeleteSheet
        open={isDeleteOpen}
        onOpenChange={setIsDeleteOpen}
        goalToDelete={goalToDelete}
      />
    </>
  );
}
