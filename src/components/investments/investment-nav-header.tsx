"use client";

import React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { LayoutDashboard, Briefcase, Bookmark, Sparkles } from "lucide-react";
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
    <div className="flex flex-col gap-6 mb-8 shrink-0 border-b border-border pb-6">
      <div className="flex flex-col md:flex-row justify-between items-start md:items-end gap-6">
        <div>
          <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight text-foreground mb-1">
            Nepal Stock Exchange &amp; Securities
          </h1>
          <p className="text-muted-foreground text-sm">
            Live NEPSE benchmark telemetry, equity portfolios, and SEBON valuation.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3 w-full md:w-auto">
          {stocks.length > 0 && <QuickStockSearch stocks={stocks} />}
          {extraAction}
        </div>
      </div>

      {/* Segmented Sub-Navigation Tabs matching Reports & Budgets */}
      <div className="bg-muted/60 p-1 rounded-xl border border-border/60 inline-flex items-center gap-1 overflow-x-auto hide-scrollbar w-full sm:w-auto">
        {links.map((link) => {
          const active = isActive(link.href, link.exact);
          const Icon = link.icon;
          return (
            <Link
              key={link.href}
              href={link.href}
              prefetch={true}
              className={`px-3.5 py-1.5 text-xs font-medium rounded-lg transition-all whitespace-nowrap flex items-center gap-2 ${
                active
                  ? "bg-background text-foreground shadow-xs border border-border/80 font-medium"
                  : "text-muted-foreground hover:text-foreground hover:bg-background/40"
              }`}
            >
              <Icon size={14} className={active ? "text-primary" : ""} />
              <span>{link.label}</span>
            </Link>
          );
        })}
      </div>
    </div>
  );
}
