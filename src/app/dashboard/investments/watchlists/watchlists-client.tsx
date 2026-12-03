"use client";

import React, { useState } from "react";
import Link from "next/link";
import { Plus, Bookmark, Trash2, ArrowUpRight, Search } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { CompanyLogo } from "@/components/investments/company-logo";
import { StockPrice } from "@/types/nepse";
import { createWatchlist, addWatchlistItem, removeWatchlistItem, deleteWatchlist } from "../actions";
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

interface WatchlistData {
  id: string;
  name: string;
  description: string | null;
  items: Array<{
    id: string;
    symbol: string;
    companyName: string | null;
    sector: string | null;
    targetBuyPrice: number | null;
    targetSellPrice: number | null;
  }>;
}

interface WatchlistsClientProps {
  watchlists: WatchlistData[];
  stocks: StockPrice[];
}

export function WatchlistsClient({ watchlists, stocks }: WatchlistsClientProps) {
  const [activeWatchlistId, setActiveWatchlistId] = useState<string>(
    watchlists[0]?.id || ""
  );
  const [isNewWlOpen, setIsNewWlOpen] = useState(false);
  const [newWlName, setNewWlName] = useState("");
  const [newWlDesc, setNewWlDesc] = useState("");

  const [isAddTickerOpen, setIsAddTickerOpen] = useState(false);
  const [tickerQuery, setTickerQuery] = useState("");

  const activeWatchlist = watchlists.find(w => w.id === activeWatchlistId) || watchlists[0];

  const stockMap = new Map(stocks.map(s => [s.symbol.toUpperCase(), s]));

  const filteredStocks = stocks.filter(s => {
    if (!tickerQuery.trim()) return true;
    const q = tickerQuery.toLowerCase();
    return s.symbol.toLowerCase().includes(q) || s.companyName.toLowerCase().includes(q);
  }).slice(0, 8);

  const handleCreateWatchlist = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newWlName.trim()) return;

    try {
      const fd = new FormData();
      fd.append("name", newWlName.trim());
      if (newWlDesc) fd.append("description", newWlDesc.trim());
      const res = await createWatchlist(fd);
      if (res.watchlist) {
        setActiveWatchlistId(res.watchlist.id);
      }
      setIsNewWlOpen(false);
      setNewWlName("");
      setNewWlDesc("");
      toast.success("Watchlist created");
    } catch {
      toast.error("Failed to create watchlist");
    }
  };

  const handleAddStock = async (symbol: string) => {
    if (!activeWatchlist) return;
    try {
      const fd = new FormData();
      fd.append("watchlistId", activeWatchlist.id);
      fd.append("symbol", symbol);
      await addWatchlistItem(fd);
      setIsAddTickerOpen(false);
      setTickerQuery("");
      toast.success(`Added ${symbol} to watchlist`);
    } catch {
      toast.error("Failed to add stock");
    }
  };

  const handleRemoveItem = async (itemId: string, symbol: string) => {
    try {
      await removeWatchlistItem(itemId);
      toast.success(`Removed ${symbol}`);
    } catch {
      toast.error("Failed to remove stock");
    }
  };

  const [isDeleteWatchlistOpen, setIsDeleteWatchlistOpen] = useState(false);

  const handleDeleteWatchlist = async () => {
    if (!activeWatchlist) return;
    try {
      await deleteWatchlist(activeWatchlist.id);
      const remaining = watchlists.filter(w => w.id !== activeWatchlist.id);
      setActiveWatchlistId(remaining[0]?.id || "");
      toast.success("Watchlist deleted");
    } catch {
      toast.error("Failed to delete watchlist");
    }
  };

  return (
    <div className="space-y-6">
      {/* Watchlist Tabs Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="bg-muted/60 p-1 rounded-xl border border-border/60 inline-flex items-center gap-1 overflow-x-auto hide-scrollbar">
          {watchlists.map((w) => (
            <button
              key={w.id}
              type="button"
              onClick={() => setActiveWatchlistId(w.id)}
              className={`flex items-center gap-2 px-3.5 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap transition-all cursor-pointer ${
                activeWatchlistId === w.id
                  ? "bg-background text-foreground shadow-xs border border-border/80 font-medium"
                  : "text-muted-foreground hover:text-foreground hover:bg-background/40"
              }`}
            >
              <Bookmark size={13} className={activeWatchlistId === w.id ? "text-primary" : ""} />
              <span>{w.name}</span>
              <span className="text-[10px] px-1.5 py-0.2 rounded-full bg-muted font-numbers font-medium text-muted-foreground">
                {w.items.length}
              </span>
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2">
          {/* New Watchlist Trigger */}
          <Dialog open={isNewWlOpen} onOpenChange={setIsNewWlOpen}>
            <DialogTrigger asChild>
              <Button
                variant="outline"
                size="sm"
                className="gap-1.5 text-xs border-border hover:bg-accent cursor-pointer"
              >
                <Plus size={14} />
                <span>New Watchlist</span>
              </Button>
            </DialogTrigger>
            <DialogContent className="sm:max-w-md p-6 bg-card border-border">
              <DialogHeader>
                <DialogTitle>Create Watchlist</DialogTitle>
              </DialogHeader>
              <form onSubmit={handleCreateWatchlist} className="space-y-4 mt-2">
                <div className="space-y-1.5">
                  <label className="text-xs font-medium">Watchlist Name</label>
                  <Input
                    value={newWlName}
                    onChange={(e) => setNewWlName(e.target.value)}
                    placeholder="e.g. Dividend Kings, High Growth, Hydro Gems"
                    required
                    className="h-9 text-xs"
                  />
                </div>
                <div className="space-y-1.5">
                  <label className="text-xs font-medium">Description (Optional)</label>
                  <Input
                    value={newWlDesc}
                    onChange={(e) => setNewWlDesc(e.target.value)}
                    placeholder="Target watchlist focus"
                    className="h-9 text-xs"
                  />
                </div>
                <Button type="submit" className="w-full text-xs font-semibold rounded-xl">
                  Create Watchlist
                </Button>
              </form>
            </DialogContent>
          </Dialog>
        </div>

        <div className="flex items-center gap-2 self-end sm:self-auto">
          {watchlists.length > 1 && (
            <Button
              variant="ghost"
              size="sm"
              onClick={() => setIsDeleteWatchlistOpen(true)}
              className="text-xs text-muted-foreground hover:text-destructive h-8 px-2 cursor-pointer"
              title="Delete Active Watchlist"
            >
              <Trash2 size={14} />
            </Button>
          )}

          {/* Add Ticker Dialog */}
          <Dialog open={isAddTickerOpen} onOpenChange={setIsAddTickerOpen}>
            <DialogTrigger asChild>
              <Button size="sm" className="bg-primary text-primary-foreground font-semibold rounded-xl text-xs gap-1.5 h-8">
                <Plus size={14} />
                <span>Add Ticker</span>
              </Button>
            </DialogTrigger>
            <DialogContent className="sm:max-w-md p-6 bg-card border-border">
              <DialogHeader>
                <DialogTitle>Add Stock to {activeWatchlist?.name}</DialogTitle>
              </DialogHeader>
              <div className="space-y-3 mt-2">
                <div className="relative">
                  <Search size={14} className="absolute left-3 top-3 text-muted-foreground" />
                  <Input
                    value={tickerQuery}
                    onChange={(e) => setTickerQuery(e.target.value)}
                    placeholder="Search by ticker symbol or name..."
                    className="pl-9 h-9 text-xs"
                    autoFocus
                  />
                </div>

                <div className="max-h-60 overflow-y-auto divide-y divide-border/40">
                  {filteredStocks.map((stock) => (
                    <div
                      key={stock.symbol}
                      onClick={() => handleAddStock(stock.symbol)}
                      className="p-2.5 flex items-center justify-between hover:bg-muted/40 rounded-lg cursor-pointer transition-colors"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <CompanyLogo symbol={stock.symbol} size={28} />
                        <div className="min-w-0">
                          <span className="font-semibold text-xs text-foreground block">{stock.symbol}</span>
                          <span className="text-[10px] text-muted-foreground truncate block">{stock.companyName}</span>
                        </div>
                      </div>
                      <span className="text-xs font-numbers font-medium text-foreground">
                        <Money major={stock.ltp} currency="NPR" numberFormatting="indian" />
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            </DialogContent>
          </Dialog>
        </div>
      </div>

      {/* Watchlist Table */}
      <Card className="border-border/80 bg-card">
        <CardHeader className="pb-3">
          <CardTitle className="text-base font-medium">{activeWatchlist?.name}</CardTitle>
          <CardDescription className="text-xs">
            {activeWatchlist?.description || "Real-time pricing and performance tracking"}
          </CardDescription>
        </CardHeader>
        <CardContent className="p-0">
          {!activeWatchlist || activeWatchlist.items.length === 0 ? (
            <div className="py-16 text-center space-y-3">
              <Bookmark className="w-10 h-10 mx-auto text-muted-foreground/30" />
              <p className="text-xs text-muted-foreground font-light">
                No stocks added to this watchlist yet. Click &quot;Add Ticker&quot; to begin tracking.
              </p>
            </div>
          ) : (
            <div tabIndex={0} aria-label="Watchlist stocks table" className="overflow-x-auto focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary">
              <table className="w-full text-left text-xs">
                <thead className="bg-muted/40 text-muted-foreground uppercase font-medium tracking-wider border-b border-border/60">
                  <tr>
                    <th className="py-3 px-4">Symbol / Company</th>
                    <th className="py-3 px-4">Sector</th>
                    <th className="py-3 px-4 text-right">LTP (NPR)</th>
                    <th className="py-3 px-4 text-right">Point Change</th>
                    <th className="py-3 px-4 text-right">% Change</th>
                    <th className="py-3 px-4 text-right">Volume</th>
                    <th className="py-3 px-4 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border/40 font-numbers">
                  {activeWatchlist.items.map((item) => {
                    const live = stockMap.get(item.symbol.toUpperCase());
                    const ltp = live?.ltp || 350;
                    const change = live?.pointChange || 0;
                    const pct = live?.percentageChange || 0;
                    const isPositive = pct >= 0;

                    return (
                      <tr key={item.id} className="hover:bg-muted/20 transition-colors group">
                        <td className="py-3 px-4">
                          <Link 
                            href={`/dashboard/investments/stocks/${item.symbol}`}
                            className="flex items-center gap-2.5 group-hover:text-primary transition-colors"
                          >
                            <CompanyLogo symbol={item.symbol} name={item.companyName || item.symbol} size={28} />
                            <div>
                              <span className="font-semibold text-foreground tracking-tight block">
                                {item.symbol}
                              </span>
                              <span className="text-[10px] text-muted-foreground truncate max-w-[160px] block font-sans">
                                {item.companyName || item.symbol}
                              </span>
                            </div>
                          </Link>
                        </td>
                        <td className="py-3 px-4 font-sans text-muted-foreground">
                          <Badge variant="outline" className="text-[10px] font-normal border-border/60">
                            {item.sector || live?.sector || "General"}
                          </Badge>
                        </td>
                        <td className="py-3 px-4 text-right font-medium text-foreground">
                          <Money major={ltp} currency="NPR" numberFormatting="indian" />
                        </td>
                        <td className={`py-3 px-4 text-right font-semibold ${isPositive ? 'text-emerald-700 dark:text-emerald-400' : 'text-rose-700 dark:text-rose-400'}`}>
                          {isPositive ? '+' : ''}{change.toFixed(2)}
                        </td>
                        <td className={`py-3 px-4 text-right font-semibold ${isPositive ? 'text-emerald-700 dark:text-emerald-400' : 'text-rose-700 dark:text-rose-400'}`}>
                          {isPositive ? '+' : ''}{pct.toFixed(2)}%
                        </td>
                        <td className="py-3 px-4 text-right text-muted-foreground">
                          {live?.volume.toLocaleString() || "—"}
                        </td>
                        <td className="py-3 px-4 text-right font-sans">
                          <div className="flex items-center justify-end gap-1">
                            <Link
                              href={`/dashboard/investments/stocks/${item.symbol}`}
                              className="text-muted-foreground hover:text-primary p-1"
                              title="Stock Details"
                            >
                              <ArrowUpRight size={14} />
                            </Link>
                            <Button
                              variant="ghost"
                              size="icon"
                              onClick={() => handleRemoveItem(item.id, item.symbol)}
                              className="h-7 w-7 text-muted-foreground hover:text-destructive opacity-0 group-hover:opacity-100 transition-opacity"
                              title="Remove from Watchlist"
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

      <ConfirmDialog
        open={isDeleteWatchlistOpen}
        onOpenChange={setIsDeleteWatchlistOpen}
        title="Delete Watchlist"
        description={
          <span>
            Are you sure you want to delete watchlist <strong className="text-foreground">&ldquo;{activeWatchlist?.name}&rdquo;</strong>?
          </span>
        }
        confirmLabel="Delete Watchlist"
        variant="destructive"
        onConfirm={async () => {
          await handleDeleteWatchlist();
          setIsDeleteWatchlistOpen(false);
        }}
      />
    </div>
  );
}

