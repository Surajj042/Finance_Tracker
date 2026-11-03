"use client";

import React, { useState, useMemo } from "react";
import { useRouter } from "next/navigation";
import { Search, TrendingUp, TrendingDown, ArrowRight, X } from "lucide-react";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { StockPrice } from "@/types/nepse";
import { CompanyLogo } from "./company-logo";
import { Badge } from "@/components/ui/badge";

interface QuickStockSearchProps {
  stocks: StockPrice[];
  trigger?: React.ReactNode;
}

export function QuickStockSearch({ stocks, trigger }: QuickStockSearchProps) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");

  const filtered = useMemo(() => {
    if (!query.trim()) return stocks.slice(0, 8);
    const q = query.toLowerCase().trim();
    return stocks.filter(s => 
      s.symbol.toLowerCase().includes(q) || 
      s.companyName.toLowerCase().includes(q) ||
      s.sector.toLowerCase().includes(q)
    ).slice(0, 10);
  }, [stocks, query]);

  const handleSelect = (symbol: string) => {
    setOpen(false);
    setQuery("");
    router.push(`/dashboard/investments/stocks/${symbol}`);
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        {trigger || (
          <Button variant="outline" className="relative h-9 w-full justify-start rounded-xl bg-card/40 text-xs text-muted-foreground sm:w-64 border-border/80 hover:bg-card/80">
            <Search className="mr-2 h-3.5 w-3.5" />
            <span>Search NEPSE stocks...</span>
            <kbd className="pointer-events-none absolute right-2 top-2 hidden h-5 select-none items-center gap-1 rounded border bg-muted px-1.5 font-mono text-[10px] font-medium opacity-100 sm:flex">
              ⌘K
            </kbd>
          </Button>
        )}
      </DialogTrigger>
      <DialogContent className="sm:max-w-xl p-0 overflow-hidden border-border bg-card/95 backdrop-blur-xl">
        <DialogHeader className="p-4 pb-2 border-b border-border/60">
          <div className="flex items-center gap-3">
            <Search className="h-4 w-4 text-muted-foreground shrink-0" />
            <Input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search by symbol (e.g. NABIL), name, or sector..."
              className="border-none shadow-none focus-visible:ring-0 px-0 text-sm bg-transparent"
              autoFocus
            />
            {query && (
              <button 
                type="button" 
                onClick={() => setQuery("")}
                className="text-muted-foreground hover:text-foreground p-1"
              >
                <X size={14} />
              </button>
            )}
          </div>
        </DialogHeader>

        <div className="max-h-[380px] overflow-y-auto p-2 divide-y divide-border/40">
          {filtered.length === 0 ? (
            <div className="py-12 text-center text-muted-foreground text-xs">
              No securities found matching &quot;{query}&quot;.
            </div>
          ) : (
            filtered.map((stock) => {
              const isPositive = stock.percentageChange >= 0;
              return (
                <div
                  key={stock.symbol}
                  onClick={() => handleSelect(stock.symbol)}
                  className="flex items-center justify-between p-3 rounded-lg hover:bg-accent/50 cursor-pointer transition-colors group"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <CompanyLogo symbol={stock.symbol} name={stock.companyName} size={34} />
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="font-semibold text-sm text-foreground tracking-tight group-hover:text-primary transition-colors">
                          {stock.symbol}
                        </span>
                        <Badge variant="outline" className="text-[10px] py-0 px-1.5 font-normal text-muted-foreground border-border/60">
                          {stock.sector}
                        </Badge>
                      </div>
                      <p className="text-xs text-muted-foreground truncate max-w-[240px]">
                        {stock.companyName}
                      </p>
                    </div>
                  </div>

                  <div className="text-right shrink-0">
                    <p className="font-numbers text-sm font-medium text-foreground">
                      Rs. {stock.ltp.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                    </p>
                    <div className={`flex items-center justify-end gap-1 text-xs font-medium font-numbers ${isPositive ? 'text-emerald-500' : 'text-rose-500'}`}>
                      {isPositive ? <TrendingUp size={12} /> : <TrendingDown size={12} />}
                      <span>{isPositive ? '+' : ''}{stock.percentageChange.toFixed(2)}%</span>
                    </div>
                  </div>
                </div>
              );
            })
          )}
        </div>

        <div className="p-3 bg-muted/20 border-t border-border/40 flex items-center justify-between text-[11px] text-muted-foreground">
          <span>{stocks.length} Listed Securities Available</span>
          <span className="flex items-center gap-1">
            Press <kbd className="px-1 rounded bg-muted border text-[9px]">ESC</kbd> to exit
          </span>
        </div>
      </DialogContent>
    </Dialog>
  );
}

