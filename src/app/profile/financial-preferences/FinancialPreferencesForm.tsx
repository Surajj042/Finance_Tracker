"use client";

import React, { useState, useMemo } from "react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";
import { updateFinancialPreferences } from "../actions";
import { usePreferences } from "@/components/providers/preferences-provider";
import { formatMoney } from "@/lib/currency";
import { toast } from "sonner";
import { DollarSign, Sparkles, AlertTriangle, Calendar, TrendingDown, ArrowRight, Gauge } from "lucide-react";

const CURRENCIES = [
  { code: "USD", symbol: "$", name: "US Dollar", flag: "🇺🇸" },
  { code: "NPR", symbol: "Rs", name: "Nepalese Rupee", flag: "🇳🇵" },
  { code: "INR", symbol: "₹", name: "Indian Rupee", flag: "🇮🇳" },
  { code: "EUR", symbol: "€", name: "Euro", flag: "🇪🇺" },
  { code: "GBP", symbol: "£", name: "British Pound", flag: "🇬🇧" },
  { code: "JPY", symbol: "¥", name: "Japanese Yen", flag: "🇯🇵" },
  { code: "CAD", symbol: "$", name: "Canadian Dollar", flag: "🇨🇦" },
  { code: "AUD", symbol: "$", name: "Australian Dollar", flag: "🇦🇺" },
];

const NUMBER_FORMATS = [
  { id: "comma", label: "US Standard (1,234,567.89)", example: "1,234,567.89" },
  { id: "indian", label: "South Asian Lakh/Crore (12,34,567.89)", example: "12,34,567.89" },
  { id: "period", label: "European Period (1.234.567,89)", example: "1.234.567,89" },
  { id: "space", label: "International Space (1 234 567.89)", example: "1 234 567.89" },
];

export function FinancialPreferencesForm({ 
  initialData 
}: { 
  initialData: {
    currency: string;
    numberFormatting: string;
    decimalPrecision: string;
    fiscalYearStart: string;
    defaultReportingPeriod: string;
    budgetWarningThreshold: number;
  } 
}) {
  const { updateClientPreferences } = usePreferences();
  const [isLoading, setIsLoading] = useState(false);

  // Controlled states for instant live formatting playground
  const [currency, setCurrency] = useState(initialData.currency || "USD");
  const [numberFormatting, setNumberFormatting] = useState(initialData.numberFormatting || "comma");
  const [decimalPrecision, setDecimalPrecision] = useState(initialData.decimalPrecision || "2");
  const [budgetThreshold, setBudgetThreshold] = useState(initialData.budgetWarningThreshold || 80);
  const [fiscalYearStart, setFiscalYearStart] = useState(initialData.fiscalYearStart || "1");
  const [defaultReportingPeriod, setDefaultReportingPeriod] = useState(initialData.defaultReportingPeriod || "month");

  // Format samples in real time
  const sampleBalanceFormatted = useMemo(() => {
    return formatMoney(125075050, {
      currency,
      numberFormatting,
      decimalPrecision,
    });
  }, [currency, numberFormatting, decimalPrecision]);

  const sampleExpenseFormatted = useMemo(() => {
    return formatMoney(4580, {
      currency,
      numberFormatting,
      decimalPrecision,
    });
  }, [currency, numberFormatting, decimalPrecision]);

  const sampleHighHoldingFormatted = useMemo(() => {
    return formatMoney(1289000000, {
      currency,
      numberFormatting,
      decimalPrecision,
    });
  }, [currency, numberFormatting, decimalPrecision]);

  const thresholdColor = budgetThreshold >= 85 
    ? "text-rose-500 bg-rose-500/10 border-rose-500/30" 
    : budgetThreshold >= 70 
    ? "text-amber-500 bg-amber-500/10 border-amber-500/30" 
    : "text-emerald-500 bg-emerald-500/10 border-emerald-500/30";

  const thresholdBarColor = budgetThreshold >= 85 
    ? "bg-rose-500" 
    : budgetThreshold >= 70 
    ? "bg-amber-500" 
    : "bg-emerald-500";

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    try {
      setIsLoading(true);

      await updateFinancialPreferences(
        currency,
        numberFormatting,
        decimalPrecision,
        fiscalYearStart,
        defaultReportingPeriod,
        budgetThreshold
      );

      updateClientPreferences({
        currency,
        numberFormatting,
        decimalPrecision,
        fiscalYearStart,
        defaultReportingPeriod,
        budgetWarningThreshold: budgetThreshold,
      });

      toast.success("Financial preferences saved successfully");
    } catch {
      toast.error("Failed to update financial preferences");
    } finally {
      setIsLoading(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-6">
      {/* Live Ledger Format Sandbox Ticker */}
      <Card className="border-primary/30 bg-gradient-to-br from-card via-card to-primary/5 shadow-xs overflow-hidden">
        <CardHeader className="pb-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Sparkles className="w-5 h-5 text-primary" />
              <CardTitle className="text-base font-semibold">Live Ledger Format Sandbox</CardTitle>
            </div>
            <Badge variant="outline" className="border-primary/40 text-primary font-mono text-xs">
              {currency} • {numberFormatting.toUpperCase()}
            </Badge>
          </div>
          <CardDescription>
            See exactly how numbers and monetary amounts will render across your FinSpace accounts, portfolios, and reports.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 p-3.5 bg-background/80 rounded-xl border border-border">
            <div className="space-y-1">
              <p className="text-[11px] font-medium text-muted-foreground uppercase tracking-wider">Total Portfolio</p>
              <p className="text-base sm:text-lg font-bold font-numbers text-foreground truncate">
                {sampleBalanceFormatted}
              </p>
            </div>
            <div className="space-y-1 border-t sm:border-t-0 sm:border-l border-border pt-2 sm:pt-0 sm:pl-3">
              <p className="text-[11px] font-medium text-muted-foreground uppercase tracking-wider">Sample Expense</p>
              <p className="text-base sm:text-lg font-bold font-numbers text-rose-500 truncate">
                -{sampleExpenseFormatted}
              </p>
            </div>
            <div className="space-y-1 border-t sm:border-t-0 sm:border-l border-border pt-2 sm:pt-0 sm:pl-3">
              <p className="text-[11px] font-medium text-muted-foreground uppercase tracking-wider">High Net Worth Value</p>
              <p className="text-base sm:text-lg font-bold font-numbers text-primary truncate">
                {sampleHighHoldingFormatted}
              </p>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Currency & Numeric Styling */}
      <Card>
        <CardHeader>
          <CardTitle>Currency & Number Styling</CardTitle>
          <CardDescription>Select your base financial denomination and decimal conventions.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-6">
          <div className="space-y-2">
            <label className="text-xs font-semibold text-muted-foreground uppercase tracking-wider block">
              Default Ledger Currency
            </label>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
              {CURRENCIES.map((curr) => {
                const isSelected = currency === curr.code;
                return (
                  <button
                    key={curr.code}
                    type="button"
                    onClick={() => setCurrency(curr.code)}
                    className={`flex items-center gap-2.5 p-3 rounded-xl border text-left transition-all cursor-pointer ${
                      isSelected 
                        ? 'border-primary bg-primary/10 ring-1 ring-primary shadow-2xs' 
                        : 'border-border bg-card/60 hover:border-primary/40'
                    }`}
                  >
                    <span className="text-xl shrink-0">{curr.flag}</span>
                    <div className="min-w-0">
                      <p className="text-xs font-bold leading-tight flex items-center gap-1">
                        <span>{curr.code}</span>
                        <span className="text-[10px] text-muted-foreground font-normal">({curr.symbol})</span>
                      </p>
                      <p className="text-[10px] text-muted-foreground truncate leading-tight mt-0.5">{curr.name}</p>
                    </div>
                  </button>
                );
              })}
            </div>
            <p className="text-xs text-muted-foreground/80 mt-1">
              Note: Changing your display currency formats amounts in your chosen unit; past stored ledger values remain unchanged.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-5 pt-4 border-t border-border/60">
            <div className="space-y-2">
              <label className="text-sm font-medium">Number Grouping System</label>
              <Select value={numberFormatting} onValueChange={(val) => { if (val) setNumberFormatting(val); }}>
                <SelectTrigger className="bg-background border-border">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {NUMBER_FORMATS.map((fmt) => (
                    <SelectItem key={fmt.id} value={fmt.id}>
                      {fmt.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <p className="text-xs text-muted-foreground">
                Supports Lakh/Crore systems for South Asian markets as well as US/EU standards.
              </p>
            </div>

            <div className="space-y-2">
              <label className="text-sm font-medium">Decimal Precision</label>
              <Select value={decimalPrecision} onValueChange={(val) => { if (val) setDecimalPrecision(val); }}>
                <SelectTrigger className="bg-background border-border">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="0">0 decimals (e.g. $1,234)</SelectItem>
                  <SelectItem value="2">2 decimals (Standard, e.g. $1,234.56)</SelectItem>
                  <SelectItem value="3">3 decimals (High precision, e.g. $1,234.560)</SelectItem>
                </SelectContent>
              </Select>
              <p className="text-xs text-muted-foreground">
                Sets the default number of decimal places across tables and cards.
              </p>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Reporting & Budgeting Rules */}
      <Card>
        <CardHeader>
          <CardTitle>Reporting & Budget Thresholds</CardTitle>
          <CardDescription>Configure analytical default views and budget alert sensitivity.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-6">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            <div className="space-y-2">
              <label className="text-sm font-medium flex items-center gap-1.5">
                <Calendar size={14} className="text-primary" />
                <span>Fiscal Year Start Month</span>
              </label>
              <Select value={fiscalYearStart} onValueChange={(val) => { if (val) setFiscalYearStart(val); }}>
                <SelectTrigger className="bg-background border-border">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="1">January (Standard Calendar)</SelectItem>
                  <SelectItem value="4">April (UK / India / Japan)</SelectItem>
                  <SelectItem value="7">July (Nepal Shrawan / Australia / US Gov)</SelectItem>
                  <SelectItem value="10">October (US Federal)</SelectItem>
                </SelectContent>
              </Select>
              <p className="text-xs text-muted-foreground">
                Aligns annual budget resets and year-to-date reporting charts with your tax year.
              </p>
            </div>

            <div className="space-y-2">
              <label className="text-sm font-medium flex items-center gap-1.5">
                <TrendingDown size={14} className="text-primary" />
                <span>Default Reporting Period</span>
              </label>
              <Select value={defaultReportingPeriod} onValueChange={(val) => { if (val) setDefaultReportingPeriod(val); }}>
                <SelectTrigger className="bg-background border-border">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="month">Monthly Overview</SelectItem>
                  <SelectItem value="quarter">Quarterly Aggregation</SelectItem>
                  <SelectItem value="year">Yearly Trajectory</SelectItem>
                  <SelectItem value="30days">Trailing 30 Days</SelectItem>
                </SelectContent>
              </Select>
              <p className="text-xs text-muted-foreground">
                Initial aggregation level applied when opening the Reports & Analytics view.
              </p>
            </div>
          </div>

          {/* Interactive Budget Warning Threshold Slider */}
          <div className="pt-4 border-t border-border/60 space-y-3">
            <div className="flex items-center justify-between">
              <div className="space-y-0.5">
                <label className="text-sm font-medium flex items-center gap-1.5">
                  <Gauge size={15} className="text-primary" />
                  <span>Budget Warning Threshold</span>
                </label>
                <p className="text-xs text-muted-foreground">
                  Trigger warning indicators and notifications when spending reaches this ratio of envelope limit.
                </p>
              </div>
              <Badge variant="outline" className={`font-mono font-bold text-sm px-2.5 py-0.5 border ${thresholdColor}`}>
                {budgetThreshold}%
              </Badge>
            </div>

            <div className="space-y-2">
              <input
                type="range"
                min="50"
                max="100"
                step="5"
                value={budgetThreshold}
                onChange={(e) => setBudgetThreshold(Number(e.target.value))}
                className="w-full h-2 bg-muted rounded-lg appearance-none cursor-pointer accent-primary"
                aria-label="Budget Warning Threshold Slider"
              />
              <div className="h-1.5 w-full bg-muted/60 rounded-full overflow-hidden flex">
                <div 
                  className={`h-full transition-all duration-200 ${thresholdBarColor}`} 
                  style={{ width: `${budgetThreshold}%` }} 
                />
              </div>
              <div className="flex justify-between text-[10px] text-muted-foreground font-mono">
                <span>50% (Conservative)</span>
                <span>80% (Recommended)</span>
                <span>100% (Strict)</span>
              </div>
            </div>
          </div>

          <div className="flex items-center justify-between pt-4 border-t border-border/50">
            <p className="text-xs text-muted-foreground">
              Applied automatically across cash-flow reports and planning envelopes.
            </p>
            <Button type="submit" disabled={isLoading}>
              {isLoading ? "Saving..." : "Save Preferences"}
            </Button>
          </div>
        </CardContent>
      </Card>
    </form>
  );
}
