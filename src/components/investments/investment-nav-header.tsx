"use client";

import React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { LayoutDashboard, Briefcase, Bookmark, Sparkles, Plus } from "lucide-react";
import { QuickStockSearch } from "./quick-stock-search";
import { StockPrice } from "@/types/nepse";

interface InvestmentNavHeaderProps {
  stocks?: StockPrice[];
  extraAction?: React.ReactNode;
}

export function InvestmentNavHeader({ stocks = [], extraAction }: InvestmentNavHeaderProps) {
  const pathname = usePathname();

  const links = [
    { href: "/dashboard/investments", label: "Market Overview", icon: LayoutDashboard, exact: true },
    { href: "/dashboard/investments/portfolios", label: "My Portfolios", icon: Briefcase, exact: false },
    { href: "/dashboard/investments/watchlists", label: "Watchlists", icon: Bookmark, exact: false },
    { href: "/dashboard/investments/ipo", label: "IPO Tracker", icon: Sparkles, exact: false },
  ];

  const isActive = (href: string, exact: boolean) => {
    if (exact) return pathname === href;
    return pathname === href || pathname.startsWith(`${href}/`);
  };

  return (
    <div className="space-y-4 border-b border-border/60 pb-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <span className="text-[10px] uppercase font-bold tracking-widest text-primary bg-primary/10 px-2 py-0.5 rounded-md border border-primary/20">
              NEPSE INTELLIGENCE
            </span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-serif font-normal tracking-tight text-foreground mt-1">
            Nepal Stock Exchange & Securities
          </h1>
        </div>

        <div className="flex items-center gap-3">
          {stocks.length > 0 && <QuickStockSearch stocks={stocks} />}
          {extraAction}
        </div>
      </div>

      {/* Sub-Navigation Tabs */}
      <div className="flex items-center gap-1 overflow-x-auto hide-scrollbar pt-1">
        {links.map((link) => {
          const active = isActive(link.href, link.exact);
          const Icon = link.icon;
          return (
            <Link
              key={link.href}
              href={link.href}
              className={`flex items-center gap-2 px-3.5 py-1.5 rounded-xl text-xs font-semibold whitespace-nowrap transition-all ${
                active
                  ? "bg-primary text-primary-foreground shadow-sm shadow-primary/20"
                  : "text-muted-foreground hover:text-foreground hover:bg-muted/50"
              }`}
            >
              <Icon size={14} />
              <span>{link.label}</span>
            </Link>
          );
        })}
      </div>
    </div>
  );
}

