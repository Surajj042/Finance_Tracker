import React from "react";
import Link from "next/link";
import { getCurrentUser } from "@/utils/supabase/server";
import { redirect } from "next/navigation";
import { getNepseHomePageData } from "@/lib/services/sharehub-service";
import { InvestmentNavHeader } from "@/components/investments/investment-nav-header";
import { MarketStatusBadge } from "@/components/investments/market-status-badge";
import { CompanyLogo } from "@/components/investments/company-logo";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { 
  TrendingUp, TrendingDown, ArrowUpRight, ArrowRight 
} from "lucide-react";

export default async function InvestmentsMarketPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");

  const homeData = await getNepseHomePageData();
  const { marketStatus, summary, subIndices, gainers, losers, allStocks } = homeData;

  const isMarketGain = marketStatus.percentageChange >= 0;
  const turnoverCrore = (summary.turnover / 10000000).toFixed(2); // 1 Crore = 10 Million
  const totalBreadth = summary.advancers + summary.decliners + summary.unchanged;
  const advancersPct = totalBreadth > 0 ? (summary.advancers / totalBreadth) * 100 : 0;
  const unchangedPct = totalBreadth > 0 ? (summary.unchanged / totalBreadth) * 100 : 0;
  const declinersPct = totalBreadth > 0 ? (summary.decliners / totalBreadth) * 100 : 0;

  return (
    <div className="space-y-6">
      {/* Shared Investment Navigation */}
      <InvestmentNavHeader stocks={allStocks} />

      {/* Hero Market Banner */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Main NEPSE Index Card */}
        <Card className="lg:col-span-2 border-border/80 bg-card/60 backdrop-blur-sm relative overflow-hidden">
          <div className="absolute top-0 right-0 w-96 h-96 bg-primary/5 rounded-full blur-3xl pointer-events-none -mr-20 -mt-20" />
          <CardHeader className="pb-3 flex flex-row items-center justify-between">
            <div>
              <p className="text-xs uppercase tracking-wider text-muted-foreground font-semibold">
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
              <span className="text-4xl md:text-5xl font-numbers font-semibold tracking-tight text-foreground">
                {marketStatus.nepseIndex.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
              </span>
              <div className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-xl text-sm font-semibold font-numbers ${
                isMarketGain ? "bg-emerald-500/10 text-emerald-500" : "bg-rose-500/10 text-rose-500"
              }`}>
                {isMarketGain ? <TrendingUp size={16} /> : <TrendingDown size={16} />}
                <span>{isMarketGain ? "+" : ""}{marketStatus.pointChange.toFixed(2)}</span>
                <span>({isMarketGain ? "+" : ""}{marketStatus.percentageChange.toFixed(2)}%)</span>
              </div>
            </div>

            {/* Sub-Indices Horizontal Ribbon */}
            <div className="space-y-2 pt-2 border-t border-border/60">
              <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                Sector Sub-Indices Performance
              </p>
              <div className="flex items-center gap-3 overflow-x-auto hide-scrollbar pb-1">
                {subIndices.map((sub) => {
                  const isPositive = sub.percentageChange >= 0;
                  return (
                    <div
                      key={sub.id}
                      className="shrink-0 p-3 rounded-xl border border-border/70 bg-card/50 min-w-[140px] space-y-1 hover:border-border transition-colors"
                    >
                      <p className="text-[11px] text-muted-foreground truncate font-medium">
                        {sub.name}
                      </p>
                      <p className="text-xs font-numbers font-semibold text-foreground">
                        {sub.current.toLocaleString('en-IN', { maximumFractionDigits: 1 })}
                      </p>
                      <div className={`flex items-center gap-1 text-[10px] font-numbers font-semibold ${isPositive ? 'text-emerald-500' : 'text-rose-500'}`}>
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
        <Card className="border-border/80 bg-card/60 backdrop-blur-sm space-y-4">
          <CardHeader className="pb-2">
            <CardTitle className="text-base font-medium">Daily Market Telemetry</CardTitle>
            <CardDescription className="text-xs">Turnover and order book breadth</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid grid-cols-2 gap-3">
              <div className="p-3 rounded-xl bg-card border border-border/60">
                <span className="text-[10px] text-muted-foreground uppercase font-semibold">Turnover</span>
                <p className="text-base font-numbers font-semibold text-foreground mt-0.5">
                  Rs. {turnoverCrore} <span className="text-xs font-normal text-muted-foreground">Cr</span>
                </p>
              </div>

              <div className="p-3 rounded-xl bg-card border border-border/60">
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
                  <span className="text-emerald-500 font-semibold">{summary.advancers} Up</span> •{" "}
                  <span className="text-rose-500 font-semibold">{summary.decliners} Down</span> •{" "}
                  <span className="text-muted-foreground">{summary.unchanged} Flat</span>
                </span>
              </div>
              <div className="h-2 w-full rounded-full overflow-hidden flex bg-muted">
                <div 
                  className="bg-emerald-500 h-full" 
                  style={{ width: `${advancersPct}%` }} 
                />
                <div 
                  className="bg-muted-foreground/40 h-full" 
                  style={{ width: `${unchangedPct}%` }} 
                />
                <div 
                  className="bg-rose-500 h-full" 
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
        <Card className="border-border/80 bg-card/60 backdrop-blur-sm">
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
                className="flex items-center justify-between py-3 hover:bg-muted/30 transition-colors rounded-lg px-2 group"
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
                    Rs. {stock.ltp.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                  </p>
                  <p className="font-numbers text-xs font-semibold text-emerald-500">
                    +{stock.percentageChange.toFixed(2)}%
                  </p>
                </div>
              </Link>
            ))}
          </CardContent>
        </Card>

        {/* Top Losers */}
        <Card className="border-border/80 bg-card/60 backdrop-blur-sm">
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
                className="flex items-center justify-between py-3 hover:bg-muted/30 transition-colors rounded-lg px-2 group"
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
                    Rs. {stock.ltp.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                  </p>
                  <p className="font-numbers text-xs font-semibold text-rose-500">
                    {stock.percentageChange.toFixed(2)}%
                  </p>
                </div>
              </Link>
            ))}
          </CardContent>
        </Card>
      </div>

      {/* Listed Securities Mini-Screener */}
      <Card className="border-border/80 bg-card/60 backdrop-blur-sm">
        <CardHeader className="flex flex-row items-center justify-between">
          <div>
            <CardTitle className="text-base font-medium">NEPSE Listed Securities Screener</CardTitle>
            <CardDescription className="text-xs">Live traded instruments on the exchange</CardDescription>
          </div>
          <Link
            href="/dashboard/investments/portfolios"
            className="text-xs font-semibold text-primary hover:underline flex items-center gap-1"
          >
            Manage Portfolios <ArrowRight size={14} />
          </Link>
        </CardHeader>

        <CardContent className="p-0">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-muted/40 text-muted-foreground font-medium uppercase tracking-wider border-b border-border/60">
                <tr>
                  <th className="py-3 px-4">Symbol / Company</th>
                  <th className="py-3 px-4">Sector</th>
                  <th className="py-3 px-4 text-right">LTP (NPR)</th>
                  <th className="py-3 px-4 text-right">Point Change</th>
                  <th className="py-3 px-4 text-right">% Change</th>
                  <th className="py-3 px-4 text-right">Volume</th>
                  <th className="py-3 px-4 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border/40 font-numbers">
                {allStocks.map((stock) => {
                  const isPositive = stock.percentageChange >= 0;
                  return (
                    <tr key={stock.symbol} className="hover:bg-muted/20 transition-colors group">
                      <td className="py-3 px-4">
                        <Link 
                          href={`/dashboard/investments/stocks/${stock.symbol}`}
                          className="flex items-center gap-3 group-hover:text-primary transition-colors"
                        >
                          <CompanyLogo symbol={stock.symbol} name={stock.companyName} size={28} />
                          <div>
                            <span className="font-semibold text-sm text-foreground tracking-tight block">
                              {stock.symbol}
                            </span>
                            <span className="text-[11px] text-muted-foreground truncate max-w-[200px] block font-sans">
                              {stock.companyName}
                            </span>
                          </div>
                        </Link>
                      </td>
                      <td className="py-3 px-4 font-sans text-muted-foreground">
                        <Badge variant="outline" className="text-[10px] font-normal border-border/60">
                          {stock.sector}
                        </Badge>
                      </td>
                      <td className="py-3 px-4 text-right font-medium text-foreground">
                        Rs. {stock.ltp.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                      </td>
                      <td className={`py-3 px-4 text-right font-semibold ${isPositive ? 'text-emerald-500' : 'text-rose-500'}`}>
                        {isPositive ? '+' : ''}{stock.pointChange.toFixed(2)}
                      </td>
                      <td className={`py-3 px-4 text-right font-semibold ${isPositive ? 'text-emerald-500' : 'text-rose-500'}`}>
                        {isPositive ? '+' : ''}{stock.percentageChange.toFixed(2)}%
                      </td>
                      <td className="py-3 px-4 text-right text-muted-foreground">
                        {stock.volume.toLocaleString()}
                      </td>
                      <td className="py-3 px-4 text-right font-sans">
                        <Link
                          href={`/dashboard/investments/stocks/${stock.symbol}`}
                          className="inline-flex items-center gap-1 text-xs font-semibold text-primary hover:underline"
                        >
                          Details <ArrowUpRight size={12} />
                        </Link>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}

