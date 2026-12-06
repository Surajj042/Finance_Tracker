"use client";

import React, { useState, useMemo } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { recordStockTransaction } from "@/app/(workspace)/dashboard/investments/actions";
import { 
  calculateBrokerCommissionPaisa, 
  calculateSebonFeePaisa, 
  DP_FEE_PAISA, 
  calculateNewWac, 
  calculateRealizedPnl 
} from "@/lib/nepse-wac";
import { StockPrice } from "@/types/nepse";
import { toast } from "sonner";
import { ArrowDownLeft, ArrowUpRight, Calculator, Plus, TrendingUp, TrendingDown } from "lucide-react";
import { CompanyLogo } from "./company-logo";
import { Money } from "@/components/ui/money";
import { usePrivacy } from "@/hooks/use-privacy";
import { useQuickActions } from "@/components/layout/nav-shell";
import { MASKED_MONEY_INLINE } from "@/lib/currency";

interface PortfolioOption {
  id: string;
  name: string;
}

interface AccountOption {
  id: string;
  name: string;
  type?: string;
  balance?: number;
  creditLimit?: number | null;
  isArchived?: boolean;
}

interface HoldingOption {
  symbol: string;
  quantity: number;
  avgBuyPrice: number; // in paisa
}

interface BuySellStockDialogProps {
  portfolios: PortfolioOption[];
  accounts?: AccountOption[];
  activePortfolioId?: string;
  defaultSymbol?: string;
  stocks?: StockPrice[];
  existingHoldings?: HoldingOption[];
  trigger?: React.ReactNode;
  initialType?: 'buy' | 'sell' | 'add';
  onSuccess?: () => void;
}

export function BuySellStockDialog({
  portfolios,
  accounts: accountsProp,
  activePortfolioId,
  defaultSymbol = "",
  stocks = [],
  existingHoldings = [],
  trigger,
  initialType = 'buy',
  onSuccess,
}: BuySellStockDialogProps) {
  const { accounts: navAccounts = [] } = useQuickActions();
  const resolvedAccounts = useMemo<AccountOption[]>(() => {
    const source = accountsProp ?? (navAccounts as AccountOption[]);
    return source.filter((a) => !a.isArchived);
  }, [accountsProp, navAccounts]);

  const defaultAccountId = useMemo(() => {
    const preferred = resolvedAccounts.find((a) => {
      const t = (a.type || "").toLowerCase();
      return !t.includes("credit") && !t.includes("loan") && !t.includes("liab");
    });
    return preferred?.id || resolvedAccounts[0]?.id || "";
  }, [resolvedAccounts]);

  const [open, setOpen] = useState(false);
  const [type, setType] = useState<'buy' | 'sell' | 'add'>(initialType);
  const [portfolioId, setPortfolioId] = useState(activePortfolioId || portfolios[0]?.id || "");
  const [accountId, setAccountId] = useState(defaultAccountId);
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

  const activeAccountId = useMemo(() => {
    if (accountId && resolvedAccounts.some((a) => a.id === accountId)) {
      return accountId;
    }
    return defaultAccountId;
  }, [accountId, resolvedAccounts, defaultAccountId]);

  const selectedAccount = useMemo(
    () => resolvedAccounts.find((a) => a.id === activeAccountId) || null,
    [resolvedAccounts, activeAccountId]
  );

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
      setType(initialType);
      if (activePortfolioId) {
        setPortfolioId(activePortfolioId);
      } else if (!portfolioId && portfolios[0]?.id) {
        setPortfolioId(portfolios[0].id);
      }
      if (!accountId && defaultAccountId) {
        setAccountId(defaultAccountId);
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

  // Calculate estimated fees (0 for existing share entries without buy/sell)
  const brokerCommissionPaisa = type === 'add' ? 0 : calculateBrokerCommissionPaisa(grossAmountPaisa);
  const sebonFeePaisa = type === 'add' ? 0 : calculateSebonFeePaisa(grossAmountPaisa);
  const dpFeePaisa = type !== 'add' && grossAmountPaisa > 0 ? DP_FEE_PAISA : 0;
  const totalFeesPaisa = brokerCommissionPaisa + sebonFeePaisa + dpFeePaisa;
  const totalFeesRupees = totalFeesPaisa / 100;

  const netAmountPaisa = type === 'sell'
    ? grossAmountPaisa - totalFeesPaisa
    : grossAmountPaisa + totalFeesPaisa;
  const netAmountRupees = netAmountPaisa / 100;

  const insufficientBalanceMessage = useMemo(() => {
    if (type === 'add' || !selectedAccount || typeof selectedAccount.balance !== "number") {
      return null;
    }
    const cashDeltaPaisa = type === 'sell' ? netAmountPaisa : -netAmountPaisa;
    if (cashDeltaPaisa >= 0) return null;

    const projectedBalance = selectedAccount.balance + cashDeltaPaisa;
    const accType = (selectedAccount.type || "").toLowerCase();
    const isLiability =
      accType.includes("credit") || accType.includes("loan") || accType.includes("liab");

    if (!isLiability && projectedBalance < 0) {
      return `Insufficient balance in ${selectedAccount.name}.`;
    }
    if (
      isLiability &&
      typeof selectedAccount.creditLimit === "number" &&
      Math.abs(projectedBalance) > selectedAccount.creditLimit
    ) {
      return `Exceeds credit limit on ${selectedAccount.name}.`;
    }
    return null;
  }, [type, selectedAccount, netAmountPaisa]);

  // Buy / Add preview: Projected WAC
  const projectedWac = useMemo(() => {
    if ((type !== 'buy' && type !== 'add') || numQty <= 0 || numPrice <= 0) return null;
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

    if ((type === 'buy' || type === 'sell') && !activeAccountId) {
      toast.error("Please select an account for this order.");
      return;
    }

    if (insufficientBalanceMessage) {
      toast.error(insufficientBalanceMessage);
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
      fd.append("fees", String(type === 'add' ? 0 : totalFeesRupees));
      if (type !== 'add' && activeAccountId) {
        fd.append("accountId", activeAccountId);
      }
      if (broker) fd.append("broker", broker);
      if (notes) fd.append("notes", notes);

      await recordStockTransaction(fd);
      toast.success(
        type === 'add'
          ? `Added ${numQty} existing ${symbol.toUpperCase()} shares`
          : `Successfully recorded ${type.toUpperCase()} order for ${symbol.toUpperCase()}`
      );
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

      <DialogContent className="sm:max-w-md max-h-[90dvh] overflow-y-auto p-6 border-border bg-card">
        <DialogHeader className="space-y-1">
          <DialogTitle className="text-xl font-medium tracking-tight">
            Record NEPSE Transaction
          </DialogTitle>
          <p className="text-xs text-muted-foreground font-light">
            {type === 'add'
              ? "Add shares you already own without affecting any cash account."
              : "Synced with your cash account, WAC cost basis, and SEBON fees."}
          </p>
        </DialogHeader>

        {/* Buy / Sell / Add Existing Toggle Tabs */}
        <div className="grid grid-cols-3 gap-1 p-1 bg-muted/60 rounded-xl my-2">
          <button
            type="button"
            onClick={() => setType('buy')}
            className={`py-2 text-xs font-semibold rounded-lg flex items-center justify-center gap-1 transition-all cursor-pointer ${
              type === 'buy'
                ? "bg-emerald-500 text-white shadow-sm"
                : "text-muted-foreground hover:text-foreground"
            }`}
          >
            <ArrowDownLeft size={14} />
            <span>BUY</span>
          </button>
          <button
            type="button"
            onClick={() => setType('sell')}
            className={`py-2 text-xs font-semibold rounded-lg flex items-center justify-center gap-1 transition-all cursor-pointer ${
              type === 'sell'
                ? "bg-rose-500 text-white shadow-sm"
                : "text-muted-foreground hover:text-foreground"
            }`}
          >
            <ArrowUpRight size={14} />
            <span>SELL</span>
          </button>
          <button
            type="button"
            onClick={() => setType('add')}
            className={`py-2 text-xs font-semibold rounded-lg flex items-center justify-center gap-1 transition-all cursor-pointer ${
              type === 'add'
                ? "bg-primary text-primary-foreground shadow-sm"
                : "text-muted-foreground hover:text-foreground"
            }`}
          >
            <Plus size={14} />
            <span>EXISTING</span>
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          {/* Target Portfolio */}
          <div className="space-y-1.5">
            <label className="text-xs font-medium text-foreground">Target Portfolio</label>
            <Select value={portfolioId} onValueChange={(val) => { if (val) setPortfolioId(val); }}>
              <SelectTrigger aria-label="Target Portfolio" className="w-full h-9 text-base lg:text-xs">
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

          {/* Account Selector for Buy / Sell */}
          {type !== 'add' && (
            <div className="space-y-1.5">
              <label className="text-xs font-medium text-foreground">
                {type === 'buy' ? 'Pay from Account' : 'Deposit to Account'}
              </label>
              {resolvedAccounts.length === 0 ? (
                <div className="rounded-xl border border-dashed border-border bg-muted/30 p-3 text-xs text-muted-foreground flex items-center justify-between gap-2">
                  <span>Create an account first to {type} shares, or use Existing.</span>
                  <Link
                    href="/dashboard/accounts"
                    onClick={() => setOpen(false)}
                    className="text-primary font-medium hover:underline shrink-0"
                  >
                    Accounts
                  </Link>
                </div>
              ) : (
                <>
                  <Select value={activeAccountId} onValueChange={(val) => { if (val) setAccountId(val); }}>
                    <SelectTrigger className="w-full h-9 text-base lg:text-xs" aria-label={type === 'buy' ? 'Pay from Account' : 'Deposit to Account'}>
                      <SelectValue placeholder="Select Account">
                        {(val: any) => {
                          const match = resolvedAccounts.find(a => a.id === val);
                          return match ? match.name : "Select Account";
                        }}
                      </SelectValue>
                    </SelectTrigger>
                    <SelectContent>
                      {resolvedAccounts.map(acc => (
                        <SelectItem key={acc.id} value={acc.id} label={acc.name} className="text-xs">
                          <div className="flex items-center justify-between gap-3 w-full">
                            <span>{acc.name}</span>
                            {typeof acc.balance === "number" && (
                              <span className="text-[11px] text-muted-foreground font-numbers">
                                <Money cents={acc.balance} />
                              </span>
                            )}
                          </div>
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  {insufficientBalanceMessage && (
                    <p className="text-[11px] text-destructive font-medium" role="alert">
                      {insufficientBalanceMessage}
                    </p>
                  )}
                </>
              )}
            </div>
          )}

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
              <label className="text-xs font-medium text-foreground">
                {type === 'add' ? 'Avg Buy Price (NPR)' : 'Price per Share (NPR)'}
              </label>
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
              <span>{type === 'add' ? 'Total Cost Basis:' : 'Gross Trade Value:'}</span>
              <span className="font-numbers text-foreground">
                <Money cents={Math.round(grossAmountPaisa)} currency="NPR" numberFormatting="indian" />
              </span>
            </div>
            {type !== 'add' ? (
              <>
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
              </>
            ) : (
              <p className="text-[11px] text-muted-foreground pt-1 border-t border-border/50">
                No cash account deduction — adds directly to portfolio holdings.
              </p>
            )}

            {/* WAC projection on buy / add */}
            {(type === 'buy' || type === 'add') && projectedWac !== null && (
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
            disabled={Boolean(
              isSubmitting ||
              (type !== 'add' && !activeAccountId) ||
              Boolean(insufficientBalanceMessage) ||
              (type === 'sell' && currentHolding && numQty > currentHolding.quantity)
            )}
            className={`w-full font-semibold rounded-xl text-xs py-2.5 transition-all shadow-md cursor-pointer ${
              type === 'buy'
                ? "bg-emerald-600 hover:bg-emerald-500 text-white shadow-emerald-500/20"
                : type === 'sell'
                  ? "bg-rose-600 hover:bg-rose-500 text-white shadow-rose-500/20"
                  : "bg-primary hover:bg-primary/90 text-primary-foreground shadow-primary/20"
            }`}
          >
            {isSubmitting
              ? "Saving..."
              : type === 'add'
                ? "Add Existing Shares"
                : `Confirm & Record ${type.toUpperCase()} Order`}
          </Button>
        </form>
      </DialogContent>
    </Dialog>
  );
}
