"use client";

import React, { useState, useMemo } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Plus, Briefcase, Trash2, ArrowUpRight } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { CompanyLogo } from "@/components/investments/company-logo";
import { BuySellStockDialog } from "@/components/investments/buy-sell-stock-dialog";
import { PortfolioDonutCharts } from "@/components/investments/portfolio-donut-charts";
import { StockPrice } from "@/types/nepse";
import { calculateUnrealizedPnl, calculateDayPnl } from "@/lib/nepse-wac";
import { deleteHolding, deletePortfolio, createPortfolio } from "./../actions";
import { ConfirmDialog } from "@/components/modals/confirm-dialog";
import { toast } from "sonner";
import { Money } from "@/components/ui/money";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";

interface PortfolioItem {
  id: string;
  name: string;
  description: string | null;
  isDefault: boolean;
}

interface HoldingItem {
  id: string;
  portfolioId: string;
  symbol: string;
  companyName: string;
  sector: string | null;
  quantity: number;
  avgBuyPrice: number; // in paisa
  totalInvested: number; // in paisa
  broker: string | null;
  notes: string | null;
}

interface PortfoliosClientProps {
  portfolios: PortfolioItem[];
  holdings: HoldingItem[];
  stocks: StockPrice[];
  initialActiveId?: string;
}

export function PortfoliosClient({
  portfolios,
  holdings,
  stocks,
  initialActiveId,
}: PortfoliosClientProps) {
  const router = useRouter();
  const [activePortfolioId, setActivePortfolioId] = useState<string>(
    initialActiveId || portfolios[0]?.id || ""
  );
  const [isNewPortfolioOpen, setIsNewPortfolioOpen] = useState(false);
  const [newPortfolioName, setNewPortfolioName] = useState("");
  const [newPortfolioDesc, setNewPortfolioDesc] = useState("");

  const activePortfolio = portfolios.find(p => p.id === activePortfolioId) || portfolios[0];

  // Map stocks by symbol for fast LTP lookup
  const stockMap = useMemo(() => {
    return new Map(stocks.map(s => [s.symbol.toUpperCase(), s]));
  }, [stocks]);

  // Holdings in this active portfolio (supports both camelCase and snake_case DTO shapes)
  const activeHoldings = useMemo(() => {
    if (!activePortfolio) return [];
    return holdings.filter(h => (h.portfolioId || (h as any).portfolio_id) === activePortfolio.id);
  }, [holdings, activePortfolio]);

  // Valuation metrics calculations
  const valuation = useMemo(() => {
    let totalInvestedPaisa = 0;
    let currentValuePaisa = 0;
    let dayPnlPaisa = 0;

    const enrichedHoldings = [];
    for (const h of activeHoldings) {
      const avgBuyPricePaisa = h.avgBuyPrice ?? (h as any).avg_buy_price ?? 0;
      const live = stockMap.get(h.symbol.toUpperCase());
      const currentLtp = live ? live.ltp : (avgBuyPricePaisa / 100);
      const prevClose = live ? live.previousClose : currentLtp;

      const currentLtpPaisa = Math.round(currentLtp * 100);
      const prevClosePaisa = Math.round(prevClose * 100);

      const holdingInvestedPaisa = h.quantity * avgBuyPricePaisa;
      const holdingValuePaisa = h.quantity * currentLtpPaisa;

      totalInvestedPaisa += holdingInvestedPaisa;
      currentValuePaisa += holdingValuePaisa;

      const { unrealizedPnlPaisa, returnPercentage } = calculateUnrealizedPnl(
        h.quantity,
        avgBuyPricePaisa,
        currentLtpPaisa
      );

      const { dayPnlPaisa: hDayPnl, dayReturnPercentage } = calculateDayPnl(
        h.quantity,
        currentLtpPaisa,
        prevClosePaisa
      );

      dayPnlPaisa += hDayPnl;

      enrichedHoldings.push({
        ...h,
        liveLtp: currentLtp,
        holdingInvestedRupees: holdingInvestedPaisa / 100,
        holdingValueRupees: holdingValuePaisa / 100,
        unrealizedPnlRupees: unrealizedPnlPaisa / 100,
        returnPercentage,
        dayPnlRupees: hDayPnl / 100,
        dayReturnPercentage,
        pointChange: live?.pointChange || 0,
      });
    }

    const overallPnlPaisa = currentValuePaisa - totalInvestedPaisa;
    const overallReturnPercent = totalInvestedPaisa > 0 
      ? Number(((overallPnlPaisa / totalInvestedPaisa) * 100).toFixed(2)) 
      : 0;

    const dayReturnPercent = (currentValuePaisa - dayPnlPaisa) > 0
      ? Number(((dayPnlPaisa / (currentValuePaisa - dayPnlPaisa)) * 100).toFixed(2))
      : 0;

    return {
      totalInvestedRupees: totalInvestedPaisa / 100,
      currentValueRupees: currentValuePaisa / 100,
      overallPnlRupees: overallPnlPaisa / 100,
      overallReturnPercent,
      dayPnlRupees: dayPnlPaisa / 100,
      dayReturnPercent,
      enrichedHoldings,
    };
  }, [activeHoldings, stockMap]);

  const handleCreatePortfolio = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newPortfolioName.trim()) return;

    try {
      const fd = new FormData();
      fd.append("name", newPortfolioName);
      if (newPortfolioDesc) fd.append("description", newPortfolioDesc);
      const res = await createPortfolio(fd);
      if (res.portfolio) {
        setActivePortfolioId(res.portfolio.id);
      }
      setIsNewPortfolioOpen(false);
      setNewPortfolioName("");
      setNewPortfolioDesc("");
      router.refresh();
      toast.success("Portfolio created successfully");
    } catch {
      toast.error("Failed to create portfolio");
    }
  };

  const [holdingToDelete, setHoldingToDelete] = useState<{ id: string; symbol: string } | null>(null);
  const [isDeletePortfolioOpen, setIsDeletePortfolioOpen] = useState(false);

  const handleDeletePortfolio = async () => {
    if (!activePortfolio) return;
    try {
      await deletePortfolio(activePortfolio.id);
      const remaining = portfolios.filter(p => p.id !== activePortfolio.id);
      setActivePortfolioId(remaining[0]?.id || "");
      router.refresh();
      toast.success("Portfolio deleted");
    } catch {
      toast.error("Failed to delete portfolio");
    }
  };

  const handleDeleteHolding = async (holdingId: string, symbol: string) => {
    try {
      await deleteHolding(holdingId);
      router.refresh();
      toast.success(`Removed ${symbol}`);
    } catch {
      toast.error("Failed to delete holding");
    }
  };

  return (
    <div className="space-y-6">
      {/* Portfolio Tabs & Actions Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="bg-muted/60 p-1 rounded-xl border border-border/60 inline-flex items-center gap-1 overflow-x-auto hide-scrollbar">
          {portfolios.map((p) => (
            <button
              key={p.id}
              type="button"
              onClick={() => setActivePortfolioId(p.id)}
              className={`flex items-center gap-2 px-3.5 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap transition-all cursor-pointer ${
                activePortfolioId === p.id
                  ? "bg-background text-foreground shadow-xs border border-border/80 font-medium"
                  : "text-muted-foreground hover:text-foreground hover:bg-background/40"
              }`}
            >
              <Briefcase size={13} className={activePortfolioId === p.id ? "text-primary" : ""} />
              <span>{p.name}</span>
              {(p.isDefault || (p as any).is_default) && (
                <span className="text-[9px] uppercase px-1 rounded bg-muted text-muted-foreground font-mono">
                  Default
                </span>
              )}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2">
          {/* New Portfolio Trigger */}
          <Dialog open={isNewPortfolioOpen} onOpenChange={setIsNewPortfolioOpen}>
            <DialogTrigger asChild>
              <Button
                variant="outline"
                size="sm"
                className="gap-1.5 text-xs border-border hover:bg-accent cursor-pointer"
              >
                <Plus size={14} />
                <span>New Portfolio</span>
              </Button>
            </DialogTrigger>
            <DialogContent className="sm:max-w-md p-6 bg-card border-border">
              <DialogHeader>
                <DialogTitle>Create Investment Portfolio</DialogTitle>
              </DialogHeader>
              <form onSubmit={handleCreatePortfolio} className="space-y-4 mt-2">
                <div className="space-y-1.5">
                  <label className="text-xs font-medium">Portfolio Name</label>
                  <Input
                    value={newPortfolioName}
                    onChange={(e) => setNewPortfolioName(e.target.value)}
                    placeholder="e.g. SIP Growth, Long Term, Speculative"
                    required
                    className="h-9 text-xs"
                  />
                </div>
                <div className="space-y-1.5">
                  <label className="text-xs font-medium">Description (Optional)</label>
                  <Input
                    value={newPortfolioDesc}
                    onChange={(e) => setNewPortfolioDesc(e.target.value)}
                    placeholder="Strategy notes or investment horizon"
                    className="h-9 text-xs"
                  />
                </div>
                <Button type="submit" className="w-full text-xs font-semibold rounded-xl">
                  Create Portfolio
                </Button>
              </form>
            </DialogContent>
          </Dialog>
        </div>

        <div className="flex items-center gap-2 self-end sm:self-auto">
          {portfolios.length > 1 && (
            <Button
              variant="ghost"
              size="sm"
              onClick={() => setIsDeletePortfolioOpen(true)}
              className="text-xs text-muted-foreground hover:text-destructive h-8 px-2 cursor-pointer"
              title="Delete Active Portfolio"
            >
              <Trash2 size={14} />
            </Button>
          )}

          <BuySellStockDialog
            portfolios={portfolios}
            activePortfolioId={activePortfolioId}
            stocks={stocks}
            existingHoldings={activeHoldings.map(h => ({
              symbol: h.symbol,
              quantity: h.quantity,
              avgBuyPrice: h.avgBuyPrice,
            }))}
            trigger={
              <Button size="sm" className="bg-primary text-primary-foreground font-semibold rounded-xl text-xs gap-1.5 h-8 cursor-pointer">
                <Plus size={14} />
                <span>Trade / Add Stock</span>
              </Button>
            }
          />
        </div>
      </div>

      {/* Valuation Metrics 4-Tile Card */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <Card className="border-border/80 bg-card">
          <CardHeader className="pb-1">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
              Total Invested Capital
            </span>
          </CardHeader>
          <CardContent>
            <p className="text-xl sm:text-2xl font-numbers font-semibold text-foreground">
              <Money major={valuation.totalInvestedRupees} currency="NPR" numberFormatting="indian" variant="display" />
            </p>
            <p className="text-[11px] text-muted-foreground mt-0.5">
              Cost basis across {activeHoldings.length} holdings
            </p>
          </CardContent>
        </Card>

        <Card className="border-border/80 bg-card">
          <CardHeader className="pb-1">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
              Current Market Value
            </span>
          </CardHeader>
          <CardContent>
            <p className="text-xl sm:text-2xl font-numbers font-semibold text-foreground">
              <Money major={valuation.currentValueRupees} currency="NPR" numberFormatting="indian" variant="display" />
            </p>
            <p className="text-[11px] text-muted-foreground mt-0.5">
              Live NEPSE mark-to-market
            </p>
          </CardContent>
        </Card>

        <Card className="border-border/80 bg-card">
          <CardHeader className="pb-1">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
              Overall Return (Unrealized)
            </span>
          </CardHeader>
          <CardContent>
            <div className={`flex items-baseline gap-2 font-numbers ${valuation.overallPnlRupees >= 0 ? 'text-emerald-700 dark:text-emerald-400' : 'text-rose-700 dark:text-rose-400'}`}>
              <span className="text-xl sm:text-2xl font-semibold">
                <Money major={valuation.overallPnlRupees} currency="NPR" numberFormatting="indian" showSign variant="display" />
              </span>
            </div>
            <p className={`text-[11px] font-semibold font-numbers mt-0.5 ${valuation.overallPnlRupees >= 0 ? 'text-emerald-700 dark:text-emerald-400' : 'text-rose-700 dark:text-rose-400'}`}>
              {valuation.overallReturnPercent >= 0 ? '+' : ''}{valuation.overallReturnPercent}%
            </p>
          </CardContent>
        </Card>

        <Card className="border-border/80 bg-card">
          <CardHeader className="pb-1">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
              Today&apos;s Gain / Loss
            </span>
          </CardHeader>
          <CardContent>
            <div className={`flex items-baseline gap-2 font-numbers ${valuation.dayPnlRupees >= 0 ? 'text-emerald-700 dark:text-emerald-400' : 'text-rose-700 dark:text-rose-400'}`}>
              <span className="text-xl sm:text-2xl font-semibold">
                <Money major={valuation.dayPnlRupees} currency="NPR" numberFormatting="indian" showSign variant="display" />
              </span>
            </div>
            <p className={`text-[11px] font-semibold font-numbers mt-0.5 ${valuation.dayPnlRupees >= 0 ? 'text-emerald-700 dark:text-emerald-400' : 'text-rose-700 dark:text-rose-400'}`}>
              {valuation.dayReturnPercent >= 0 ? '+' : ''}{valuation.dayReturnPercent}% today
            </p>
          </CardContent>
        </Card>
      </div>

      {/* Asset Allocation Donut Charts & Holdings Table */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Allocation Donut Chart */}
        <Card className="border-border/80 bg-card">
          <CardHeader className="pb-2">
            <CardTitle className="text-base font-medium">Portfolio Diversification</CardTitle>
            <CardDescription className="text-xs">Sector and stock asset allocation</CardDescription>
          </CardHeader>
          <CardContent>
            <PortfolioDonutCharts
              holdings={valuation.enrichedHoldings.map(h => ({
                symbol: h.symbol,
                companyName: h.companyName,
                sector: h.sector || "Other",
                currentValue: h.holdingValueRupees,
              }))}
            />
          </CardContent>
        </Card>

        {/* Holdings Table */}
        <Card className="lg:col-span-2 border-border/80 bg-card">
          <CardHeader className="flex flex-row items-center justify-between pb-3">
            <div>
              <CardTitle className="text-base font-medium">Equities & Holdings</CardTitle>
              <CardDescription className="text-xs">
                {activeHoldings.length} securities tracked in &quot;{activePortfolio?.name}&quot;
              </CardDescription>
            </div>
          </CardHeader>

          <CardContent className="p-0">
            {valuation.enrichedHoldings.length === 0 ? (
              <div className="py-16 text-center space-y-3">
                <Briefcase className="w-10 h-10 mx-auto text-muted-foreground/30" />
                <p className="text-xs text-muted-foreground font-light">
                  No stocks in this portfolio yet. Click &quot;Buy / Sell Stock&quot; to record your first trade.
                </p>
              </div>
            ) : (
              <div tabIndex={0} aria-label="Portfolio holdings table" className="overflow-x-auto focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary">
                <table className="w-full text-left text-xs">
                  <thead className="bg-muted/40 text-muted-foreground font-medium uppercase tracking-wider border-b border-border/60">
                    <tr>
                      <th className="py-3 px-4">Symbol</th>
                      <th className="py-3 px-4 text-right">Qty</th>
                      <th className="py-3 px-4 text-right">WAC Price</th>
                      <th className="py-3 px-4 text-right">LTP (NPR)</th>
                      <th className="py-3 px-4 text-right">Current Value</th>
                      <th className="py-3 px-4 text-right">Day Delta</th>
                      <th className="py-3 px-4 text-right">Total Return</th>
                      <th className="py-3 px-4 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border/40 font-numbers">
                    {valuation.enrichedHoldings.map((h) => {
                      const isGain = h.unrealizedPnlRupees >= 0;
                      const isDayPositive = h.dayPnlRupees >= 0;
                      return (
                        <tr key={h.id} className="hover:bg-muted/20 transition-colors group">
                          <td className="py-3 px-4">
                            <Link 
                              href={`/dashboard/investments/stocks/${h.symbol}`}
                              className="flex items-center gap-2.5 group-hover:text-primary transition-colors"
                            >
                              <CompanyLogo symbol={h.symbol} name={h.companyName} size={28} />
                              <div>
                                <span className="font-semibold text-foreground tracking-tight block">
                                  {h.symbol}
                                </span>
                                <span className="text-[10px] text-muted-foreground truncate max-w-[120px] block font-sans">
                                  {h.companyName}
                                </span>
                              </div>
                            </Link>
                          </td>
                          <td className="py-3 px-4 text-right font-semibold text-foreground">
                            {h.quantity.toLocaleString()}
                          </td>
                          <td className="py-3 px-4 text-right text-muted-foreground">
                            <Money cents={Math.round(h.avgBuyPrice ?? (h as any).avg_buy_price ?? 0)} currency="NPR" numberFormatting="indian" />
                          </td>
                          <td className="py-3 px-4 text-right font-medium text-foreground">
                            <Money major={h.liveLtp} currency="NPR" numberFormatting="indian" />
                          </td>
                          <td className="py-3 px-4 text-right font-semibold text-foreground">
                            <Money major={h.holdingValueRupees} currency="NPR" numberFormatting="indian" />
                          </td>
                          <td className={`py-3 px-4 text-right font-medium ${isDayPositive ? 'text-emerald-700 dark:text-emerald-400' : 'text-rose-700 dark:text-rose-400'}`}>
                            {isDayPositive ? '+' : ''}{h.dayReturnPercentage.toFixed(2)}%
                          </td>
                          <td className={`py-3 px-4 text-right font-semibold ${isGain ? 'text-emerald-700 dark:text-emerald-400' : 'text-rose-700 dark:text-rose-400'}`}>
                            <div><Money major={h.unrealizedPnlRupees} currency="NPR" numberFormatting="indian" decimalPrecision={0} showSign /></div>
                            <div className="text-[10px]">{isGain ? '+' : ''}{h.returnPercentage.toFixed(2)}%</div>
                          </td>
                          <td className="py-3 px-4 text-right font-sans">
                            <div className="flex items-center justify-end gap-1">
                              <BuySellStockDialog
                                portfolios={portfolios}
                                activePortfolioId={activePortfolioId}
                                defaultSymbol={h.symbol}
                                stocks={stocks}
                                existingHoldings={activeHoldings.map(x => ({
                                  symbol: x.symbol,
                                  quantity: x.quantity,
                                  avgBuyPrice: x.avgBuyPrice,
                                }))}
                                initialType="sell"
                                trigger={
                                  <Button variant="ghost" size="icon" className="h-7 w-7 text-muted-foreground hover:text-foreground" title="Sell Shares">
                                    <ArrowUpRight size={13} />
                                  </Button>
                                }
                              />
                              <Button
                                variant="ghost"
                                size="icon"
                                onClick={() => setHoldingToDelete({ id: h.id, symbol: h.symbol })}
                                className="h-7 w-7 text-muted-foreground hover:text-destructive opacity-0 group-hover:opacity-100 transition-opacity cursor-pointer"
                                title="Remove Holding"
                              >
                                <Trash2 size={13} />
                              </Button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      <ConfirmDialog
        open={Boolean(holdingToDelete)}
        onOpenChange={(open) => { if (!open) setHoldingToDelete(null); }}
        title="Remove Holding"
        description={
          <span>
            Are you sure you want to remove holding <strong className="text-foreground">{holdingToDelete?.symbol}</strong> from <em>{activePortfolio?.name}</em>? This will remove all associated trade telemetry for this stock from this portfolio.
          </span>
        }
        confirmLabel="Remove Holding"
        variant="destructive"
        onConfirm={async () => {
          if (holdingToDelete) {
            await handleDeleteHolding(holdingToDelete.id, holdingToDelete.symbol);
            setHoldingToDelete(null);
          }
        }}
      />

      <ConfirmDialog
        open={isDeletePortfolioOpen}
        onOpenChange={setIsDeletePortfolioOpen}
        title="Delete Portfolio"
        description={
          <span>
            Are you sure you want to delete portfolio <strong className="text-foreground">&ldquo;{activePortfolio?.name}&rdquo;</strong>? This will permanently delete all tracked holdings in this portfolio.
          </span>
        }
        confirmLabel="Delete Portfolio"
        variant="destructive"
        onConfirm={async () => {
          await handleDeletePortfolio();
          setIsDeletePortfolioOpen(false);
        }}
      />
    </div>
  );
}

