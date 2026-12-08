"use client";

import { CompactHeader } from "@/components/layout/compact-header";

import React, { useState } from "react";
import { motion, useReducedMotion } from "framer-motion";
import Image from "next/image";
import { 
  Download, TrendingUp, TrendingDown, Zap
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { ProfileDropdown } from "@/components/layout/ProfileDropdown";
import { NotificationDropdown } from "@/components/notifications/NotificationDropdown";
import { GlobalSearch } from "@/components/layout/global-search";
import { PrivacyToggle } from "@/components/layout/privacy-toggle";
import { Money } from "@/components/ui/money";
import { redactMonetaryText } from "@/lib/currency";
import { cn } from "cn";
import { useNavPlacement } from "@/components/layout/nav-shell";
import { ForecastSection } from "@/components/reports/forecast-section";
import { AiReportsSection } from "@/components/reports/ai-reports-section";
import { 
  AreaChart, Area, XAxis, YAxis, ResponsiveContainer, Tooltip as RechartsTooltip, 
  BarChart, Bar, CartesianGrid, LineChart, Line
} from "recharts";
import { usePreferences } from "@/components/providers/preferences-provider";
import { usePrivacy } from "@/hooks/use-privacy";
import { calculateSavingsRate } from "@/lib/financial";

export default function ReportsClient({
  yearlyData,
  categoryRankings,
  insights,
  keyMetrics,
  user,
  isCustomCycle: propIsCustomCycle,
  activeCycleLabel,
}: { 
  yearlyData: any[], 
  categoryRankings: any[], 
  insights: any[], 
  keyMetrics: any,
  user?: any,
  isCustomCycle?: boolean,
  activeCycleLabel?: string,
}) {
  const prefersReduced = useReducedMotion();
  const { navPlacement } = useNavPlacement();
  const { formatCurrency, currencySymbol, preferences, budgetCycle } = usePreferences();
  const { isPrivacyMode, settings: privacySettings } = usePrivacy();
  const isCustomCycle =
    propIsCustomCycle ??
    Boolean(
      budgetCycle &&
        (budgetCycle.cycleStartDay !== 1 || budgetCycle.shiftWeekendToFriday)
    );
  const periodUnit = isCustomCycle ? "cycle" : "month";
  
  const preferredRange = React.useMemo(() => {
    const pref = preferences.defaultReportingPeriod || preferences.reportingPeriod;
    if (pref === "month" || pref === "monthly" || pref === "30days") return "monthly";
    if (pref === "quarter" || pref === "quarterly") return "quarterly";
    if (pref === "year" || pref === "yearly") return "yearly";
    return "yearly";
  }, [preferences.defaultReportingPeriod, preferences.reportingPeriod]);

  const [selectedRange, setSelectedRange] = useState<string | null>(null);
  const range = selectedRange ?? preferredRange;
  const setRange = (newRange: string) => setSelectedRange(newRange);

  const displayData = React.useMemo(() => {
    if (range === 'monthly') {
      return yearlyData.slice(-6);
    }
    if (range === 'quarterly') {
      const quarters = [];
      for (let i = 0; i < yearlyData.length; i += 3) {
        const chunk = yearlyData.slice(i, i + 3);
        if (chunk.length === 0) continue;
        const totalIncome = chunk.reduce((sum, m) => sum + m.income, 0);
        const totalExpense = chunk.reduce((sum, m) => sum + m.expense, 0);
        const first = chunk[0];
        const last = chunk[chunk.length - 1];
        const year = last.year || first.year || "";
        const quarterLabel = year
          ? `Q${Math.floor(i / 3) + 1} ${year} (${first.month}-${last.month})`
          : `Q${Math.floor(i / 3) + 1} (${first.month}-${last.month})`;
        const lastNw = last.netWorth;
        const savingsRate = calculateSavingsRate(
          Math.round(totalIncome * 100),
          Math.round(totalExpense * 100)
        );
        quarters.push({
          month: quarterLabel,
          period: quarterLabel,
          year,
          income: Math.round(totalIncome * 100) / 100,
          expense: Math.round(totalExpense * 100) / 100,
          netSavings: Math.round((totalIncome - totalExpense) * 100) / 100,
          netWorth: lastNw,
          savingsRate,
        });
      }
      return quarters;
    }
    return yearlyData;
  }, [range, yearlyData]);

  const handleExport = () => {
    const escapeCsv = (value: unknown) => {
      let str = value === null || value === undefined ? '' : String(value);
      // If it's a valid numeric value or percentage, keep bare so spreadsheet apps recognize as numbers
      if (!/^-?\d+(\.\d+)?%?$/.test(str)) {
        if (/^[=+\-@\t\r]/.test(str)) str = "'" + str;
      }
      return `"${str.replace(/"/g, '""')}"`;
    };

    const currencyCode = preferences.currency || "NPR";
    const csvHeader = [
      "Period",
      `Income (${currencyCode})`,
      `Expense (${currencyCode})`,
      `Net Savings (${currencyCode})`,
      "Savings Rate (%)",
      `Net Worth (${currencyCode})`
    ].map(escapeCsv).join(",") + "\n";

    const csvRows = displayData.map(row => {
      const periodLabel = row.period || (row.year ? `${row.month} ${row.year}` : row.month);
      const income = Number(row.income || 0);
      const expense = Number(row.expense || 0);
      const netSavings = Number(row.netSavings ?? (income - expense));
      const savingsRate = Number(row.savingsRate || 0);
      const netWorth = Number(row.netWorth || 0);

      return [
        escapeCsv(periodLabel),
        escapeCsv(income.toFixed(2)),
        escapeCsv(expense.toFixed(2)),
        escapeCsv(netSavings.toFixed(2)),
        escapeCsv(`${savingsRate.toFixed(1)}%`),
        escapeCsv(netWorth.toFixed(2))
      ].join(",");
    });

    const totalIncome = displayData.reduce((sum, r) => sum + Number(r.income || 0), 0);
    const totalExpense = displayData.reduce((sum, r) => sum + Number(r.expense || 0), 0);
    const totalNetSavings = totalIncome - totalExpense;
    const avgSavingsRate = calculateSavingsRate(
      Math.round(totalIncome * 100),
      Math.round(totalExpense * 100)
    );
    const latestNetWorth = displayData[displayData.length - 1]?.netWorth ?? 0;

    const summaryRow = [
      escapeCsv("Total / Summary"),
      escapeCsv(totalIncome.toFixed(2)),
      escapeCsv(totalExpense.toFixed(2)),
      escapeCsv(totalNetSavings.toFixed(2)),
      escapeCsv(`${avgSavingsRate.toFixed(1)}%`),
      escapeCsv(Number(latestNetWorth).toFixed(2))
    ].join(",");

    const csvContent = csvHeader + csvRows.join("\n") + "\n" + summaryRow;
    const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.setAttribute("download", `financial_report_${range}_${new Date().toISOString().split('T')[0]}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };
  
  const formatMoney = (val: number) => formatCurrency(Math.round(val * 100));
  const formatTrend = (val: number) => `${val > 0 ? '+' : ''}${val.toFixed(1)}%`;
  const formatPointsTrend = (val: number) => `${val > 0 ? '+' : ''}${val.toFixed(1)} pts`;

  return (
    <>
      <CompactHeader placement={navPlacement} className={`h-16 border-b border-border px-4 md:px-8 flex items-center justify-between max-lg:bg-background max-lg:backdrop-blur-none bg-background/80 backdrop-blur-md z-10 shrink-0 ${navPlacement === 'top' ? 'lg:hidden' : ''}`}>
          <div className="flex items-center gap-4">
            <div className="lg:hidden">
              <Image src="/brand/icon.svg" alt="FinSpace Logo" width={32} height={32} className="rounded-full shadow-[0_0_15px_rgba(37,99,255,0.4)]" />
            </div>
            <h1 className="text-lg font-medium hidden sm:block">Financial Reports</h1>
          </div>
          
          <div className="flex items-center gap-2 shrink-0">
            <GlobalSearch />
            <div className="hidden min-[360px]:flex">
              <PrivacyToggle />
            </div>
            <NotificationDropdown />
            <ProfileDropdown user={user} />
          </div>
      </CompactHeader>

      <main className="flex-1 overflow-y-auto w-full">
        <div className="px-4 sm:px-6 lg:px-8 pt-6 md:pt-8 pb-[calc(7rem+env(safe-area-inset-bottom))] lg:pb-12 max-w-7xl 2xl:max-w-[1600px] mx-auto w-full flex flex-col">
        <div className="flex flex-col md:flex-row justify-between items-start md:items-end gap-6 mb-8 shrink-0">
          <div>
            <div className="flex flex-wrap items-center gap-2.5 mb-1">
              <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight text-foreground">Analytics</h1>
              {isCustomCycle && activeCycleLabel && (
                <span className="text-xs font-medium px-2.5 py-0.5 rounded-full border border-primary/30 bg-primary/10 text-primary">
                  Cycle: {activeCycleLabel}
                </span>
              )}
            </div>
            <p className="text-muted-foreground text-sm">Deep dive into your financial intelligence.</p>
          </div>
          
          <div className="flex flex-wrap items-center gap-3 w-full md:w-auto">
            <div className="bg-accent/50 p-1 rounded-lg border border-border flex shrink-0 overflow-x-auto hide-scrollbar w-full md:w-auto">
              {[
                { key: "monthly", label: isCustomCycle ? "Cycles" : "Monthly" },
                { key: "quarterly", label: "Quarterly" },
                { key: "yearly", label: "Yearly" },
              ].map((tab) => (
                <button
                  key={tab.key}
                  onClick={() => setRange(tab.key)}
                  className={`px-4 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                    range === tab.key ? "bg-background text-foreground shadow-sm border border-border" : "text-muted-foreground hover:text-foreground"
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
            <Button onClick={handleExport} variant="outline" className="border-border hover:bg-accent hover:text-foreground shadow-sm w-full md:w-auto">
              <Download size={16} className="mr-2" /> Export Report
            </Button>
          </div>
        </div>

        <motion.div initial={prefersReduced ? false : { opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={prefersReduced ? { duration: 0 } : { duration: 0.6 }} className="grid grid-cols-1 min-[380px]:grid-cols-2 md:grid-cols-6 lg:grid-cols-5 gap-3 sm:gap-4 md:gap-6 mb-10">
          <MetricBlock title="Net Income" value={<Money major={keyMetrics.netIncome} variant="display" />} trend={formatTrend(keyMetrics.netIncomeTrend)} isPositive={keyMetrics.netIncomeTrend >= 0} unit={periodUnit} className="md:col-span-2 lg:col-span-1" />
          <MetricBlock title="Total Spending" value={<Money major={keyMetrics.totalSpending} variant="display" />} trend={formatTrend(keyMetrics.expenseTrend)} isPositive={keyMetrics.expenseTrend <= 0} unit={periodUnit} className="md:col-span-2 lg:col-span-1" />
          <MetricBlock title="Savings Rate" value={`${keyMetrics.savingsRate.toFixed(1)}%`} trend={formatPointsTrend(keyMetrics.savingsRateTrend)} isPositive={keyMetrics.savingsRateTrend >= 0} unit={periodUnit} className="md:col-span-2 lg:col-span-1" />
          <MetricBlock title="Avg. Spending" value={<Money major={keyMetrics.avgSpending} variant="display" />} trend={formatTrend(keyMetrics.avgSpendingTrend)} isPositive={keyMetrics.avgSpendingTrend <= 0} unit={periodUnit} className="md:col-span-3 lg:col-span-1" />
          <MetricBlock title="Net Worth Change" value={<Money major={keyMetrics.nwChange} variant="display" />} trend={formatTrend(keyMetrics.nwTrend)} isPositive={keyMetrics.nwTrend >= 0} unit={periodUnit} className="min-[380px]:col-span-2 md:col-span-3 lg:col-span-1" />
        </motion.div>

        <motion.section initial={prefersReduced ? false : { opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={prefersReduced ? { duration: 0 } : { duration: 0.6, delay: 0.1 }} className="mb-10 bg-card/20 border border-border rounded-2xl p-6 relative overflow-hidden">
          <div className="absolute top-0 right-0 w-[400px] h-[400px] bg-primary/5 blur-[100px] rounded-full pointer-events-none" />
          
          <div className="flex items-center gap-2 mb-6">
            <Zap className="w-4 h-4 text-primary" />
            <h3 className="text-sm font-medium uppercase tracking-widest text-primary">Financial Intelligence</h3>
          </div>
          
          <div className={`grid gap-4 sm:gap-6 relative z-10 ${
            insights.length === 1
              ? "grid-cols-1"
              : insights.length === 2
              ? "grid-cols-1 md:grid-cols-2"
              : "grid-cols-1 md:grid-cols-2 lg:grid-cols-3"
          }`}>
            {insights.map((insight, i) => (
              <div key={i} className="flex items-center gap-4 p-4 rounded-xl bg-background/50 border border-border/50">
                <div className={`shrink-0 ${insight.positive ? 'text-emerald-700 dark:text-emerald-400' : 'text-amber-700 dark:text-amber-400'}`}>
                  {insight.positive ? <TrendingDown size={18} /> : <TrendingUp size={18} />}
                </div>
                <p className="text-sm text-foreground/90 leading-relaxed font-medium">
                  {isPrivacyMode ? redactMonetaryText(insight.text) : insight.text}
                </p>
              </div>
            ))}
          </div>
        </motion.section>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 mb-8">
          <motion.section initial={prefersReduced ? false : { opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={prefersReduced ? { duration: 0 } : { duration: 0.6, delay: 0.2 }} className="lg:col-span-8 flex flex-col gap-6">
            <div className="flex items-center justify-between border-b border-border pb-4">
              <h3 className="text-lg font-medium">Income vs Expenses</h3>
            </div>
            
            <div className="h-[350px] w-full bg-card/10 border border-border/50 rounded-xl p-4">
              <div className={cn("h-full w-full transition-[filter,opacity] duration-200 motion-reduce:transition-none", isPrivacyMode && privacySettings.blurCharts && "blur-md opacity-70 pointer-events-none select-none")}>
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={displayData} margin={{ top: 10, right: 10, left: 10, bottom: 0 }} barGap={4}>
                    <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="rgba(255,255,255,0.05)" />
                    <XAxis dataKey="month" axisLine={false} tickLine={false} tick={{ fill: 'var(--muted-foreground)', fontSize: 12 }} dy={10} />
                    <YAxis axisLine={false} tickLine={false} width={isPrivacyMode ? 8 : 55} tick={isPrivacyMode ? false : { fill: 'var(--muted-foreground)', fontSize: 11 }} tickFormatter={(val) => isPrivacyMode ? "" : `${currencySymbol}${currencySymbol.length > 1 ? ' ' : ''}${Math.round(val/1000)}k`} />
                    {!isPrivacyMode && (
                      <RechartsTooltip 
                        contentStyle={{ backgroundColor: 'var(--card)', borderColor: 'var(--border)', borderRadius: '8px', color: 'var(--foreground)' }}
                        itemStyle={{ color: 'var(--foreground)' }}
                        cursor={{ fill: 'var(--muted)' }}
                        formatter={(value: any, name: any) => [formatMoney(Number(value || 0)), name === 'income' ? 'Income' : name === 'expense' ? 'Expense' : String(name)]}
                      />
                    )}
                    <Bar dataKey="income" fill="#2563FF" radius={[4, 4, 0, 0]} maxBarSize={40} />
                    <Bar dataKey="expense" fill="#383838" radius={[4, 4, 0, 0]} maxBarSize={40} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
          </motion.section>

          <motion.section initial={prefersReduced ? false : { opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={prefersReduced ? { duration: 0 } : { duration: 0.6, delay: 0.3 }} className="lg:col-span-4 flex flex-col gap-6">
            <div className="flex items-center justify-between border-b border-border pb-4">
              <h3 className="text-lg font-medium">Savings Rate</h3>
            </div>
            
            <div className="h-[350px] w-full bg-card/10 border border-border/50 rounded-xl p-4 relative flex flex-col">
              <div className="absolute top-6 left-6 z-10">
                <p className="text-3xl font-medium font-numbers">{keyMetrics.savingsRate.toFixed(1)}%</p>
                <p className="text-xs text-muted-foreground uppercase tracking-widest mt-1">Current Rate</p>
              </div>
              <div className={cn("h-full w-full mt-auto transition-[filter,opacity] duration-200 motion-reduce:transition-none", isPrivacyMode && privacySettings.blurCharts && "blur-md opacity-70 pointer-events-none select-none")}>
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={displayData} margin={{ top: 80, right: 10, left: -20, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="rgba(255,255,255,0.05)" />
                    <XAxis dataKey="month" axisLine={false} tickLine={false} tick={{ fill: 'var(--muted-foreground)', fontSize: 12 }} dy={10} />
                    <YAxis hide domain={[(dataMin: number) => Math.min(0, Math.floor(dataMin)), (dataMax: number) => Math.max(100, Math.ceil(dataMax))]} />
                    <RechartsTooltip 
                      contentStyle={{ backgroundColor: 'var(--card)', borderColor: 'var(--border)', borderRadius: '8px', color: 'var(--foreground)' }}
                      itemStyle={{ color: 'var(--foreground)' }}
                    />
                    <Line type="monotone" dataKey="savingsRate" stroke="#34D399" strokeWidth={3} dot={{ r: 4, fill: '#34D399', strokeWidth: 0 }} activeDot={{ r: 6, strokeWidth: 0 }} />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            </div>
          </motion.section>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 mb-10">
          <motion.section initial={prefersReduced ? false : { opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={prefersReduced ? { duration: 0 } : { duration: 0.6, delay: 0.4 }} className="lg:col-span-8 flex flex-col gap-6">
            <div className="flex items-center justify-between border-b border-border pb-4">
              <h3 className="text-lg font-medium">Net Worth History</h3>
            </div>
            
            <div className="h-[350px] w-full bg-card/10 border border-border/50 rounded-xl p-4 relative">
              <div className="absolute top-6 left-6 z-10">
                <p className="text-3xl font-medium font-numbers"><Money major={yearlyData[yearlyData.length-1]?.netWorth || 0} variant="display" /></p>
                <p className="text-xs text-muted-foreground uppercase tracking-widest mt-1">Current Net Worth</p>
              </div>
              <div className={cn("h-full w-full transition-[filter,opacity] duration-200 motion-reduce:transition-none", isPrivacyMode && privacySettings.blurCharts && "blur-md opacity-70 pointer-events-none select-none")}>
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={displayData} margin={{ top: 80, right: 10, left: 10, bottom: 0 }}>
                    <defs>
                      <linearGradient id="colorNw" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="#818CF8" stopOpacity={0.3}/>
                        <stop offset="95%" stopColor="#818CF8" stopOpacity={0}/>
                      </linearGradient>
                    </defs>
                    <XAxis dataKey="month" axisLine={false} tickLine={false} tick={{ fill: 'var(--muted-foreground)', fontSize: 12 }} dy={10} />
                    <YAxis axisLine={false} tickLine={false} width={isPrivacyMode ? 8 : 55} tick={isPrivacyMode ? false : { fill: 'var(--muted-foreground)', fontSize: 11 }} tickFormatter={(val) => isPrivacyMode ? "" : `${currencySymbol}${currencySymbol.length > 1 ? ' ' : ''}${Math.round(val/1000)}k`} domain={[0, 'auto']} />
                    {!isPrivacyMode && (
                      <RechartsTooltip 
                        contentStyle={{ backgroundColor: 'var(--card)', borderColor: 'var(--border)', borderRadius: '8px', color: 'var(--foreground)' }}
                        itemStyle={{ color: 'var(--foreground)' }}
                        formatter={(value: any) => [formatMoney(Number(value || 0)), "Net Worth"]}
                      />
                    )}
                    <Area type="monotone" dataKey="netWorth" stroke="#818CF8" strokeWidth={3} fillOpacity={1} fill="url(#colorNw)" />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            </div>
          </motion.section>

          <motion.section initial={prefersReduced ? false : { opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={prefersReduced ? { duration: 0 } : { duration: 0.6, delay: 0.5 }} className="lg:col-span-4 flex flex-col gap-6">
            <div className="flex items-center justify-between border-b border-border pb-4">
              <h3 className="text-lg font-medium">Category Breakdown</h3>
            </div>
            
            <div tabIndex={0} aria-label="Category spending breakdown" className="bg-card/10 border border-border/50 rounded-xl p-5 h-[350px] overflow-y-auto hide-scrollbar focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary">
              <div className="space-y-4">
                {categoryRankings.map((cat, i) => (
                  <div key={i} className="space-y-2">
                    <div className="flex justify-between items-end">
                      <span className="font-medium text-sm">{cat.category}</span>
                      <span className="font-numbers font-medium"><Money major={cat.amount || 0} /></span>
                    </div>
                    <div className="flex items-center gap-3">
                      <div className="h-1.5 flex-1 bg-accent/50 rounded-full overflow-hidden">
                        <motion.div initial={prefersReduced ? false : { width: 0 }} animate={{ width: `${cat.percentage}%` }} transition={prefersReduced ? { duration: 0 } : { duration: 1, delay: i * 0.1 }} className="h-full bg-primary rounded-full" />
                      </div>
                      <span className="text-xs text-muted-foreground w-8 text-right">{cat.percentage.toFixed(0)}%</span>
                    </div>
                  </div>
                ))}
                {categoryRankings.length === 0 && (
                  <div className="flex flex-col items-center justify-center text-center text-muted-foreground mt-12">
                    <Image src="/illustrations/empty-reports.svg" alt="No data" width={160} height={160} className="mb-4 opacity-80" />
                    <p>No spending data available.</p>
                  </div>
                )}
              </div>
            </div>
          </motion.section>
        </div>

        {/* AI Finance & Expense Intelligence — forecast + generated reports */}
        <ForecastSection />
        <AiReportsSection />
        </div>
      </main>
    </>
  );
}

function MetricBlock({ title, value, trend, isPositive, unit = "month", className }: { title: string, value: React.ReactNode, trend: string, isPositive: boolean, unit?: string, className?: string }) {
  return (
    <div className={cn("bg-card/30 border border-border rounded-xl p-4 sm:p-5 hover:bg-card/50 transition-colors min-w-0", className)}>
      <p className="text-xs text-muted-foreground uppercase tracking-widest mb-2 truncate">{title}</p>
      <p className="text-lg sm:text-2xl lg:text-3xl font-medium font-numbers mb-2">{value}</p>
      <div className={`flex items-center text-xs font-medium ${isPositive ? 'text-emerald-800 dark:text-emerald-400' : 'text-amber-800 dark:text-amber-400'}`}>
        {isPositive ? <TrendingUp size={14} className="mr-1 shrink-0" /> : <TrendingDown size={14} className="mr-1 shrink-0" />}
        <span className="truncate">{trend} vs last {unit}</span>
      </div>
    </div>
  );
}
