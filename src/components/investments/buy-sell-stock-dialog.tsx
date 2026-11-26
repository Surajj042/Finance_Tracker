"use client";

import React, { useState, useMemo } from "react";
import { useRouter } from "next/navigation";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { recordStockTransaction } from "@/app/dashboard/investments/actions";
import { 
  calculateBrokerCommissionPaisa, 
  calculateSebonFeePaisa, 
  DP_FEE_PAISA, 
  calculateNewWac, 
  calculateRealizedPnl 
} from "@/lib/nepse-wac";
import { StockPrice } from "@/types/nepse";
import { toast } from "sonner";
import { ArrowDownLeft, ArrowUpRight, Calculator, TrendingUp, TrendingDown } from "lucide-react";
import { CompanyLogo } from "./company-logo";
import { Money } from "@/components/ui/money";
import { usePrivacy } from "@/hooks/use-privacy";
import { MASKED_MONEY_INLINE } from "@/lib/currency";

interface PortfolioOption {
  id: string;
  name: string;
}

interface HoldingOption {
  symbol: string;
  quantity: number;
  avgBuyPrice: number; // in paisa
}

interface BuySellStockDialogProps {
  portfolios: PortfolioOption[];
  activePortfolioId?: string;
  defaultSymbol?: string;
  stocks?: StockPrice[];
  existingHoldings?: HoldingOption[];
  trigger?: React.ReactNode;
  initialType?: 'buy' | 'sell';
  onSuccess?: () => void;
}

export function BuySellStockDialog({
  portfolios,
  activePortfolioId,
  defaultSymbol = "",
  stocks = [],
  existingHoldings = [],
  trigger,
  initialType = 'buy',
  onSuccess,
}: BuySellStockDialogProps) {
  const [open, setOpen] = useState(false);
  const [type, setType] = useState<'buy' | 'sell'>(initialType);
  const [portfolioId, setPortfolioId] = useState(activePortfolioId || portfolios[0]?.id || "");
  const [symbol, setSymbol] = useState(defaultSymbol);
  const [quantity, setQuantity] = useState<number | "">(10);
  const [price, setPrice] = useState<number | "">(() => {
    if (defaultSymbol && stocks.length > 0) {
      const match = stocks.find(s => s.symbol.toUpperCase() === defaultSymbol.toUpperCase());
      if (match) return match.ltp;
    }
    return "";
  });
  const [broker, setBroker] = useState("");
  const [notes, setNotes] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [priceFocused, setPriceFocused] = useState(false);
  const { isPrivacyMode } = usePrivacy();
  const router = useRouter();

  // Set default price when symbol is selected
  const activeStock = useMemo(() => {
    if (!symbol) return null;
    return stocks.find(s => s.symbol.toUpperCase() === symbol.toUpperCase()) || null;
  }, [stocks, symbol]);

  const handleSymbolChange = (newSymbol: string) => {
    setSymbol(newSymbol);
    const matched = stocks.find(s => s.symbol.toUpperCase() === newSymbol.toUpperCase());
    if (matched && (price === "" || price === 0)) {
      setPrice(matched.ltp);
    }
  };

  const handleOpenChange = (isOpen: boolean) => {
    setOpen(isOpen);
    if (isOpen) {
      if (activePortfolioId) {
        setPortfolioId(activePortfolioId);
      } else if (!portfolioId && portfolios[0]?.id) {
        setPortfolioId(portfolios[0].id);
      }
      const sym = symbol || defaultSymbol;
      const matched = stocks.find(s => s.symbol.toUpperCase() === sym.toUpperCase());
      if (matched && (price === "" || price === 0)) {
        setPrice(matched.ltp);
      }
    }
  };


  // Existing holding for this symbol in this portfolio
  const currentHolding = useMemo(() => {
    if (!symbol) return null;
    return existingHoldings.find(h => h.symbol.toUpperCase() === symbol.toUpperCase()) || null;
  }, [existingHoldings, symbol]);

  const numQty = typeof quantity === 'number' ? quantity : 0;
  const numPrice = typeof price === 'number' ? price : 0;
  const grossAmountPaisa = Math.round(numQty * numPrice * 100);

  // Calculate estimated fees
  const brokerCommissionPaisa = calculateBrokerCommissionPaisa(grossAmountPaisa);
  const sebonFeePaisa = calculateSebonFeePaisa(grossAmountPaisa);
  const dpFeePaisa = grossAmountPaisa > 0 ? DP_FEE_PAISA : 0;
  const totalFeesPaisa = brokerCommissionPaisa + sebonFeePaisa + dpFeePaisa;
  const totalFeesRupees = totalFeesPaisa / 100;

  const netAmountRupees = type === 'buy' 
    ? (grossAmountPaisa + totalFeesPaisa) / 100 
    : (grossAmountPaisa - totalFeesPaisa) / 100;

  // Buy preview: Projected WAC
  const projectedWac = useMemo(() => {
    if (type !== 'buy' || numQty <= 0 || numPrice <= 0) return null;
    const currentQty = currentHolding?.quantity || 0;
    const currentWacPaisa = currentHolding?.avgBuyPrice || 0;
    const pricePaisa = Math.round(numPrice * 100);
    const newWacPaisa = calculateNewWac(currentQty, currentWacPaisa, numQty, pricePaisa);
    return newWacPaisa / 100;
  }, [type, numQty, numPrice, currentHolding]);

  // Sell preview: Projected Realized P&L
  const projectedRealizedPnl = useMemo(() => {
    if (type !== 'sell' || numQty <= 0 || numPrice <= 0 || !currentHolding) return null;
    const pricePaisa = Math.round(numPrice * 100);
    const pnlPaisa = calculateRealizedPnl(numQty, pricePaisa, currentHolding.avgBuyPrice, totalFeesPaisa);
    return pnlPaisa / 100;
  }, [type, numQty, numPrice, currentHolding, totalFeesPaisa]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!portfolioId || !symbol.trim() || !numQty || !numPrice) {
      toast.error("Please fill in all required fields.");
      return;
    }

    if (type === 'sell' && currentHolding && numQty > currentHolding.quantity) {
      toast.error(`Cannot sell more than available shares (${currentHolding.quantity} available).`);
      return;
    }

    try {
      setIsSubmitting(true);
      const fd = new FormData();
      fd.append("portfolioId", portfolioId);
      fd.append("symbol", symbol.trim().toUpperCase());
      fd.append("type", type);
      fd.append("quantity", String(numQty));
      fd.append("price", String(numPrice));
      fd.append("fees", String(totalFeesRupees));
      if (broker) fd.append("broker", broker);
      if (notes) fd.append("notes", notes);

      await recordStockTransaction(fd);
      toast.success(`Successfully recorded ${type.toUpperCase()} order for ${symbol.toUpperCase()}`);
      setOpen(false);
      router.refresh();
      onSuccess?.();
    } catch (err: any) {
      toast.error(err.message || "Failed to record transaction");
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogTrigger asChild>
        {trigger || (
          <Button className="bg-primary text-primary-foreground font-semibold rounded-xl text-xs gap-2">
            <Calculator size={14} />
            <span>Record Transaction</span>
          </Button>
        )}
      </DialogTrigger>

      <DialogContent className="sm:max-w-md p-6 border-border bg-card">
        <DialogHeader className="space-y-1">
          <DialogTitle className="text-xl font-medium tracking-tight">
            Record NEPSE Transaction
          </DialogTitle>
          <p className="text-xs text-muted-foreground font-light">
            Automated WAC cost basis and SEBON regulatory fee calculations.
          </p>
        </DialogHeader>

        {/* Buy / Sell Toggle Tabs */}
        <div className="grid grid-cols-2 gap-1 p-1 bg-muted/60 rounded-xl my-2">
          <button
            type="button"
            onClick={() => setType('buy')}
            className={`py-2 text-xs font-semibold rounded-lg flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
              type === 'buy'
                ? "bg-emerald-500 text-white shadow-sm"
                : "text-muted-foreground hover:text-foreground"
            }`}
          >
            <ArrowDownLeft size={14} />
            <span>BUY ORDER</span>
          </button>
          <button
            type="button"
            onClick={() => setType('sell')}
            className={`py-2 text-xs font-semibold rounded-lg flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
              type === 'sell'
                ? "bg-rose-500 text-white shadow-sm"
                : "text-muted-foreground hover:text-foreground"
            }`}
          >
            <ArrowUpRight size={14} />
            <span>SELL ORDER</span>
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          {/* Target Portfolio */}
          <div className="space-y-1.5">
            <label className="text-xs font-medium text-foreground">Target Portfolio</label>
            <Select value={portfolioId} onValueChange={(val) => { if (val) setPortfolioId(val); }}>
              <SelectTrigger className="w-full h-9 text-xs">
                <SelectValue placeholder="Select Portfolio">
                  {(val: any) => {
                    const match = portfolios.find(p => p.id === val);
                    return match ? match.name : (val ? val : "Select Portfolio");
                  }}
                </SelectValue>
              </SelectTrigger>
              <SelectContent>
                {portfolios.map(p => (
                  <SelectItem key={p.id} value={p.id} label={p.name} className="text-xs">
                    {p.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          {/* Symbol */}
          <div className="space-y-1.5">
            <label className="text-xs font-medium text-foreground">Stock Ticker Symbol</label>
            <div className="flex items-center gap-2">
              {symbol && <CompanyLogo symbol={symbol} size={36} />}
              <Input
                value={symbol}
                onChange={(e) => handleSymbolChange(e.target.value.toUpperCase())}
                placeholder="e.g. NABIL, HDL, SHIVM"
                required
                className="h-9 text-xs font-semibold tracking-wider uppercase font-mono"
              />
            </div>
            {activeStock && (
              <p className="text-[11px] text-muted-foreground flex items-center justify-between">
                <span>{activeStock.companyName}</span>
                <span className="font-numbers font-medium text-foreground">LTP: <Money major={activeStock.ltp} currency="NPR" numberFormatting="indian" /></span>
              </p>
            )}
          </div>

          {/* Quantity & Buy/Sell Price */}
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <label className="text-xs font-medium text-foreground">Quantity (Units)</label>
              <Input
                type="number"
                min="1"
                step="1"
                value={quantity}
                onChange={(e) => setQuantity(e.target.value === "" ? "" : parseInt(e.target.value, 10))}
                placeholder="100"
                required
                className="h-9 text-xs font-numbers"
              />
              {type === 'sell' && (
                <p className="text-[10px] text-muted-foreground">
                  Available: <span className="font-semibold text-foreground">{currentHolding?.quantity || 0}</span>
                </p>
              )}
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-medium text-foreground">Price per Share (NPR)</label>
              <Input
                type={isPrivacyMode && !priceFocused && price !== "" ? "text" : "number"}
                min="0.1"
                step="0.1"
                value={isPrivacyMode && !priceFocused && price !== "" ? MASKED_MONEY_INLINE : price}
                readOnly={isPrivacyMode && !priceFocused && price !== ""}
                onFocus={() => setPriceFocused(true)}
                onBlur={() => setPriceFocused(false)}
                onChange={(e) => setPrice(e.target.value === "" ? "" : parseFloat(e.target.value))}
                placeholder="580.00"
                required
                className="h-9 text-xs font-numbers"
              />
            </div>
          </div>

          {/* Optional Broker & Notes */}
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <label className="text-xs font-medium text-foreground">Broker Number</label>
              <Input
                value={broker}
                onChange={(e) => setBroker(e.target.value)}
                placeholder="e.g. 58, 49"
                className="h-9 text-xs"
              />
            </div>
            <div className="space-y-1.5">
              <label className="text-xs font-medium text-foreground">Notes (Optional)</label>
              <Input
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="SIP, Swing, etc."
                className="h-9 text-xs"
              />
            </div>
          </div>

          {/* Live Dynamic Calculations Summary Card */}
          <div className="p-3.5 rounded-xl border border-border/70 bg-card/40 space-y-2 text-xs">
            <div className="flex justify-between items-center text-muted-foreground">
              <span>Gross Trade Value:</span>
              <span className="font-numbers text-foreground">
                <Money cents={Math.round(grossAmountPaisa)} currency="NPR" numberFormatting="indian" />
              </span>
            </div>
            <div className="flex justify-between items-center text-muted-foreground text-[11px]">
              <span>SEBON & Broker Fees (inc. DP):</span>
              <span className="font-numbers text-foreground">
                <Money major={totalFeesRupees} currency="NPR" numberFormatting="indian" />
              </span>
            </div>
            <div className="flex justify-between items-center pt-1.5 border-t border-border/50 font-medium">
              <span className="text-foreground">
                {type === 'buy' ? 'Total Payable Amount:' : 'Net Receivable Amount:'}
              </span>
              <span className="font-numbers text-sm font-semibold text-primary">
                <Money major={netAmountRupees} currency="NPR" numberFormatting="indian" />
              </span>
            </div>

            {/* WAC projection on buy */}
            {type === 'buy' && projectedWac !== null && (
              <div className="mt-2 pt-2 border-t border-dashed border-border/60 text-[11px] text-muted-foreground flex justify-between items-center">
                <span>Weighted Avg Cost (WAC):</span>
                <span className="font-numbers font-semibold text-emerald-500">
                  <Money major={projectedWac} currency="NPR" numberFormatting="indian" />
                </span>
              </div>
            )}

            {/* Realized P&L projection on sell */}
            {type === 'sell' && projectedRealizedPnl !== null && (
              <div className="mt-2 pt-2 border-t border-dashed border-border/60 text-[11px] flex justify-between items-center">
                <span className="text-muted-foreground">Estimated Realized P&L:</span>
                <span className={`font-numbers font-semibold flex items-center gap-1 ${projectedRealizedPnl >= 0 ? 'text-emerald-500' : 'text-rose-500'}`}>
                  {projectedRealizedPnl >= 0 ? <TrendingUp size={12} /> : <TrendingDown size={12} />}
                  <Money major={projectedRealizedPnl} currency="NPR" numberFormatting="indian" />
                </span>
              </div>
            )}
          </div>

          <Button
            type="submit"
            disabled={Boolean(isSubmitting || (type === 'sell' && currentHolding && numQty > currentHolding.quantity))}
            className={`w-full font-semibold rounded-xl text-xs py-2.5 transition-all shadow-md ${
              type === 'buy'
                ? "bg-emerald-600 hover:bg-emerald-500 text-white shadow-emerald-500/20"
                : "bg-rose-600 hover:bg-rose-500 text-white shadow-rose-500/20"
            }`}
          >
            {isSubmitting 
              ? "Executing Order..." 
              : `Confirm & Record ${type.toUpperCase()} Order`
            }
          </Button>
        </form>
      </DialogContent>
    </Dialog>
  );
}
