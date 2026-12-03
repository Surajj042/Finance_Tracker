import React from "react";
import Link from "next/link";
import { getCurrentUser } from "@/utils/supabase/server";
import { redirect } from "next/navigation";
import { apiGet } from "@/lib/api/server";
import type { NepseHomePageData } from "@/types/nepse";
import { InvestmentNavHeader } from "@/components/investments/investment-nav-header";
import { MarketStatusBadge } from "@/components/investments/market-status-badge";
import { CompanyLogo } from "@/components/investments/company-logo";
import { SecuritiesScreenerTable } from "@/components/investments/securities-screener-table";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { TrendingUp, TrendingDown } from "lucide-react";
import { Money } from "@/components/ui/money";

export default async function InvestmentsMarketPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");

  // Market data is fetched and TTL-cached by the FastAPI backend (dual-tier
  // ShareHub integration moved server-side).
  const homeData = await apiGet<NepseHomePageData>("/investments/market");
  const { marketStatus, summary, subIndices, gainers, losers, allStocks } = homeData;

  const isMarketGain = marketStatus.percentageChange >= 0;
  const turnoverCrore = (summary.turnover / 10000000).toFixed(2); // 1 Crore = 10 Million
  const totalBreadth = summary.advancers + summary.decliners + summary.unchanged;
  const advancersPct = totalBreadth > 0 ? (summary.advancers / totalBreadth) * 100 : 0;
  const unchangedPct = totalBreadth > 0 ? (summary.unchanged / totalBreadth) * 100 : 0;
  const declinersPct = totalBreadth > 0 ? (summary.decliners / totalBreadth) * 100 : 0;

  return (
    <div className="space-y-8">
      {/* Shared Investment Navigation */}
      <InvestmentNavHeader stocks={allStocks} />

      {/* Hero Market Banner */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Main NEPSE Index Card */}
        <Card className="lg:col-span-2">
          <CardHeader className="pb-3 flex flex-row items-center justify-between">
            <div>
              <p className="text-xs uppercase tracking-wider text-muted-foreground font-medium">
                NEPAL STOCK EXCHANGE BENCHMARK
              </p>
              <CardTitle className="text-xl font-medium tracking-tight mt-0.5">
                NEPSE Composite Index
              </CardTitle>
            </div>
            <MarketStatusBadge status={marketStatus.status} asOf={marketStatus.asOf} />
          </CardHeader>

          <CardContent className="space-y-6">
            <div className="flex flex-wrap items-baseline gap-4">
              <span className="text-3xl sm:text-4xl md:text-5xl font-numbers font-semibold tracking-tight text-foreground">
                {marketStatus.nepseIndex.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
              </span>
              <div className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-lg text-sm font-semibold font-numbers ${
                isMarketGain ? "bg-emerald-500/10 text-emerald-800 dark:text-emerald-400" : "bg-rose-500/10 text-rose-700 dark:text-rose-400"
              }`}>
                {isMarketGain ? <TrendingUp size={16} /> : <TrendingDown size={16} />}
                <span>{isMarketGain ? "+" : ""}{marketStatus.pointChange.toFixed(2)}</span>
                <span>({isMarketGain ? "+" : ""}{marketStatus.percentageChange.toFixed(2)}%)</span>
              </div>
            </div>

            {/* Sub-Indices Horizontal Ribbon */}
            <div className="space-y-2 pt-2 border-t border-border/60">
              <p className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
                Sector Sub-Indices Performance
              </p>
              <div tabIndex={0} aria-label="Sector Sub-Indices Performance" className="flex items-center gap-3 overflow-x-auto hide-scrollbar pb-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary rounded-lg">
                {subIndices.map((sub) => {
                  const isPositive = sub.percentageChange >= 0;
                  return (
                    <div
                      key={sub.id}
                      className="shrink-0 p-3 rounded-lg border border-border/70 bg-accent/20 min-w-[140px] space-y-1 hover:border-border transition-colors"
                    >
                      <p className="text-[11px] text-muted-foreground truncate font-medium">
                        {sub.name}
                      </p>
                      <p className="text-xs font-numbers font-semibold text-foreground">
                        {sub.current.toLocaleString('en-IN', { maximumFractionDigits: 1 })}
                      </p>
                      <div className={`flex items-center gap-1 text-[10px] font-numbers font-semibold ${isPositive ? 'text-emerald-700 dark:text-emerald-400' : 'text-rose-700 dark:text-rose-400'}`}>
                        {isPositive ? "+" : ""}{sub.percentageChange.toFixed(2)}%
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </CardContent>
        </Card>

        {/* Market Breadth & Summary Card */}
        <Card className="space-y-4">
          <CardHeader className="pb-2">
            <CardTitle className="text-base font-medium">Daily Market Telemetry</CardTitle>
            <CardDescription className="text-xs">Turnover and order book breadth</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid grid-cols-2 gap-3">
              <div className="p-3 rounded-lg bg-accent/30 border border-border/60">
                <span className="text-[10px] text-muted-foreground uppercase font-semibold">Turnover</span>
                <p className="text-base font-numbers font-semibold text-foreground mt-0.5">
                  <Money major={Number(turnoverCrore) || 0} currency="NPR" numberFormatting="indian" /> <span className="text-xs font-normal text-muted-foreground">Cr</span>
                </p>
              </div>

              <div className="p-3 rounded-lg bg-accent/30 border border-border/60">
                <span className="text-[10px] text-muted-foreground uppercase font-semibold">Traded Shares</span>
                <p className="text-base font-numbers font-semibold text-foreground mt-0.5">
                  {(summary.totalShares / 1000000).toFixed(2)} <span className="text-xs font-normal text-muted-foreground">M</span>
                </p>
              </div>
            </div>

            {/* Breadth Bar */}
            <div className="space-y-2 pt-2 border-t border-border/60">
              <div className="flex justify-between items-center text-xs">
                <span className="text-muted-foreground">Market Breadth:</span>
                <span className="text-xs font-medium">
                  <span className="text-emerald-700 dark:text-emerald-400 font-semibold">{summary.advancers} Up</span> •{" "}
                  <span className="text-rose-700 dark:text-rose-400 font-semibold">{summary.decliners} Down</span> •{" "}
                  <span className="text-muted-foreground">{summary.unchanged} Flat</span>
                </span>
              </div>
              <div className="h-2 w-full rounded-full overflow-hidden flex bg-muted">
                <div
                  className="bg-emerald-500 h-full transition-all"
                  style={{ width: `${advancersPct}%` }}
                />
                <div
                  className="bg-muted-foreground/40 h-full transition-all"
                  style={{ width: `${unchangedPct}%` }}
                />
                <div
                  className="bg-rose-500 h-full transition-all"
                  style={{ width: `${declinersPct}%` }}
                />
              </div>
            </div>

            <div className="flex items-center justify-between text-xs text-muted-foreground pt-1">
              <span>Total Trades Recorded:</span>
              <span className="font-numbers font-semibold text-foreground">
                {summary.totalTransactions.toLocaleString()}
              </span>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Top Gainers & Top Losers Section */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {/* Top Gainers */}
        <Card>
          <CardHeader className="pb-3 flex flex-row items-center justify-between">
            <div className="flex items-center gap-2">
              <div className="p-1.5 rounded-lg bg-emerald-500/10 text-emerald-500">
                <TrendingUp size={16} />
              </div>
              <CardTitle className="text-base font-medium">Top Gainers</CardTitle>
            </div>
            <span className="text-xs text-muted-foreground">Highest % Delta</span>
          </CardHeader>
          <CardContent className="divide-y divide-border/40 p-0 px-6 pb-4">
            {gainers.slice(0, 5).map((stock) => (
              <Link
                key={stock.symbol}
                href={`/dashboard/investments/stocks/${stock.symbol}`}
                className="flex items-center justify-between py-3 hover:bg-accent/30 transition-colors rounded-lg px-2 group"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <CompanyLogo symbol={stock.symbol} name={stock.companyName} size={32} />
                  <div className="min-w-0">
                    <p className="font-semibold text-sm text-foreground tracking-tight group-hover:text-primary transition-colors truncate">
                      {stock.symbol}
                    </p>
                    <p className="text-[11px] text-muted-foreground truncate max-w-[160px]">
                      {stock.companyName}
                    </p>
                  </div>
                </div>

                <div className="text-right shrink-0">
                  <p className="font-numbers text-sm font-medium text-foreground">
                    <Money major={stock.ltp} currency="NPR" numberFormatting="indian" />
                  </p>
                  <p className="font-numbers text-xs font-semibold text-emerald-700 dark:text-emerald-400">
                    +{stock.percentageChange.toFixed(2)}%
                  </p>
                </div>
              </Link>
            ))}
          </CardContent>
        </Card>

        {/* Top Losers */}
        <Card>
          <CardHeader className="pb-3 flex flex-row items-center justify-between">
            <div className="flex items-center gap-2">
              <div className="p-1.5 rounded-lg bg-rose-500/10 text-rose-500">
                <TrendingDown size={16} />
              </div>
              <CardTitle className="text-base font-medium">Top Losers</CardTitle>
            </div>
            <span className="text-xs text-muted-foreground">Lowest % Delta</span>
          </CardHeader>
          <CardContent className="divide-y divide-border/40 p-0 px-6 pb-4">
            {losers.slice(0, 5).map((stock) => (
              <Link
                key={stock.symbol}
                href={`/dashboard/investments/stocks/${stock.symbol}`}
                className="flex items-center justify-between py-3 hover:bg-accent/30 transition-colors rounded-lg px-2 group"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <CompanyLogo symbol={stock.symbol} name={stock.companyName} size={32} />
                  <div className="min-w-0">
                    <p className="font-semibold text-sm text-foreground tracking-tight group-hover:text-primary transition-colors truncate">
                      {stock.symbol}
                    </p>
                    <p className="text-[11px] text-muted-foreground truncate max-w-[160px]">
                      {stock.companyName}
                    </p>
                  </div>
                </div>

                <div className="text-right shrink-0">
                  <p className="font-numbers text-sm font-medium text-foreground">
                    <Money major={stock.ltp} currency="NPR" numberFormatting="indian" />
                  </p>
                  <p className="font-numbers text-xs font-semibold text-rose-700 dark:text-rose-400">
                    {stock.percentageChange.toFixed(2)}%
                  </p>
                </div>
              </Link>
            ))}
          </CardContent>
        </Card>
      </div>

      {/* Listed Securities Mini-Screener */}
      <SecuritiesScreenerTable stocks={allStocks} />
    </div>
  );
}
