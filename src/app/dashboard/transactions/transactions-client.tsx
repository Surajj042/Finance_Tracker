"use client";

import React, { useState, useMemo, useEffect } from "react";
import { motion, AnimatePresence } from "framer-motion";
import Image from "next/image";
import { useSearchParams, useRouter } from "next/navigation";
import { saveTransaction, deleteTransaction, createTransfer } from "../actions";
import { saveRecurringTransaction, deleteRecurringTransaction } from "../import-actions";
import { 
  Wallet, Bell, Search, Plus, Download,
  Coffee, ShoppingBag, Zap, Car, Film, Upload, Filter,
  Smartphone, Briefcase, Trash, Edit3, Tag, CreditCard, X, RefreshCw
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { ProfileDropdown } from "@/components/layout/ProfileDropdown";
import { NotificationDropdown } from "@/components/notifications/NotificationDropdown";
import { GlobalSearch } from "@/components/layout/global-search";
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetDescription } from "@/components/ui/sheet";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { ImportDialog } from "./import-dialog";
import { useNavPlacement } from "@/components/layout/nav-shell";
import { 
  formatTransactionAmount, 
  getTransactionColors, 
  getTransactionCategoryName, 
  getTransactionIcon 
} from "@/lib/transaction-utils";

export default function TransactionsClient({ 
  initialTransactions,
  accounts,
  categories,
  recurringTransactions = [],
  user
}: { 
  initialTransactions: any[];
  accounts: any[];
  categories: any[];
  recurringTransactions?: any[];
  user?: any
}) {
  const { navPlacement } = useNavPlacement();
  const [activeTab, setActiveTab] = useState("history");
  
  // Transaction State
  const [selectedTx, setSelectedTx] = useState<any | null>(null);
  const [isAddOpen, setIsAddOpen] = useState(false);
  const searchParams = useSearchParams();
  const router = useRouter();

  const defaultDateTime = useMemo(() => new Date().toISOString().slice(0, 16), []);
  const defaultDate = useMemo(() => new Date().toISOString().slice(0, 10), []);

  useEffect(() => {
    if (searchParams.get("add") === "true") {
      setIsAddOpen(true);
      router.replace("/dashboard/transactions", { scroll: false });
    }
  }, [searchParams, router]);
  const [isFilterOpen, setIsFilterOpen] = useState(false);
  const [txType, setTxType] = useState<string>("expense");

  // Recurring Transaction State
  const [selectedRecur, setSelectedRecur] = useState<any | null>(null);
  const [isRecurOpen, setIsRecurOpen] = useState(false);
  const [recurType, setRecurType] = useState<string>("expense");

  const [isImportOpen, setIsImportOpen] = useState(false);

  // Filters
  const [searchQuery, setSearchQuery] = useState("");
  const [accountFilter, setAccountFilter] = useState("all");
  const [categoryFilter, setCategoryFilter] = useState("all");
  const [typeFilter, setTypeFilter] = useState("all");

  const openEdit = (tx: Record<string, any>) => {
    setSelectedTx(tx);
    setTxType(tx.isTransfer ? "transfer" : (tx.isIncome ? "income" : "expense"));
    setIsAddOpen(true);
  };

  const handleClose = () => {
    setIsAddOpen(false);
    setSelectedTx(null);
    setTxType("expense");
  };

  const openRecurEdit = (tx: Record<string, any>) => {
    setSelectedRecur(tx);
    setRecurType(tx.type);
    setIsRecurOpen(true);
  };

  const handleRecurClose = () => {
    setIsRecurOpen(false);
    setSelectedRecur(null);
    setRecurType("expense");
  };

  const filteredTransactions = useMemo(() => {
    return initialTransactions.filter(tx => {
      if (searchQuery && !tx.merchant.toLowerCase().includes(searchQuery.toLowerCase()) && !tx.category.toLowerCase().includes(searchQuery.toLowerCase())) return false;
      if (accountFilter !== "all" && tx.accountId !== accountFilter) return false;
      if (categoryFilter !== "all" && tx.categoryId !== categoryFilter) return false;
      if (typeFilter !== "all") {
        if (typeFilter === "income" && !tx.isIncome) return false;
        if (typeFilter === "expense" && (tx.isIncome || tx.isTransfer)) return false;
        if (typeFilter === "transfer" && !tx.isTransfer) return false;
      }
      return true;
    });
  }, [initialTransactions, searchQuery, accountFilter, categoryFilter, typeFilter]);

  const handleExport = () => {
    const csvHeader = "ID,Date,Time,Amount,Type,Category,Account,Merchant,Notes\n";
    const csvRows = filteredTransactions.map(tx => {
      return [
        tx.id,
        `"${tx.date}"`,
        `"${tx.time}"`,
        tx.amount,
        tx.isTransfer ? "transfer" : tx.isIncome ? "income" : "expense",
        `"${tx.category}"`,
        `"${tx.account}"`,
        `"${tx.merchant?.replace(/"/g, '""') || ''}"`,
        `"${tx.notes?.replace(/"/g, '""') || ''}"`
      ].join(",");
    });
    const csvContent = csvHeader + csvRows.join("\n");
    const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.setAttribute("download", `transactions_export_${new Date().toISOString().split('T')[0]}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  return (
    <>
      {navPlacement === 'side' && (
        <header className="h-16 border-b border-border px-4 md:px-8 flex items-center justify-between bg-background/80 backdrop-blur-md z-10 shrink-0">
          <div className="flex items-center gap-4">
            <div className="md:hidden">
              <Image src="/brand/icon.svg" alt="FinSpace Logo" width={32} height={32} className="rounded-full shadow-[0_0_15px_rgba(37,99,255,0.4)]" />
            </div>
            <h1 className="text-lg font-medium hidden sm:block">Transactions</h1>
          </div>
          
          <div className="flex items-center gap-2">
            <GlobalSearch />
            <NotificationDropdown transactions={initialTransactions} />
            <ProfileDropdown user={user} />
          </div>
        </header>
      )}

      <div className="flex-1 overflow-y-auto w-full">
        <div className="px-4 sm:px-6 lg:px-8 py-6 md:py-8 pb-24 md:pb-12 max-w-7xl 2xl:max-w-[1600px] mx-auto w-full flex flex-col">
          <div className="flex flex-col md:flex-row justify-between items-start md:items-end gap-6 mb-8 shrink-0">
          <div>
            <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight text-foreground mb-1">Transactions</h1>
            <p className="text-muted-foreground text-sm">Track where your money goes across all your accounts.</p>
          </div>
            <div className="flex flex-wrap items-center gap-3 w-full md:w-auto">
              <Button onClick={() => setIsImportOpen(true)} variant="outline" className="border-border hover:bg-accent hover:text-foreground">
                <Upload size={16} className="mr-2" /> Import
              </Button>
              <Button onClick={handleExport} variant="outline" className="border-border hover:bg-accent hover:text-foreground">
                <Download size={16} className="mr-2" /> Export
              </Button>
              {activeTab === "history" ? (
                <Button 
                  onClick={() => {
                    setSelectedTx(null);
                    setTxType("expense");
                    setIsAddOpen(true);
                  }}
                  className="shadow-[0_0_15px_rgba(37,99,255,0.25)] hover:shadow-[0_0_20px_rgba(37,99,255,0.4)] transition-all bg-primary text-primary-foreground flex-1 md:flex-none"
                >
                  <Plus size={16} className="mr-2" /> Add Transaction
                </Button>
              ) : (
                <Button 
                  onClick={() => {
                    setSelectedRecur(null);
                    setRecurType("expense");
                    setIsRecurOpen(true);
                  }}
                  className="shadow-[0_0_15px_rgba(37,99,255,0.25)] hover:shadow-[0_0_20px_rgba(37,99,255,0.4)] transition-all bg-primary text-primary-foreground flex-1 md:flex-none"
                >
                  <Plus size={16} className="mr-2" /> Add Recurring
                </Button>
              )}
            </div>
          </div>

          <div className="mb-6 flex gap-4 border-b border-border">
            <button 
              onClick={() => setActiveTab("history")}
              className={`pb-3 px-1 text-sm font-medium transition-colors border-b-2 ${activeTab === 'history' ? 'border-primary text-primary' : 'border-transparent text-muted-foreground hover:text-foreground'}`}
            >
              Transaction History
            </button>
            <button 
              onClick={() => setActiveTab("recurring")}
              className={`pb-3 px-1 text-sm font-medium transition-colors border-b-2 ${activeTab === 'recurring' ? 'border-primary text-primary' : 'border-transparent text-muted-foreground hover:text-foreground'}`}
            >
              Recurring
            </button>
          </div>

          {activeTab === "history" && (
            <>
              <div className="bg-card/30 border border-border rounded-xl p-4 mb-6 shrink-0 flex flex-col gap-4">
                <div className="flex items-center gap-4">
                  <div className="relative flex-1">
                    <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
                    <Input 
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      placeholder="Search transactions, merchants, or categories..." 
                      className="pl-9 bg-background border-border focus-visible:ring-1 focus-visible:ring-primary/50"
                    />
                  </div>
                  <Button 
                    variant="outline" 
                    className="border-border hidden md:flex items-center gap-2"
                    onClick={() => setIsFilterOpen(!isFilterOpen)}
                  >
                    <Filter size={16} /> Filters
                  </Button>
                  <Button 
                    variant="outline" 
                    size="icon"
                    className="border-border md:hidden"
                    onClick={() => setIsFilterOpen(!isFilterOpen)}
                  >
                    <Filter size={16} />
                  </Button>
                </div>

                <AnimatePresence>
                  {isFilterOpen && (
                    <motion.div 
                      initial={{ height: 0, opacity: 0 }}
                      animate={{ height: "auto", opacity: 1 }}
                      exit={{ height: 0, opacity: 0 }}
                      transition={{ duration: 0.2 }}
                      className="overflow-hidden"
                    >
                      <div className="pt-4 border-t border-border mt-2 grid grid-cols-2 md:grid-cols-4 lg:grid-cols-5 gap-4">
                        <div className="space-y-1.5">
                          <label className="text-xs text-muted-foreground uppercase tracking-wider">Account</label>
                          <Select value={accountFilter} onValueChange={(val) => setAccountFilter(val || "all")}>
                            <SelectTrigger className="bg-background border-border text-sm h-9">
                              <SelectValue placeholder="All Accounts">
                                {(val: any) => val === 'all' || !val ? 'All Accounts' : accounts.find(a => a.id === val)?.name || val}
                              </SelectValue>
                            </SelectTrigger>
                            <SelectContent>
                              <SelectItem value="all" label="All Accounts">All Accounts</SelectItem>
                              {accounts.map(a => <SelectItem key={a.id} value={a.id} label={a.name}>{a.name}</SelectItem>)}
                            </SelectContent>
                          </Select>
                        </div>
                        <div className="space-y-1.5">
                          <label className="text-xs text-muted-foreground uppercase tracking-wider">Category</label>
                          <Select value={categoryFilter} onValueChange={(val) => setCategoryFilter(val || "all")}>
                            <SelectTrigger className="bg-background border-border text-sm h-9">
                              <SelectValue placeholder="All Categories">
                                {(val: any) => val === 'all' || !val ? 'All Categories' : categories.find(c => c.id === val)?.name || val}
                              </SelectValue>
                            </SelectTrigger>
                            <SelectContent>
                              <SelectItem value="all" label="All Categories">All Categories</SelectItem>
                              {categories.map(c => <SelectItem key={c.id} value={c.id} label={c.name}>{c.name}</SelectItem>)}
                            </SelectContent>
                          </Select>
                        </div>
                        <div className="space-y-1.5">
                          <label className="text-xs text-muted-foreground uppercase tracking-wider">Type</label>
                          <Select value={typeFilter} onValueChange={(val) => setTypeFilter(val || "all")}>
                            <SelectTrigger className="bg-background border-border text-sm h-9">
                              <SelectValue placeholder="All Types">
                                {(val: any) => val === 'all' || !val ? 'All Types' : val === 'expense' ? 'Expenses' : val === 'income' ? 'Income' : val === 'transfer' ? 'Transfers' : val}
                              </SelectValue>
                            </SelectTrigger>
                            <SelectContent>
                              <SelectItem value="all" label="All Types">All Types</SelectItem>
                              <SelectItem value="expense" label="Expenses">Expenses</SelectItem>
                              <SelectItem value="income" label="Income">Income</SelectItem>
                              <SelectItem value="transfer" label="Transfers">Transfers</SelectItem>
                            </SelectContent>
                          </Select>
                        </div>
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>

              <div className="hidden md:block bg-card/20 border border-border rounded-xl flex-1 overflow-hidden">
                <div className="overflow-auto h-full">
                  <table className="w-full text-sm text-left">
                    <thead className="text-xs text-muted-foreground uppercase tracking-widest bg-card/50 sticky top-0 z-10 backdrop-blur-md">
                      <tr>
                        <th className="px-6 py-4 font-medium border-b border-border font-sans">Transaction</th>
                        <th className="px-6 py-4 font-medium border-b border-border font-sans">Category</th>
                        <th className="px-6 py-4 font-medium border-b border-border font-sans">Account</th>
                        <th className="px-6 py-4 font-medium border-b border-border font-sans">Date</th>
                        <th className="px-6 py-4 font-medium border-b border-border text-right font-sans">Amount</th>
                      </tr>
                    </thead>
                    <tbody>
                      <AnimatePresence>
                        {filteredTransactions.map((tx, i) => {
                          const colors = getTransactionColors(tx);
                          const amountInfo = formatTransactionAmount(tx, { isMinorUnits: false });
                          const categoryName = getTransactionCategoryName(tx, categories);
                          const Icon = getTransactionIcon(tx, categories);

                          return (
                            <motion.tr 
                              initial={{ opacity: 0, y: 10 }}
                              animate={{ opacity: 1, y: 0 }}
                              transition={{ delay: i * 0.03, duration: 0.5, ease: [0.22, 1, 0.36, 1] }}
                              key={tx.id} 
                              onClick={() => openEdit(tx)}
                              className="border-b border-border/50 hover:bg-accent/40 transition-colors group/tx cursor-pointer"
                            >
                              <td className="px-6 py-4 font-medium flex items-center gap-4">
                                <div className={`w-10 h-10 rounded-full flex items-center justify-center transition-all duration-300 group-hover/tx:scale-110 shrink-0 ${colors.iconBg}`}>
                                  <Icon size={16} />
                                </div>
                                <div>
                                  <p className="text-foreground">{tx.merchant}</p>
                                  {tx.notes && <p className="text-xs text-muted-foreground truncate max-w-[200px] mt-0.5">{tx.notes}</p>}
                                </div>
                              </td>
                              <td className="px-6 py-4 text-muted-foreground">
                                <Badge variant="outline" className={`font-normal text-xs ${colors.badge}`}>
                                  {categoryName}
                                </Badge>
                              </td>
                              <td className="px-6 py-4 text-muted-foreground">
                                <div className="flex items-center gap-2">
                                  <CreditCard size={14} /> {tx.account}
                                </div>
                              </td>
                              <td className="px-6 py-4 text-muted-foreground">
                                <p>{tx.date}</p>
                                <p className="text-xs opacity-70 mt-0.5">{tx.time}</p>
                              </td>
                              <td className={`px-6 py-4 text-right font-medium font-numbers text-base ${colors.text}`}>
                                {amountInfo.formatted}
                              </td>
                            </motion.tr>
                          );
                        })}
                      </AnimatePresence>
                    </tbody>
                  </table>
                  {filteredTransactions.length === 0 && (
                    <div className="p-12 flex flex-col items-center justify-center text-center text-muted-foreground">
                      <Image src={searchQuery ? "/illustrations/empty-search.svg" : "/illustrations/empty-transactions.svg"} alt="No transactions" width={160} height={160} className="mb-4 opacity-80" />
                      <p>{searchQuery ? "No results found for your search." : "No transactions found."}</p>
                    </div>
                  )}
                </div>
              </div>

              <div className="md:hidden space-y-4">
                <AnimatePresence>
                  {filteredTransactions.map((tx, i) => {
                    const colors = getTransactionColors(tx);
                    const amountInfo = formatTransactionAmount(tx, { isMinorUnits: false });
                    const categoryName = getTransactionCategoryName(tx, categories);
                    const Icon = getTransactionIcon(tx, categories);

                    return (
                      <motion.div
                        initial={{ opacity: 0, scale: 0.98 }}
                        animate={{ opacity: 1, scale: 1 }}
                        transition={{ delay: i * 0.05, duration: 0.5, ease: [0.22, 1, 0.36, 1] }}
                        key={tx.id}
                        onClick={() => openEdit(tx)}
                        className="bg-card/30 border border-border rounded-xl p-4 flex items-center justify-between active:scale-[0.98] transition-transform cursor-pointer"
                      >
                        <div className="flex items-center gap-4 min-w-0">
                          <div className={`w-12 h-12 rounded-full flex items-center justify-center shrink-0 ${colors.iconBg}`}>
                            <Icon size={20} />
                          </div>
                          <div className="flex flex-col min-w-0">
                            <p className="font-medium text-foreground truncate">{tx.merchant}</p>
                            <p className="text-sm text-muted-foreground truncate">{categoryName} • {tx.date}</p>
                          </div>
                        </div>
                        <div className={`text-right font-medium font-numbers pl-4 shrink-0 ${colors.text}`}>
                          {amountInfo.formatted}
                        </div>
                      </motion.div>
                    );
                  })}
                </AnimatePresence>
              </div>
            </>
          )}

          {activeTab === "recurring" && (
            <div className="bg-card/20 border border-border rounded-xl flex-1 overflow-hidden p-6">
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {recurringTransactions.map(rt => {
                  const cName = categories.find(c => c.id === rt.categoryId)?.name || 'Uncategorized';
                  return (
                    <div key={rt.id} onClick={() => openRecurEdit(rt)} className="bg-background border border-border rounded-xl p-5 hover:border-primary/50 transition-colors cursor-pointer group relative">
                      <div className="flex justify-between items-start mb-4">
                        <div className="w-10 h-10 rounded-full bg-accent text-muted-foreground flex items-center justify-center group-hover:text-primary group-hover:bg-primary/10 transition-colors">
                          <RefreshCw size={18} />
                        </div>
                        <Badge variant="outline" className={rt.status === 'active' ? 'text-emerald-500 border-emerald-500/30 bg-emerald-500/5' : 'text-muted-foreground'}>
                          {rt.status}
                        </Badge>
                      </div>
                      <h3 className="font-medium text-lg truncate mb-1">{rt.merchant}</h3>
                      <p className="text-xs text-muted-foreground mb-4">{cName} • {rt.frequency}</p>
                      <div className="flex items-end justify-between mt-auto">
                        <div>
                          <p className="text-xs text-muted-foreground">Next payment</p>
                          <p className="text-sm">{new Date(rt.nextDate).toLocaleDateString()}</p>
                        </div>
                        <p className={`font-medium font-numbers text-lg ${rt.type === 'income' ? 'text-emerald-500' : ''}`}>
                          {rt.type === 'income' ? '+' : '-'}${(rt.amount / 100).toFixed(2)}
                        </p>
                      </div>
                    </div>
                  );
                })}
                {recurringTransactions.length === 0 && (
                  <div className="col-span-full p-12 text-center text-muted-foreground">
                    No recurring transactions set up yet.
                  </div>
                )}
              </div>
            </div>
          )}

        </div>
      </div>

        <Sheet open={isAddOpen} onOpenChange={(open) => !open && handleClose()}>
          <SheetContent className="bg-background border-l border-border sm:max-w-md w-full p-0 flex flex-col h-full overflow-hidden">
            <div className="p-6 border-b border-border">
              <SheetHeader>
                <SheetTitle>{selectedTx ? 'Edit Transaction' : 'Add Transaction'}</SheetTitle>
                <SheetDescription>
                  {selectedTx ? 'Update the details of this transaction.' : 'Enter the details of your new transaction.'}
                </SheetDescription>
              </SheetHeader>
            </div>
            
            <form key={selectedTx?.id || "new"} action={async (formData) => {
              if (txType === 'transfer') {
                await createTransfer(formData);
              } else {
                if (selectedTx) formData.append('id', selectedTx.id as string);
                await saveTransaction(formData);
              }
              handleClose();
            }} className="flex-1 overflow-y-auto p-6 space-y-6">
              
              <div className="space-y-4">
                <div className="space-y-2">
                  <label className="text-sm font-medium">Type</label>
                  <Select name="type" value={txType} onValueChange={(val) => setTxType(val as string)}>
                    <SelectTrigger className="w-full">
                      <SelectValue placeholder="Select type">
                        {(val: any) => val === 'expense' ? 'Expense' : val === 'income' ? 'Income' : val === 'transfer' ? 'Transfer' : 'Select type'}
                      </SelectValue>
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="expense" label="Expense">Expense</SelectItem>
                      <SelectItem value="income" label="Income">Income</SelectItem>
                      <SelectItem value="transfer" label="Transfer">Transfer</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                
                <div className="space-y-2">
                  <label className="text-sm font-medium">Amount</label>
                  <div className="relative">
                    <span className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground">$</span>
                    <Input name="amount" defaultValue={selectedTx?.amount || ""} type="number" step="0.01" required className="pl-7 font-numbers" placeholder="0.00" />
                  </div>
                </div>

                <div className="space-y-2">
                  <label className="text-sm font-medium">Date</label>
                  <Input name="date" type="datetime-local" defaultValue={selectedTx?.dateStr?.slice(0,16) || defaultDateTime} required className="pl-10 [&::-webkit-calendar-picker-indicator]:absolute [&::-webkit-calendar-picker-indicator]:left-3" onClick={(e) => 'showPicker' in e.currentTarget && (e.currentTarget as any).showPicker()} />
                </div>
                
                {txType === 'transfer' ? (
                  <div className="grid grid-cols-2 gap-4">
                    <div className="space-y-2">
                      <label className="text-sm font-medium">From</label>
                      <Select name="sourceAccountId" required>
                        <SelectTrigger className="w-full"><SelectValue placeholder="Account">{(val: any) => !val ? 'Account' : accounts.find(a => a.id === val)?.name || val}</SelectValue></SelectTrigger>
                        <SelectContent>{accounts.map(a => <SelectItem key={a.id} value={a.id} label={a.name}>{a.name}</SelectItem>)}</SelectContent>
                      </Select>
                    </div>
                    <div className="space-y-2">
                      <label className="text-sm font-medium">To</label>
                      <Select name="destinationAccountId" required>
                        <SelectTrigger className="w-full"><SelectValue placeholder="Account">{(val: any) => !val ? 'Account' : accounts.find(a => a.id === val)?.name || val}</SelectValue></SelectTrigger>
                        <SelectContent>{accounts.map(a => <SelectItem key={a.id} value={a.id} label={a.name}>{a.name}</SelectItem>)}</SelectContent>
                      </Select>
                    </div>
                  </div>
                ) : (
                  <>
                    <div className="space-y-2">
                      <label className="text-sm font-medium">{txType === 'income' ? 'Source / Payer' : 'Merchant / Payee'}</label>
                      <Input name="merchant" defaultValue={selectedTx?.merchant || ""} required placeholder="e.g. Starbucks" />
                    </div>
                    
                    <div className="grid grid-cols-2 gap-4">
                      <div className="space-y-2">
                        <label className="text-sm font-medium">Account</label>
                        <Select name="accountId" defaultValue={selectedTx?.accountId || accounts[0]?.id} required>
                          <SelectTrigger className="w-full"><SelectValue placeholder="Account">{(val: any) => !val ? 'Account' : accounts.find(a => a.id === val)?.name || val}</SelectValue></SelectTrigger>
                          <SelectContent>{accounts.map(a => <SelectItem key={a.id} value={a.id} label={a.name}>{a.name}</SelectItem>)}</SelectContent>
                        </Select>
                      </div>
                      
                      <div className="space-y-2">
                        <label className="text-sm font-medium">Category</label>
                        <Select name="categoryId" defaultValue={selectedTx?.categoryId || categories[0]?.id} required>
                          <SelectTrigger className="w-full"><SelectValue placeholder="Category">{(val: any) => !val ? 'Category' : categories.find(c => c.id === val)?.name || val}</SelectValue></SelectTrigger>
                          <SelectContent>{categories.map(c => <SelectItem key={c.id} value={c.id} label={c.name}>{c.name}</SelectItem>)}</SelectContent>
                        </Select>
                      </div>
                    </div>
                  </>
                )}
                
                <div className="space-y-2">
                  <label className="text-sm font-medium">Notes (Optional)</label>
                  <Input name="notes" defaultValue={selectedTx?.notes || ""} placeholder="Add a note..." />
                </div>
              </div>
              
              <div className="pt-4 flex items-center justify-between gap-3">
                {selectedTx && (
                  <Button 
                    type="button" 
                    variant="ghost" 
                    className="text-destructive hover:text-destructive hover:bg-destructive/10"
                    onClick={async () => {
                      if (confirm("Are you sure you want to delete this transaction?")) {
                        await deleteTransaction(selectedTx.id);
                        handleClose();
                      }
                    }}
                  >
                    <Trash size={18} />
                  </Button>
                )}
                <div className="flex gap-3 ml-auto">
                  <Button type="button" variant="outline" onClick={handleClose}>Cancel</Button>
                  <Button type="submit" className="bg-primary text-primary-foreground shadow-lg shadow-primary/25">
                    {selectedTx ? 'Save Changes' : 'Add Transaction'}
                  </Button>
                </div>
              </div>
            </form>
          </SheetContent>
        </Sheet>

        <Sheet open={isRecurOpen} onOpenChange={(open) => !open && handleRecurClose()}>
          <SheetContent className="bg-background border-l border-border sm:max-w-md w-full p-0 flex flex-col h-full overflow-hidden">
            <div className="p-6 border-b border-border">
              <SheetHeader>
                <SheetTitle>{selectedRecur ? 'Edit Recurring' : 'Add Recurring'}</SheetTitle>
                <SheetDescription>
                  {selectedRecur ? 'Update this automated transaction rule.' : 'Schedule a recurring transaction.'}
                </SheetDescription>
              </SheetHeader>
            </div>
            
            <form key={selectedRecur?.id || "new"} action={async (formData) => {
              const data = {
                id: selectedRecur?.id,
                type: recurType,
                amount: formData.get('amount'),
                merchant: formData.get('merchant'),
                accountId: formData.get('accountId'),
                categoryId: formData.get('categoryId'),
                frequency: formData.get('frequency'),
                startDate: formData.get('startDate'),
                endDate: formData.get('endDate') || null,
                nextDate: formData.get('nextDate'),
                notes: formData.get('notes'),
                status: formData.get('status')
              };
              await saveRecurringTransaction(data);
              handleRecurClose();
            }} className="flex-1 overflow-y-auto p-6 space-y-6">
              
              <div className="space-y-4">
                <div className="space-y-2">
                  <label className="text-sm font-medium">Type</label>
                  <Select name="type" value={recurType} onValueChange={(val) => setRecurType(val as string)}>
                    <SelectTrigger className="w-full">
                      <SelectValue placeholder="Select type">
                        {(val: any) => val === 'expense' ? 'Expense' : val === 'income' ? 'Income' : 'Select type'}
                      </SelectValue>
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="expense" label="Expense">Expense</SelectItem>
                      <SelectItem value="income" label="Income">Income</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                
                <div className="space-y-2">
                  <label className="text-sm font-medium">Amount</label>
                  <div className="relative">
                    <span className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground">$</span>
                    <Input name="amount" defaultValue={selectedRecur ? (selectedRecur.amount / 100).toFixed(2) : ""} type="number" step="0.01" required className="pl-7 font-numbers" placeholder="0.00" />
                  </div>
                </div>

                <div className="space-y-2">
                  <label className="text-sm font-medium">{recurType === 'income' ? 'Source' : 'Merchant'}</label>
                  <Input name="merchant" defaultValue={selectedRecur?.merchant || ""} required placeholder="e.g. Netflix" />
                </div>
                
                <div className="grid grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <label className="text-sm font-medium">Account</label>
                    <Select name="accountId" defaultValue={selectedRecur?.accountId || accounts[0]?.id} required>
                      <SelectTrigger><SelectValue placeholder="Account">{(val: any) => !val ? 'Account' : accounts.find(a => a.id === val)?.name || val}</SelectValue></SelectTrigger>
                      <SelectContent>{accounts.map(a => <SelectItem key={a.id} value={a.id} label={a.name}>{a.name}</SelectItem>)}</SelectContent>
                    </Select>
                  </div>
                  
                  <div className="space-y-2">
                    <label className="text-sm font-medium">Category</label>
                    <Select name="categoryId" defaultValue={selectedRecur?.categoryId || categories[0]?.id} required>
                      <SelectTrigger><SelectValue placeholder="Category">{(val: any) => !val ? 'Category' : categories.find(c => c.id === val)?.name || val}</SelectValue></SelectTrigger>
                      <SelectContent>{categories.map(c => <SelectItem key={c.id} value={c.id} label={c.name}>{c.name}</SelectItem>)}</SelectContent>
                    </Select>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <label className="text-sm font-medium">Frequency</label>
                    <Select name="frequency" defaultValue={selectedRecur?.frequency || 'monthly'} required>
                      <SelectTrigger><SelectValue placeholder="Freq">{(val: any) => val === 'daily' ? 'Daily' : val === 'weekly' ? 'Weekly' : val === 'monthly' ? 'Monthly' : val === 'yearly' ? 'Yearly' : 'Freq'}</SelectValue></SelectTrigger>
                      <SelectContent>
                        <SelectItem value="daily" label="Daily">Daily</SelectItem>
                        <SelectItem value="weekly" label="Weekly">Weekly</SelectItem>
                        <SelectItem value="monthly" label="Monthly">Monthly</SelectItem>
                        <SelectItem value="yearly" label="Yearly">Yearly</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-2">
                    <label className="text-sm font-medium">Status</label>
                    <Select name="status" defaultValue={selectedRecur?.status || 'active'} required>
                      <SelectTrigger><SelectValue placeholder="Status">{(val: any) => val === 'active' ? 'Active' : val === 'paused' ? 'Paused' : 'Status'}</SelectValue></SelectTrigger>
                      <SelectContent>
                        <SelectItem value="active" label="Active">Active</SelectItem>
                        <SelectItem value="paused" label="Paused">Paused</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                </div>

                <div className="space-y-2">
                  <label className="text-sm font-medium">First / Next Scheduled Date</label>
                  <Input name="nextDate" type="date" defaultValue={selectedRecur?.nextDate?.slice(0,10) || defaultDate} required className="pl-10 [&::-webkit-calendar-picker-indicator]:absolute [&::-webkit-calendar-picker-indicator]:left-3" onClick={(e) => 'showPicker' in e.currentTarget && (e.currentTarget as any).showPicker()} />
                </div>

                <div className="grid grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <label className="text-sm font-medium">Start Date</label>
                    <Input name="startDate" type="date" defaultValue={selectedRecur?.startDate?.slice(0,10) || defaultDate} required className="pl-10 [&::-webkit-calendar-picker-indicator]:absolute [&::-webkit-calendar-picker-indicator]:left-3" onClick={(e) => 'showPicker' in e.currentTarget && (e.currentTarget as any).showPicker()} />
                  </div>
                  <div className="space-y-2">
                    <label className="text-sm font-medium">End Date (Opt)</label>
                    <Input name="endDate" type="date" defaultValue={selectedRecur?.endDate?.slice(0,10) || ""} className="pl-10 [&::-webkit-calendar-picker-indicator]:absolute [&::-webkit-calendar-picker-indicator]:left-3" onClick={(e) => 'showPicker' in e.currentTarget && (e.currentTarget as any).showPicker()} />
                  </div>
                </div>
                
                <div className="space-y-2">
                  <label className="text-sm font-medium">Notes</label>
                  <Input name="notes" defaultValue={selectedRecur?.notes || ""} placeholder="Add a note..." />
                </div>
              </div>
              
              <div className="pt-4 flex items-center justify-between gap-3">
                {selectedRecur && (
                  <Button 
                    type="button" 
                    variant="ghost" 
                    className="text-destructive hover:text-destructive hover:bg-destructive/10"
                    onClick={async () => {
                      if (confirm("Are you sure you want to delete this recurring transaction?")) {
                        await deleteRecurringTransaction(selectedRecur.id);
                        handleRecurClose();
                      }
                    }}
                  >
                    <Trash size={18} />
                  </Button>
                )}
                <div className="flex gap-3 ml-auto">
                  <Button type="button" variant="outline" onClick={handleRecurClose}>Cancel</Button>
                  <Button type="submit" className="bg-primary text-primary-foreground shadow-lg shadow-primary/25">
                    {selectedRecur ? 'Save Changes' : 'Save Recurring'}
                  </Button>
                </div>
              </div>
            </form>
          </SheetContent>
        </Sheet>
        
        <ImportDialog open={isImportOpen} onOpenChange={setIsImportOpen} accounts={accounts} categories={categories} />
    </>
  );
}
