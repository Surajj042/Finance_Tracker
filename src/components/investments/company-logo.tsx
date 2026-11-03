"use client";

import React, { useState } from "react";
import Image from "next/image";
import { getStockLogoUrl, getTickerInitials } from "@/lib/services/sharehub-service";
import { cn } from "cn";

interface CompanyLogoProps {
  symbol: string;
  name?: string;
  size?: number;
  className?: string;
}

export function CompanyLogo({ symbol, name, size = 36, className }: CompanyLogoProps) {
  const [hasError, setHasError] = useState(false);
  const initials = getTickerInitials(symbol);
  const logoUrl = getStockLogoUrl(symbol);

  // Generate deterministic subtle background color based on ticker symbol
  const colorIndex = (symbol.charCodeAt(0) + (symbol.charCodeAt(1) || 0)) % 5;
  const colorBgs = [
    "bg-blue-500/10 text-blue-500 border-blue-500/20",
    "bg-emerald-500/10 text-emerald-500 border-emerald-500/20",
    "bg-purple-500/10 text-purple-500 border-purple-500/20",
    "bg-amber-500/10 text-amber-500 border-amber-500/20",
    "bg-indigo-500/10 text-indigo-500 border-indigo-500/20",
  ];

  if (hasError) {
    return (
      <div 
        style={{ width: size, height: size }}
        className={cn(
          "rounded-xl flex items-center justify-center font-bold tracking-tight text-xs border select-none shrink-0",
          colorBgs[colorIndex],
          className
        )}
        title={name || symbol}
      >
        {initials}
      </div>
    );
  }

  return (
    <div 
      style={{ width: size, height: size }}
      className={cn(
        "relative rounded-xl overflow-hidden bg-card/60 border border-border/80 flex items-center justify-center shrink-0 p-1",
        className
      )}
      title={name || symbol}
    >
      <Image
        src={logoUrl}
        alt={`${symbol} Logo`}
        width={size}
        height={size}
        className="object-contain w-full h-full rounded-lg"
        onError={() => setHasError(true)}
        unoptimized
      />
    </div>
  );
}

