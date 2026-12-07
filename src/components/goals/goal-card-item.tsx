"use client";

import React from "react";
import { motion } from "framer-motion";
import { Tag, Calendar as CalendarIcon, MoreVertical, Edit2, Trash2, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { ResponsiveContainer, PieChart as RechartsPie, Pie, Cell } from "recharts";
import { usePrivacy } from "@/hooks/use-privacy";
import { Money } from "@/components/ui/money";
import { calculateGoalProgress } from "@/lib/financial";
import { cn } from "cn";

interface GoalCardItemProps {
  goal: any;
  index: number;
  onEdit: (goal: any) => void;
  onDelete: (goal: any) => void;
  onAddMoney: (goal: any) => void;
}

export function GoalCardItem({
  goal,
  index,
  onEdit,
  onDelete,
  onAddMoney,
}: GoalCardItemProps) {
  const { isPrivacyMode, settings: privacySettings } = usePrivacy();
  return (
    <motion.div 
      initial={{ opacity: 0, scale: 0.95 }}
      animate={{ opacity: 1, scale: 1 }}
      exit={{ opacity: 0, scale: 0.95 }}
      transition={{ delay: index * 0.05, duration: 0.4 }}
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
            <Button variant="ghost" size="icon" className="absolute top-0 right-0 h-8 w-8 text-muted-foreground opacity-0 group-hover:opacity-100 transition-opacity cursor-pointer">
              <MoreVertical size={16} />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            <DropdownMenuItem onClick={() => onEdit(goal)} className="cursor-pointer">
              <Edit2 size={14} className="mr-2" /> Edit Goal
            </DropdownMenuItem>
            <DropdownMenuItem className="text-rose-500 cursor-pointer" onClick={() => onDelete(goal)}>
              <Trash2 size={14} className="mr-2" /> Delete Goal
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
      
      <div className="flex-1 flex flex-col justify-center py-4 relative z-10">
        <div className="h-32 mb-4 relative">
          <div className={cn("h-full w-full transition-[filter,opacity] duration-200 motion-reduce:transition-none", isPrivacyMode && privacySettings.blurCharts && "blur-md opacity-70 pointer-events-none select-none")}>
            <ResponsiveContainer width="100%" height="100%">
              <RechartsPie>
                <Pie
                  data={[
                    { value: goal.saved, color: goal.computedStatus === 'Completed' ? "#10B981" : "var(--primary, #5B8CFF)" },
                    { value: goal.remaining, color: "var(--border)" }
                  ]}
                  cx="50%" cy="50%" innerRadius={45} outerRadius={55}
                  startAngle={90} endAngle={-270} dataKey="value" stroke="none"
                >
                  {([0, 1]).map((_, idx) => (
                    <Cell key={`cell-${idx}`} fill={idx === 0 ? (goal.computedStatus === 'Completed' ? "#10B981" : "var(--primary, #5B8CFF)") : "var(--border)"} />
                  ))}
                </Pie>
              </RechartsPie>
            </ResponsiveContainer>
          </div>
          <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none">
            <p className="text-2xl font-medium font-numbers tracking-tight">
              {calculateGoalProgress(
                goal.targetAmount ?? goal.target_amount ?? Math.round((goal.target ?? 0) * 100),
                goal.currentAmount ?? goal.current_amount ?? Math.round((goal.saved ?? 0) * 100)
              ).percent}%
            </p>
          </div>
        </div>
        
        <div className="space-y-1">
          <div className="flex justify-between items-end">
            <span className="font-medium font-numbers text-primary text-lg"><Money cents={goal.currentAmount || 0} /></span>
            <span className="text-sm text-muted-foreground font-numbers">Target: <Money cents={goal.targetAmount || 0} /></span>
          </div>
          <div className="flex justify-between text-xs text-muted-foreground font-numbers">
            <span>Remaining: <Money cents={Math.max(0, (goal.targetAmount || 0) - (goal.currentAmount || 0))} /></span>
          </div>
        </div>
      </div>
      
      {goal.computedStatus !== 'Completed' && (
        <div className="pt-4 border-t border-border mt-auto relative z-10">
          <Button variant="secondary" className="w-full cursor-pointer" onClick={() => onAddMoney(goal)}>
            <Plus size={14} className="mr-2" /> Add Money
          </Button>
        </div>
      )}
    </motion.div>
  );
}
