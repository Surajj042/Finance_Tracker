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

  return (
    <div className={cn("inline-flex items-center gap-2 px-3 py-1 rounded-full text-xs font-medium border backdrop-blur-sm", 
      isOpen 
        ? "bg-emerald-500/10 text-emerald-500 border-emerald-500/20" 
        : "bg-muted/40 text-muted-foreground border-border",
      className
    )}>
      <span className="relative flex h-2 w-2">
        {isOpen && (
          <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75" />
        )}
        <span className={cn("relative inline-flex rounded-full h-2 w-2", isOpen ? "bg-emerald-500" : "bg-muted-foreground/60")} />
      </span>
      <span className="tracking-wide font-semibold">
        {isOpen ? "MARKET OPEN" : "MARKET CLOSED"}
      </span>
      {asOf && (
        <span className="text-[10px] text-muted-foreground/80 font-mono hidden sm:inline">
          • {asOf}
        </span>
      )}
    </div>
  );
}

