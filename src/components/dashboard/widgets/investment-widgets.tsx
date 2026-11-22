"use client";

import React, { useState, useEffect } from "react";
import Link from "next/link";
import { TrendingUp, TrendingDown, ArrowUpRight, Briefcase, Activity } from "lucide-react";
import { WidgetConfig } from "../types";
import { CompanyLogo } from "@/components/investments/company-logo";
import { MarketStatusBadge } from "@/components/investments/market-status-badge";
import { NepseHomePageData, StockPrice } from "@/types/nepse";

interface NepseTickerWidgetProps {
  widget: WidgetConfig;
}

export function NepseTickerWidget({ widget }: NepseTickerWidgetProps) {
  const [data, setData] = useState<NepseHomePageData | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let isMounted = true;
    fetch('/api/nepse/market')
      .then(res => res.json())
      .then(d => {
        if (isMounted && d && d.marketStatus) setData(d);
      })
      .catch(() => {
        // Leave data null; the fallback state renders below.
      })
      .finally(() => {
        if (isMounted) setLoading(false);
      });

    return () => { isMounted = false; };
  }, []);

  if (loading) {
    return (
      <div className="p-5 h-full flex flex-col justify-between space-y-3 animate-pulse">
        <div className="flex justify-between items-center">
          <div className="h-4 w-28 bg-muted rounded" />
          <div className="h-4 w-20 bg-muted rounded" />
        </div>
        <div className="h-8 w-36 bg-muted rounded" />
        <div className="grid grid-cols-3 gap-2">
          <div className="h-10 bg-muted rounded" />
          <div className="h-10 bg-muted rounded" />
          <div className="h-10 bg-muted rounded" />
        </div>
      </div>
    );
  }

  if (!data) {
    return (
      <div className="p-5 h-full flex flex-col items-center justify-center text-center text-muted-foreground">
        <p className="text-sm font-medium">Market data unavailable</p>
        <p className="text-xs mt-1">Check back when the exchange feed reconnects.</p>
      </div>
    );
  }

  const { marketStatus, gainers } = data;
  const isPositive = marketStatus.percentageChange >= 0;

  return (
    <div className="p-5 h-full flex flex-col justify-between space-y-4">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <Activity size={16} className="text-primary" />
          <span className="text-xs uppercase font-semibold tracking-wider text-muted-foreground">
            {widget.title || "Live NEPSE Ticker"}
          </span>
        </div>
        <MarketStatusBadge status={marketStatus.status} />
      </div>

      <div className="flex items-baseline justify-between">
        <div>
          <span className="text-3xl font-numbers font-bold text-foreground">
            {marketStatus.nepseIndex.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
          </span>
          <div className={`flex items-center gap-1 text-xs font-semibold font-numbers mt-0.5 ${isPositive ? 'text-emerald-500' : 'text-rose-500'}`}>
            {isPositive ? <TrendingUp size={13} /> : <TrendingDown size={13} />}
            <span>{isPositive ? '+' : ''}{marketStatus.pointChange.toFixed(2)}</span>
            <span>({isPositive ? '+' : ''}{marketStatus.percentageChange.toFixed(2)}%)</span>
          </div>
        </div>

        <Link
          href="/dashboard/investments"
          className="text-xs font-semibold text-primary hover:underline flex items-center gap-1"
        >
          Exchange View <ArrowUpRight size={13} />
        </Link>
      </div>

      {/* Mini top movers strip */}
      <div className="grid grid-cols-3 gap-2 pt-2 border-t border-border/50">
        {gainers.slice(0, 3).map((stock) => (
          <Link
            key={stock.symbol}
            href={`/dashboard/investments/stocks/${stock.symbol}`}
            className="p-2 rounded-xl bg-card border border-border/60 hover:border-border transition-colors group space-y-0.5"
          >
            <div className="flex items-center justify-between">
              <span className="font-semibold text-xs text-foreground group-hover:text-primary transition-colors">
                {stock.symbol}
              </span>
              <span className="text-[10px] font-numbers font-semibold text-emerald-500">
                +{stock.percentageChange.toFixed(1)}%
              </span>
            </div>
            <p className="text-[11px] font-numbers text-muted-foreground">
              Rs. {stock.ltp.toFixed(0)}
            </p>
          </Link>
        ))}
      </div>
    </div>
  );
}

interface PortfolioHoldingsWidgetProps {
  widget: WidgetConfig;
  holdings?: any[];
}

export function PortfolioHoldingsWidget({ widget, holdings = [] }: PortfolioHoldingsWidgetProps) {
  const [prices, setPrices] = useState<StockPrice[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let isMounted = true;
    fetch('/api/nepse/market')
      .then(res => res.json())
      .then(data => {
        if (isMounted) setPrices(Array.isArray(data?.allStocks) ? data.allStocks : []);
      })
      .catch(() => {
        // Prices unavailable; fall back to invested cost below.
      })
      .finally(() => {
        if (isMounted) setLoading(false);
      });

    return () => { isMounted = false; };
  }, []);

  const rows = React.useMemo(() => {
    const priceMap = new Map(prices.map(s => [s.symbol.toUpperCase(), s]));
    return holdings
      .map(h => {
        const stock = priceMap.get(h.symbol.toUpperCase());
        const ltp = stock?.ltp ?? h.avgBuyPrice / 100;
        const cost = h.avgBuyPrice / 100;
        const pctChange = cost > 0 ? ((ltp - cost) / cost) * 100 : 0;
        return {
          symbol: h.symbol,
          companyName: stock?.companyName || h.symbol,
          quantity: h.quantity,
          totalValue: h.quantity * ltp,
          pctChange,
        };
      })
      .sort((a, b) => b.totalValue - a.totalValue)
      .slice(0, 4);
  }, [holdings, prices]);

  return (
    <div className="p-5 h-full flex flex-col justify-between space-y-3">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <Briefcase size={16} className="text-primary" />
          <span className="text-xs uppercase font-semibold tracking-wider text-muted-foreground">
            {widget.title || "Top Portfolio Holdings"}
          </span>
        </div>
        <Link
          href="/dashboard/investments/portfolios"
          className="text-xs font-semibold text-primary hover:underline flex items-center gap-1"
        >
          All Portfolios <ArrowUpRight size={13} />
        </Link>
      </div>

      {loading ? (
        <div className="space-y-2 animate-pulse">
          <div className="h-9 bg-muted rounded-lg" />
          <div className="h-9 bg-muted rounded-lg" />
          <div className="h-9 bg-muted rounded-lg" />
        </div>
      ) : rows.length === 0 ? (
        <div className="flex-1 flex flex-col items-center justify-center text-center text-muted-foreground py-6">
          <p className="text-sm font-medium">No holdings yet</p>
          <p className="text-xs mt-1">Add stocks to a portfolio to see them here.</p>
        </div>
      ) : (
        <div className="divide-y divide-border/40">
          {rows.map((h) => {
            const isPos = h.pctChange >= 0;
            return (
              <Link
                key={h.symbol}
                href={`/dashboard/investments/stocks/${h.symbol}`}
                className="py-2 flex items-center justify-between hover:bg-muted/30 rounded-lg px-1 transition-colors group"
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <CompanyLogo symbol={h.symbol} name={h.companyName} size={28} />
                  <div className="min-w-0">
                    <span className="font-semibold text-xs text-foreground group-hover:text-primary transition-colors block">
                      {h.symbol}
                    </span>
                    <span className="text-[10px] text-muted-foreground font-numbers block">
                      {h.quantity} shares
                    </span>
                  </div>
                </div>

                <div className="text-right shrink-0">
                  <p className="font-numbers text-xs font-semibold text-foreground">
                    Rs. {h.totalValue.toLocaleString('en-IN', { maximumFractionDigits: 0 })}
                  </p>
                  <p className={`text-[10px] font-numbers font-semibold ${isPos ? 'text-emerald-500' : 'text-rose-500'}`}>
                    {isPos ? '+' : ''}{h.pctChange.toFixed(2)}%
                  </p>
                </div>
              </Link>
            );
          })}
        </div>
      )}
    </div>
  );
}

