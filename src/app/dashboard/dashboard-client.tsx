"use client";

import React, { useState, useMemo } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { 
  Wallet, Calendar, ChevronDown, Bell, Plus, Search, 
  TrendingUp, Coffee, ShoppingBag, Zap, Car, Film, Tag
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { 
  AreaChart, Area, XAxis, YAxis, ResponsiveContainer, 
  Tooltip as RechartsTooltip, PieChart as RechartsPie, Cell 
} from "recharts";
import { NumberTicker } from "@/components/ui/number-ticker";

const iconMap: Record<string, any> = {
  Coffee, ShoppingBag, Zap, Car, Film, Wallet, Tag
};

export default function DashboardClient({ accounts, categories, transactions }: { accounts: any[], categories: any[], transactions: any[] }) {
  const [activeTab, setActiveTab] = useState("1M");

  // Current Date Math
  const now = new Date();
  
  // Calculate date limit
  const dateLimit = useMemo(() => {
    const limit = new Date();
    if (activeTab === "7D") limit.setDate(now.getDate() - 7);
    else if (activeTab === "1M") limit.setMonth(now.getMonth() - 1);
    else if (activeTab === "3M") limit.setMonth(now.getMonth() - 3);
    else if (activeTab === "6M") limit.setMonth(now.getMonth() - 6);
    else if (activeTab === "1Y") limit.setFullYear(now.getFullYear() - 1);
    else return new Date(0); // ALL
    return limit;
  }, [activeTab]);

  // Filter Transactions
  const filteredTransactions = useMemo(() => {
    return transactions.filter(t => new Date(t.date) >= dateLimit);
  }, [transactions, dateLimit]);

  // Totals
  const { totalIncome, totalExpense } = useMemo(() => {
    let income = 0;
    let expense = 0;
    for (const t of filteredTransactions) {
      if (t.type === 'income') income += t.amount / 100;
      else if (t.type === 'expense') expense += Math.abs(t.amount) / 100;
      // Exclude transfers
    }
    return { totalIncome: income, totalExpense: expense };
  }, [filteredTransactions]);

  const totalBalance = useMemo(() => {
    return accounts.filter(a => !a.isArchived).reduce((acc, a) => acc + (a.balance / 100), 0);
  }, [accounts]);

  const savingsRate = totalIncome > 0 ? ((totalIncome - totalExpense) / totalIncome) * 100 : 0;

  // Chart Data
  const cashFlowData = useMemo(() => {
    const dataMap = new Map<string, { income: number; expense: number }>();
    
    // Reverse so oldest is first for chart
    const sorted = [...filteredTransactions].sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime());
    
    for (const t of sorted) {
      if (t.type === 'transfer') continue;
      
      const d = new Date(t.date);
      const key = `${d.toLocaleString('default', { month: 'short' })} ${d.getDate()}`;
      
      if (!dataMap.has(key)) dataMap.set(key, { income: 0, expense: 0 });
      const entry = dataMap.get(key)!;
      
      if (t.type === 'income') entry.income += t.amount / 100;
      else if (t.type === 'expense') entry.expense += Math.abs(t.amount) / 100;
    }
    
    return Array.from(dataMap.entries()).map(([date, data]) => ({ date, ...data }));
  }, [filteredTransactions]);

  // Spending Categories
  const spendingCategories = useMemo(() => {
    const catMap = new Map<string, { value: number; color: string; icon: any; name: string }>();
    
    for (const t of filteredTransactions) {
      if (t.type !== 'expense' || !t.categoryId) continue;
      
      const category = categories.find(c => c.id === t.categoryId);
      if (!category) continue;
      
      if (!catMap.has(category.id)) {
        catMap.set(category.id, {
          name: category.name,
          value: 0,
          color: category.color || "#A0AEC0",
          icon: iconMap[category.icon] || Tag
        });
      }
      catMap.get(category.id)!.value += Math.abs(t.amount) / 100;
    }
    
    return Array.from(catMap.values()).sort((a, b) => b.value - a.value).slice(0, 6); // Top 6
  }, [filteredTransactions, categories]);

  const recentTransactions = [...filteredTransactions].sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime()).slice(0, 5);

  return (
    <>
      <header className="h-16 border-b border-border px-4 md:px-8 flex items-center justify-between bg-background/80 backdrop-blur-md z-10 sticky top-0">
        <div className="flex items-center gap-4">
          <div className="md:hidden w-8 h-8 rounded-full bg-primary flex items-center justify-center shadow-[0_0_15px_rgba(37,99,255,0.4)]">
            <Wallet className="w-4 h-4 text-white" />
          </div>
          <h1 className="text-lg font-medium hidden sm:block">Overview</h1>
          <div className="hidden sm:flex items-center gap-2 px-3 py-1.5 rounded-full border border-border bg-accent/30 text-sm cursor-pointer hover:bg-accent transition-colors ml-4">
            <Calendar size={14} className="text-muted-foreground" />
            <span>{now.toLocaleString('default', { month: 'long', year: 'numeric' })}</span>
            <ChevronDown size={14} className="text-muted-foreground" />
          </div>
        </div>
        
        <div className="flex items-center gap-3">
          <div className="relative hidden md:block">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
            <Input placeholder="Search..." className="w-64 pl-9 rounded-full bg-accent/30 border-transparent focus-visible:ring-1 focus-visible:ring-primary/50" />
          </div>
          <Button variant="ghost" size="icon" className="rounded-full relative hover:bg-accent hover:text-primary transition-colors">
            <Bell size={18} />
            <span className="absolute top-2 right-2.5 w-2 h-2 rounded-full bg-primary"></span>
          </Button>
          <Avatar className="h-8 w-8 md:hidden border border-border">
            <AvatarFallback className="bg-primary/10 text-primary text-xs">JD</AvatarFallback>
          </Avatar>
        </div>
      </header>

      <div className="flex-1 overflow-y-auto p-4 md:p-8 lg:px-12 pb-24 md:pb-8">
        
        <div className="flex flex-col xl:flex-row justify-between items-start xl:items-end border-b border-border pb-8 mb-8 gap-8">
          <motion.div initial={{ opacity: 0, y: 15 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.6 }}>
            <h2 className="text-xs font-medium text-muted-foreground uppercase tracking-widest mb-3">Total Balance</h2>
            <div className="flex flex-wrap items-center gap-4 mb-2">
              <h1 className="text-5xl md:text-6xl lg:text-7xl font-medium tracking-tighter font-numbers">
                ${totalBalance.toLocaleString(undefined, {minimumFractionDigits: 2, maximumFractionDigits: 2})}
              </h1>
            </div>
          </motion.div>
          
          <motion.div 
            initial={{ opacity: 0, y: 15 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.6, delay: 0.1 }}
            className="flex w-full xl:w-auto gap-6 md:gap-10 overflow-x-auto pb-4 xl:pb-0 hide-scrollbar"
          >
             <div className="min-w-[100px]">
               <p className="text-xs text-muted-foreground uppercase tracking-widest mb-2">Income</p>
               <p className="text-2xl md:text-3xl font-medium font-numbers">${totalIncome.toLocaleString(undefined, {minimumFractionDigits: 2, maximumFractionDigits: 2})}</p>
             </div>
             <div className="w-px bg-border shrink-0"></div>
             <div className="min-w-[100px]">
               <p className="text-xs text-muted-foreground uppercase tracking-widest mb-2">Expenses</p>
               <p className="text-2xl md:text-3xl font-medium font-numbers">${totalExpense.toLocaleString(undefined, {minimumFractionDigits: 2, maximumFractionDigits: 2})}</p>
             </div>
             <div className="w-px bg-border shrink-0"></div>
             <div className="min-w-[100px]">
               <p className="text-xs text-muted-foreground uppercase tracking-widest mb-2">Savings Rate</p>
               <p className="text-2xl md:text-3xl font-medium font-numbers text-primary">{savingsRate.toFixed(1)}%</p>
             </div>
          </motion.div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12">
          
          <div className="lg:col-span-8 flex flex-col gap-10">
            <motion.section initial={{ opacity: 0, scale: 0.98 }} animate={{ opacity: 1, scale: 1 }} transition={{ duration: 0.6, delay: 0.2 }} className="space-y-6">
              <div className="flex items-center justify-between">
                <h3 className="text-lg font-medium">Cash Flow</h3>
                <div className="flex bg-accent/50 p-1 rounded-lg border border-border">
                  {["7D", "1M", "3M", "6M", "1Y", "ALL"].map((tab) => (
                    <button
                      key={tab}
                      onClick={() => setActiveTab(tab)}
                      className={`px-3 py-1 text-xs font-medium rounded-md transition-colors ${
                        activeTab === tab ? "bg-background text-foreground shadow-sm border border-border" : "text-muted-foreground hover:text-foreground"
                      }`}
                    >
                      {tab}
                    </button>
                  ))}
                </div>
              </div>
              
              <div className="h-[320px] w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={cashFlowData} margin={{ top: 10, right: 0, left: -20, bottom: 0 }}>
                    <defs>
                      <linearGradient id="colorIncome" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="#2563FF" stopOpacity={0.3}/>
                        <stop offset="95%" stopColor="#2563FF" stopOpacity={0}/>
                      </linearGradient>
                    </defs>
                    <XAxis dataKey="date" axisLine={false} tickLine={false} tick={{ fill: 'var(--muted-foreground)', fontSize: 12 }} dy={10} />
                    <YAxis axisLine={false} tickLine={false} tick={{ fill: 'var(--muted-foreground)', fontSize: 12 }} tickFormatter={(val) => `$${val}`} />
                    <RechartsTooltip 
                      contentStyle={{ backgroundColor: 'var(--card)', borderColor: 'var(--border)', borderRadius: '8px' }}
                      itemStyle={{ color: 'var(--foreground)' }}
                      cursor={{ stroke: '#2563FF', strokeWidth: 1, strokeDasharray: '4 4' }}
                    />
                    <Area type="monotone" dataKey="income" stroke="var(--primary)" strokeWidth={2} fillOpacity={1} fill="url(#colorIncome)" />
                    <Area type="monotone" dataKey="expense" stroke="var(--muted-foreground)" strokeWidth={2} fillOpacity={0} strokeDasharray="4 4" />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            </motion.section>

            <motion.section initial={{ opacity: 0, scale: 0.98 }} animate={{ opacity: 1, scale: 1 }} transition={{ duration: 0.6, delay: 0.3 }} className="space-y-6">
              <div className="flex items-center justify-between border-b border-border pb-4">
                <h3 className="text-lg font-medium">Recent Transactions</h3>
              </div>
              
              <div className="w-full overflow-x-auto">
                <table className="w-full text-sm text-left">
                  <thead className="text-xs text-muted-foreground uppercase tracking-widest bg-transparent">
                    <tr>
                      <th className="px-4 py-3 font-medium">Merchant</th>
                      <th className="px-4 py-3 font-medium hidden sm:table-cell">Category</th>
                      <th className="px-4 py-3 font-medium hidden md:table-cell">Date</th>
                      <th className="px-4 py-3 font-medium text-right">Amount</th>
                    </tr>
                  </thead>
                  <tbody>
                    <AnimatePresence>
                      {recentTransactions.map((tx, i) => {
                        const category = categories.find(c => c.id === tx.categoryId);
                        const isIncome = tx.type === 'income';
                        return (
                          <motion.tr 
                            initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.4 + (i * 0.05) }}
                            key={tx.id} 
                            className="border-b border-border/50 hover:bg-accent/30 transition-colors group cursor-pointer"
                          >
                            <td className="px-4 py-4 font-medium flex items-center gap-3">
                              <div className="w-8 h-8 rounded bg-accent flex items-center justify-center text-muted-foreground group-hover:bg-primary/10 group-hover:text-primary group-hover:scale-110 transition-all duration-300">
                                {isIncome ? <TrendingUp size={14} /> : <Coffee size={14} />}
                              </div>
                              {tx.merchant}
                            </td>
                            <td className="px-4 py-4 text-muted-foreground hidden sm:table-cell">{category?.name || 'Uncategorized'}</td>
                            <td className="px-4 py-4 text-muted-foreground hidden md:table-cell">{new Date(tx.date).toLocaleDateString()}</td>
                            <td className={`px-4 py-4 text-right font-medium font-numbers ${isIncome ? 'text-emerald-500' : ''}`}>
                              {isIncome ? '+' : '-'}${Math.abs(tx.amount / 100).toLocaleString(undefined, {minimumFractionDigits: 2, maximumFractionDigits: 2})}
                            </td>
                          </motion.tr>
                        );
                      })}
                    </AnimatePresence>
                  </tbody>
                </table>
              </div>
            </motion.section>
          </div>

          <div className="lg:col-span-4 flex flex-col gap-10">
            <motion.section initial={{ opacity: 0, x: 15 }} animate={{ opacity: 1, x: 0 }} transition={{ duration: 0.6, delay: 0.3 }} className="bg-card border border-border rounded-2xl p-6">
              <h3 className="text-lg font-medium mb-6">Spending by Category</h3>
              
              {spendingCategories.length > 0 ? (
                <>
                  <div className="relative mb-6">
                    <div className="h-[200px] w-[200px] mx-auto">
                      <ResponsiveContainer width="100%" height="100%">
                        <RechartsPie data={spendingCategories} cx="50%" cy="50%" innerRadius={70} outerRadius={90} dataKey="value">
                          {spendingCategories.map((entry, index) => (
                            <Cell key={`cell-${index}`} fill={entry.color} />
                          ))}
                        </RechartsPie>
                      </ResponsiveContainer>
                    </div>
                    <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none">
                      <p className="text-xs text-muted-foreground uppercase tracking-widest">Total Spent</p>
                      <p className="text-2xl font-medium font-numbers">${totalExpense.toLocaleString(undefined, {minimumFractionDigits: 2, maximumFractionDigits: 2})}</p>
                    </div>
                  </div>

                  <div className="space-y-4">
                    {spendingCategories.map((cat, i) => (
                      <div key={i} className="flex items-center justify-between">
                        <div className="flex items-center gap-3">
                          <div className="w-3 h-3 rounded-full" style={{ backgroundColor: cat.color }}></div>
                          <span className="text-sm font-medium">{cat.name}</span>
                        </div>
                        <span className="text-sm font-numbers">${cat.value.toLocaleString(undefined, {minimumFractionDigits: 2, maximumFractionDigits: 2})}</span>
                      </div>
                    ))}
                  </div>
                </>
              ) : (
                <div className="text-center text-muted-foreground py-10">No expenses in this period.</div>
              )}
            </motion.section>
          </div>
        </div>
      </div>
    </>
  );
}
