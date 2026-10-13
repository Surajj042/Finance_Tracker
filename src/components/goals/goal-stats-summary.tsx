"use client";

import React from "react";
import { Wallet, Tag, Check } from "lucide-react";

interface GoalStatsSummaryProps {
  totalTarget: number;
  totalSaved: number;
  remaining: number;
  completedCount: number;
}

export function GoalStatsSummary({
  totalTarget,
  totalSaved,
  remaining,
  completedCount,
}: GoalStatsSummaryProps) {
  return (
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
  );
}

function TargetIcon() {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <circle cx="12" cy="12" r="10"/>
      <circle cx="12" cy="12" r="6"/>
      <circle cx="12" cy="12" r="2"/>
    </svg>
  );
}
