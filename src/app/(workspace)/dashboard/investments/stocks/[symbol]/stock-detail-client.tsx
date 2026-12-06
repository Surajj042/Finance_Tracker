"use client";

import React, { useState } from "react";
import Link from "next/link";
import { ArrowLeft, Bookmark, BookmarkCheck, Plus, TrendingUp, TrendingDown, Calendar, FileText } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { CompanyLogo } from "@/components/investments/company-logo";
import { StockPriceChart } from "@/components/investments/stock-price-chart";
import { BuySellStockDialog } from "@/components/investments/buy-sell-stock-dialog";
import { StockPrice, StockFundamentals, DividendRecord, Announcement, OHLCVData } from "@/types/nepse";
import { addWatchlistItem } from "@/app/(workspace)/dashboard/investments/actions";
import { toast } from "sonner";
import { Money } from "@/components/ui/money";

interface StockDetailClientProps {
  stock: StockPrice;
  fundamentals: StockFundamentals;
  dividends: DividendRecord[];
  announcements: Announcement[];
  initialChartData: OHLCVData[];
  userPortfolios: Array<{ id: string; name: string }>;
  userWatchlists: Array<{ id: string; name: string }>;
  isBookmarked: boolean;
}

export function StockDetailClient({
  stock,
  fundamentals,
  dividends,
  announcements,
  initialChartData,
  userPortfolios,
  userWatchlists,
  isBookmarked: initialIsBookmarked,
}: StockDetailClientProps) {
  const [isBookmarked, setIsBookmarked] = useState(initialIsBookmarked);
  const [chartData] = useState<OHLCVData[]>(initialChartData);
  const [timeframe, setTimeframe] = useState("1M");
  const [isWatchlistLoading, setIsWatchlistLoading] = useState(false);

  const isPositive = stock.percentageChange >= 0;

  const handleToggleWatchlist = async () => {
    if (userWatchlists.length === 0) {
      toast.error("Please create a watchlist first.");
      return;
    }

    try {
      setIsWatchlistLoading(true);
      const fd = new FormData();
      fd.append("watchlistId", userWatchlists[0].id);
      fd.append("symbol", stock.symbol);
      await addWatchlistItem(fd);
      setIsBookmarked(true);
      toast.success(`Added ${stock.symbol} to "${userWatchlists[0].name}"`);
    } catch {
      toast.error("Failed to update watchlist");
    } finally {
      setIsWatchlistLoading(false);
    }
  };

  const handleTimeframeChange = async (newTf: string) => {
    setTimeframe(newTf);
    // In a real app we can fetch dynamic timeframe data; for now we can filter/slice initial data or simulate
  };

  return (
    <div className="space-y-8">
      {/* Back button and breadcrumb */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link
          href="/dashboard/investments"
          className="text-xs uppercase tracking-wider font-medium text-muted-foreground hover:text-foreground flex items-center gap-2 transition-colors"
        >
          <ArrowLeft size={14} /> Back to Market Overview
        </Link>
        <div className="flex flex-wrap items-center gap-2">
          {userWatchlists.length > 0 && (
            <Button
              variant="outline"
              size="sm"
              onClick={handleToggleWatchlist}
              disabled={isWatchlistLoading || isBookmarked}
              className="text-xs gap-1.5 rounded-xl h-8 border-border"
            >
              {isBookmarked ? (
                <>
                  <BookmarkCheck size={14} className="text-emerald-500" />
                  <span>On Watchlist</span>
                </>
              ) : (
                <>
                  <Bookmark size={14} />
                  <span>Add to Watchlist</span>
                </>
              )}
            </Button>
          )}

          <BuySellStockDialog
            portfolios={userPortfolios}
            defaultSymbol={stock.symbol}
            stocks={[stock]}
            trigger={
              <Button size="sm" className="bg-primary text-primary-foreground font-semibold rounded-xl text-xs gap-1.5 h-8">
                <Plus size={14} />
                <span>Add to Portfolio</span>
              </Button>
            }
          />
        </div>
      </div>

      {/* Stock Hero Banner */}
      <div className="p-4 sm:p-6 rounded-2xl border border-border/80 bg-card flex flex-col md:flex-row md:items-center justify-between gap-6">
        <div className="flex items-start gap-3 sm:gap-4 min-w-0">
          <CompanyLogo symbol={stock.symbol} name={stock.companyName} size={54} />
          <div className="space-y-1 min-w-0">
            <div className="flex flex-wrap items-center gap-2.5">
              <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-foreground">
                {stock.symbol}
              </h1>
              <Badge variant="outline" className="text-xs font-normal border-border">
                {stock.sector}
              </Badge>
            </div>
            <p className="text-sm text-muted-foreground font-light max-w-md">
              {stock.companyName}
            </p>
          </div>
        </div>

        <div className="text-left md:text-right space-y-1">
          <p className="text-xs uppercase tracking-wider text-muted-foreground font-semibold">
            Last Traded Price (LTP)
          </p>
          <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1 md:justify-end">
            <span className="text-3xl sm:text-4xl font-numbers font-bold text-foreground">
              <Money major={stock.ltp} currency="NPR" numberFormatting="indian" variant="display" />
            </span>
            <div className={`inline-flex items-center gap-1 font-numbers text-sm font-semibold ${
              isPositive ? "text-emerald-700 dark:text-emerald-400" : "text-rose-700 dark:text-rose-400"
            }`}>
              {isPositive ? <TrendingUp size={16} /> : <TrendingDown size={16} />}
              <span>{isPositive ? "+" : ""}{stock.pointChange.toFixed(2)}</span>
              <span>({isPositive ? "+" : ""}{stock.percentageChange.toFixed(2)}%)</span>
            </div>
          </div>
        </div>
      </div>

      {/* OHLCV Metrics Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-3">
        <div className="p-3 rounded-xl border border-border/60 bg-card/40">
          <span className="text-[10px] text-muted-foreground uppercase font-semibold">Open</span>
          <p className="text-sm font-numbers font-semibold text-foreground mt-0.5">
            <Money major={stock.open} currency="NPR" numberFormatting="indian" />
          </p>
        </div>
        <div className="p-3 rounded-xl border border-border/60 bg-card/40">
          <span className="text-[10px] text-muted-foreground uppercase font-semibold">High</span>
          <p className="text-sm font-numbers font-semibold text-emerald-700 dark:text-emerald-400 mt-0.5">
            <Money major={stock.high} currency="NPR" numberFormatting="indian" />
          </p>
        </div>
        <div className="p-3 rounded-xl border border-border/60 bg-card/40">
          <span className="text-[10px] text-muted-foreground uppercase font-semibold">Low</span>
          <p className="text-sm font-numbers font-semibold text-rose-700 dark:text-rose-400 mt-0.5">
            <Money major={stock.low} currency="NPR" numberFormatting="indian" />
          </p>
        </div>
        <div className="p-3 rounded-xl border border-border/60 bg-card/40">
          <span className="text-[10px] text-muted-foreground uppercase font-semibold">Prev. Close</span>
          <p className="text-sm font-numbers font-semibold text-foreground mt-0.5">
            <Money major={stock.previousClose} currency="NPR" numberFormatting="indian" />
          </p>
        </div>
        <div className="p-3 rounded-xl border border-border/60 bg-card/40">
          <span className="text-[10px] text-muted-foreground uppercase font-semibold">Volume</span>
          <p className="text-sm font-numbers font-semibold text-foreground mt-0.5">
            {stock.volume.toLocaleString()}
          </p>
        </div>
        <div className="p-3 rounded-xl border border-border/60 bg-card/40">
          <span className="text-[10px] text-muted-foreground uppercase font-semibold">Turnover</span>
          <p className="text-sm font-numbers font-semibold text-foreground mt-0.5">
            <Money major={stock.turnover / 100000} currency="NPR" numberFormatting="indian" decimalPrecision={1} />L
          </p>
        </div>
        <div className="p-3 rounded-xl border border-border/60 bg-card/40">
          <span className="text-[10px] text-muted-foreground uppercase font-semibold">Trades</span>
          <p className="text-sm font-numbers font-semibold text-foreground mt-0.5">
            {stock.transactions.toLocaleString()}
          </p>
        </div>
      </div>

      {/* Interactive Price & Volume Chart */}
      <Card className="border-border/80 bg-card p-6">
        <CardHeader className="p-0 pb-4">
          <CardTitle className="text-base font-medium">Historical & Intraday Technical Chart</CardTitle>
          <CardDescription className="text-xs">Price dynamics powered by ShareHub Nepal feeds</CardDescription>
        </CardHeader>
        <CardContent className="p-0">
          <StockPriceChart
            data={chartData}
            symbol={stock.symbol}
            onTimeframeChange={handleTimeframeChange}
            activeTimeframe={timeframe}
          />
        </CardContent>
      </Card>

      {/* 8-Tile Fundamental Ratios Grid */}
      <div className="space-y-3">
        <h2 className="text-base font-medium text-foreground tracking-tight">
          Key Fundamental Valuation Ratios
        </h2>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
          <Card className="border-border/70 bg-card/50">
            <CardHeader className="pb-1 pt-4 px-4">
              <span className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">Earnings Per Share (EPS)</span>
            </CardHeader>
            <CardContent className="px-4 pb-4">
              <p className="text-xl font-numbers font-semibold text-foreground">
                <Money major={fundamentals.eps} currency="NPR" numberFormatting="indian" />
              </p>
              <p className="text-[10px] text-muted-foreground mt-0.5">Annualized TTM</p>
            </CardContent>
          </Card>

          <Card className="border-border/70 bg-card/50">
            <CardHeader className="pb-1 pt-4 px-4">
              <span className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">Price-to-Earnings (P/E)</span>
            </CardHeader>
            <CardContent className="px-4 pb-4">
              <p className="text-xl font-numbers font-semibold text-foreground">
                {fundamentals.pe.toFixed(2)}x
              </p>
              <p className="text-[10px] text-muted-foreground mt-0.5">Market multiple</p>
            </CardContent>
          </Card>

          <Card className="border-border/70 bg-card/50">
            <CardHeader className="pb-1 pt-4 px-4">
              <span className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">Book Value per Share</span>
            </CardHeader>
            <CardContent className="px-4 pb-4">
              <p className="text-xl font-numbers font-semibold text-foreground">
                <Money major={fundamentals.bookValue} currency="NPR" numberFormatting="indian" />
              </p>
              <p className="text-[10px] text-muted-foreground mt-0.5">Net tangible assets</p>
            </CardContent>
          </Card>

          <Card className="border-border/70 bg-card/50">
            <CardHeader className="pb-1 pt-4 px-4">
              <span className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">Price-to-Book (P/B)</span>
            </CardHeader>
            <CardContent className="px-4 pb-4">
              <p className="text-xl font-numbers font-semibold text-foreground">
                {fundamentals.pb.toFixed(2)}x
              </p>
              <p className="text-[10px] text-muted-foreground mt-0.5">Asset ratio</p>
            </CardContent>
          </Card>

          <Card className="border-border/70 bg-card/50">
            <CardHeader className="pb-1 pt-4 px-4">
              <span className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">Market Capitalization</span>
            </CardHeader>
            <CardContent className="px-4 pb-4">
              <p className="text-xl font-numbers font-semibold text-foreground">
                <Money major={fundamentals.marketCap / 10000000} currency="NPR" numberFormatting="indian" decimalPrecision={1} /> Cr
              </p>
              <p className="text-[10px] text-muted-foreground mt-0.5">Total enterprise equity</p>
            </CardContent>
          </Card>

          <Card className="border-border/70 bg-card/50">
            <CardHeader className="pb-1 pt-4 px-4">
              <span className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">52-Week Range</span>
            </CardHeader>
            <CardContent className="px-4 pb-4">
              <p className="text-sm font-numbers font-semibold text-foreground">
                <Money major={fundamentals.low52} currency="NPR" numberFormatting="indian" decimalPrecision={0} /> - <Money major={fundamentals.high52} currency="NPR" numberFormatting="indian" decimalPrecision={0} />
              </p>
              <p className="text-[10px] text-muted-foreground mt-0.5">1-year trading boundary</p>
            </CardContent>
          </Card>

          <Card className="border-border/70 bg-card/50">
            <CardHeader className="pb-1 pt-4 px-4">
              <span className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">Dividend Yield</span>
            </CardHeader>
            <CardContent className="px-4 pb-4">
              <p className="text-xl font-numbers font-semibold text-emerald-700 dark:text-emerald-400">
                {fundamentals.dividendYield.toFixed(2)}%
              </p>
              <p className="text-[10px] text-muted-foreground mt-0.5">Annual cash yield</p>
            </CardContent>
          </Card>

          <Card className="border-border/70 bg-card/50">
            <CardHeader className="pb-1 pt-4 px-4">
              <span className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">Listed Shares</span>
            </CardHeader>
            <CardContent className="px-4 pb-4">
              <p className="text-xl font-numbers font-semibold text-foreground">
                {(fundamentals.sharesOutstanding / 1000000).toFixed(1)} M
              </p>
              <p className="text-[10px] text-muted-foreground mt-0.5">Outstanding units</p>
            </CardContent>
          </Card>
        </div>
      </div>

      {/* Corporate Dividends & Announcements */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {/* Dividend History */}
        <Card className="border-border/80 bg-card">
          <CardHeader className="pb-2">
            <div className="flex items-center gap-2">
              <Calendar size={16} className="text-primary" />
              <CardTitle className="text-base font-medium">Historical Dividend Declarations</CardTitle>
            </div>
            <CardDescription className="text-xs">Bonus and cash distributions by fiscal year</CardDescription>
          </CardHeader>
          <CardContent className="p-0">
            <div tabIndex={0} aria-label="Dividend history table" className="overflow-x-auto focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary">
              <table className="w-full text-left text-xs">
                <thead className="bg-muted/40 text-muted-foreground uppercase font-medium tracking-wider border-b border-border/60">
                  <tr>
                    <th className="py-2.5 px-4">Fiscal Year</th>
                    <th className="py-2.5 px-4 text-right">Bonus %</th>
                    <th className="py-2.5 px-4 text-right">Cash %</th>
                    <th className="py-2.5 px-4 text-right">Total %</th>
                    <th className="py-2.5 px-4 text-right">Book Closure</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border/40 font-numbers">
                  {dividends.map((div) => (
                    <tr key={div.fiscalYear} className="hover:bg-muted/20">
                      <td className="py-2.5 px-4 font-semibold text-foreground">{div.fiscalYear}</td>
                      <td className="py-2.5 px-4 text-right text-emerald-700 dark:text-emerald-400 font-medium">{div.bonusPercent}%</td>
                      <td className="py-2.5 px-4 text-right text-foreground">{div.cashPercent}%</td>
                      <td className="py-2.5 px-4 text-right font-bold text-primary">{div.totalPercent}%</td>
                      <td className="py-2.5 px-4 text-right text-muted-foreground font-sans">{div.bookClosureDate}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </CardContent>
        </Card>

        {/* Corporate Announcements */}
        <Card className="border-border/80 bg-card">
          <CardHeader className="pb-2">
            <div className="flex items-center gap-2">
              <FileText size={16} className="text-primary" />
              <CardTitle className="text-base font-medium">Regulatory & AGM Notices</CardTitle>
            </div>
            <CardDescription className="text-xs">Official corporate disclosure feed</CardDescription>
          </CardHeader>
          <CardContent className="divide-y divide-border/40 p-0 px-6 pb-4">
            {announcements.map((ann) => (
              <div key={ann.id} className="py-3 space-y-1">
                <div className="flex items-center justify-between text-[11px] text-muted-foreground">
                  <Badge variant="outline" className="text-[10px] py-0 px-1.5 font-normal">
                    {ann.category}
                  </Badge>
                  <span className="font-mono">{ann.publishedDate}</span>
                </div>
                <p className="text-xs font-medium text-foreground hover:text-primary transition-colors cursor-pointer">
                  {ann.title}
                </p>
              </div>
            ))}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

