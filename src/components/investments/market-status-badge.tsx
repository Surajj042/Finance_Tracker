"use client";

import React from "react";
import { cn } from "cn";

interface MarketStatusBadgeProps {
  status: 'OPEN' | 'CLOSED';
  asOf?: string;
  className?: string;
}

export function MarketStatusBadge({ status, asOf, className }: MarketStatusBadgeProps) {
  const isOpen = status.toUpperCase() === 'OPEN';

  let formattedAsOf = asOf;
  if (asOf && asOf.includes("T")) {
    try {
      const d = new Date(asOf);
      if (!isNaN(d.getTime())) {
        formattedAsOf = d.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
      }
    } catch {}
  }

  return (
    <div className={cn("inline-flex items-center gap-2 px-3 py-1 rounded-full text-xs font-medium border", 
      isOpen 
        ? "bg-emerald-500/10 text-emerald-800 dark:text-emerald-400 border-emerald-500/20" 
        : "bg-muted/40 text-muted-foreground border-border",
      className
    )}>
      <span className="relative flex h-2 w-2">
        {isOpen && (
          <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75" />
        )}
        <span className={cn("relative inline-flex rounded-full h-2 w-2", isOpen ? "bg-emerald-500" : "bg-muted-foreground/60")} />
      </span>
      <span className="tracking-wide font-medium">
        {isOpen ? "MARKET OPEN" : "MARKET CLOSED"}
      </span>
      {formattedAsOf && (
        <span className="text-[10px] text-muted-foreground font-mono hidden sm:inline">
          • {formattedAsOf}
        </span>
      )}
    </div>
  );
}

