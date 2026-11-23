"use client";

import React, { useState, useMemo, useEffect, useTransition } from "react";
import Image from "next/image";
import { useSearchParams, useRouter } from "next/navigation";
import { Plus, Download, Upload, ScanLine, Sparkles, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { ProfileDropdown } from "@/components/layout/ProfileDropdown";
import { NotificationDropdown } from "@/components/notifications/NotificationDropdown";
import { GlobalSearch } from "@/components/layout/global-search";
import { ImportDialog } from "./import-dialog";
import { useNavPlacement } from "@/components/layout/nav-shell";
import { TransactionFilterBar } from "@/components/transactions/transaction-filter-bar";
import { TransactionTable } from "@/components/transactions/transaction-table";
import { RecurringTransactionsGrid } from "@/components/transactions/recurring-transactions-grid";
import { TransactionFormSheet } from "@/components/transactions/transaction-form-sheet";
import { RecurringTransactionSheet } from "@/components/transactions/recurring-transaction-sheet";
import { ScanReceiptDialog } from "@/components/transactions/scan-receipt-dialog";
import { autoCategorizeUncategorized } from "@/app/dashboard/actions/ai-actions";

export default function TransactionsClient({
  initialTransactions,
  accounts,
  categories,
  recurringTransactions = [],
  user,
  flaggedIds = []
}: {
  initialTransactions: any[];
  accounts: any[];
  categories: any[];
  recurringTransactions?: any[];
  user?: any;
  flaggedIds?: string[];
}) {
  const { navPlacement } = useNavPlacement();
  const [activeTab, setActiveTab] = useState("history");
  
  // Transaction State
  const [selectedTx, setSelectedTx] = useState<any | null>(null);
  const searchParams = useSearchParams();
  const router = useRouter();
  const [isAddOpen, setIsAddOpen] = useState(() => searchParams.get("add") === "true");

  const getLocalDateString = (dateInput?: string | Date | null) => {
    let d: Date;
    if (typeof dateInput === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(dateInput)) {
      const [year, month, day] = dateInput.split('-').map(Number);
      d = new Date(year, month - 1, day);
    } else {
      d = dateInput ? new Date(dateInput) : new Date();
    }
    if (isNaN(d.getTime())) return '';
    const pad = (n: number) => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  };

  const getLocalTimeString = (dateInput?: string | Date | null) => {
    const d = dateInput ? new Date(dateInput) : new Date();
    if (isNaN(d.getTime())) return '';
    const pad = (n: number) => String(n).padStart(2, '0');
    return `${pad(d.getHours())}:${pad(d.getMinutes())}`;
  };

  useEffect(() => {
    if (searchParams.get("add") === "true") {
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
  const [isScanOpen, setIsScanOpen] = useState(false);
  const [bulkLoading, startBulk] = useTransition();

  // Deep link from the mobile "More" sheet quick action (Scan Receipt)
  useEffect(() => {
    if (searchParams.get("scan") === "true") {
      setIsScanOpen(true);
      router.replace("/dashboard/transactions", { scroll: false });
    }
  }, [searchParams, router, setIsScanOpen]);

  const uncategorizedCount = useMemo(
    () => initialTransactions.filter(tx => !tx.categoryId && !tx.isTransfer).length,
    [initialTransactions]
  );

  const handleBulkCategorize = () => {
    startBulk(async () => {
      try {
        const res = await autoCategorizeUncategorized();
        if (res.updated > 0) {
          toast.success(`Auto-categorized ${res.updated} transaction${res.updated === 1 ? "" : "s"}`);
        } else {
          toast.info(res.remaining > 0 ? "No confident match found for the remaining transactions" : "Nothing to categorize");
        }
      } catch (err: unknown) {
        toast.error(err instanceof Error ? err.message : "Bulk auto-categorize failed");
      }
    });
  };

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

  // Deep links: ?tx=<id> opens the flagged transaction's edit sheet (dashboard
  // anomaly alerts); ?q=<merchant> prefills search as a fallback when the
  // transaction is outside the recently-fetched window.
  const txParam = searchParams.get("tx");
  const qParam = searchParams.get("q");
  useEffect(() => {
    if (!txParam && !qParam) return;
    if (txParam) {
      const found = initialTransactions.find((t: any) => t.id === txParam);
      if (found) {
        openEdit(found);
      } else if (qParam) {
        setSearchQuery(qParam);
      }
    } else if (qParam) {
      setSearchQuery(qParam);
    }
    router.replace("/dashboard/transactions", { scroll: false });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [txParam, qParam]);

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
      const query = searchQuery.toLowerCase();
      if (searchQuery && !tx.merchant?.toLowerCase().includes(query) && !tx.category?.toLowerCase().includes(query)) return false;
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
    const escapeCsv = (value: unknown) => {
      let str = value === null || value === undefined ? '' : String(value);
      // Neutralize CSV formula injection triggers (=, +, -, @, \t, \r)
      if (/^[=+\-@\t\r]/.test(str)) str = "'" + str;
      return `"${str.replace(/"/g, '""')}"`;
    };
    const csvHeader = "ID,Date,Time,Amount,Type,Category,Account,Merchant,Notes\n";
    const csvRows = filteredTransactions.map(tx => {
      return [
        escapeCsv(tx.id),
        escapeCsv(tx.date),
        escapeCsv(tx.time),
        escapeCsv(tx.amount),
        escapeCsv(tx.isTransfer ? "transfer" : tx.isIncome ? "income" : "expense"),
        escapeCsv(tx.category),
        escapeCsv(tx.account),
        escapeCsv(tx.merchant),
        escapeCsv(tx.notes)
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
        <header className="h-16 border-b border-border px-4 md:px-8 flex items-center justify-between max-md:bg-background max-md:backdrop-blur-none bg-background/80 backdrop-blur-md z-10 shrink-0">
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
        <div className="px-4 sm:px-6 lg:px-8 py-6 md:py-8 pb-28 md:pb-12 max-w-7xl 2xl:max-w-[1600px] mx-auto w-full flex flex-col">
          <div className="flex flex-col md:flex-row justify-between items-start md:items-end gap-6 mb-8 shrink-0">
            <div>
              <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight text-foreground mb-1">Transactions</h1>
              <p className="text-muted-foreground text-sm">Track where your money goes across all your accounts.</p>
            </div>
            <div className="flex flex-wrap items-center gap-3 w-full md:w-auto">
              {activeTab === "history" && (
                <Button onClick={() => setIsScanOpen(true)} variant="outline" className="border-border hover:bg-accent hover:text-foreground cursor-pointer">
                  <ScanLine size={16} className="mr-2" /> Scan Bill
                </Button>
              )}
              {uncategorizedCount > 0 && (
                <Button onClick={handleBulkCategorize} disabled={bulkLoading} variant="outline" className="border-border hover:bg-accent hover:text-foreground cursor-pointer">
                  {bulkLoading ? <Loader2 size={16} className="mr-2 animate-spin" /> : <Sparkles size={16} className="mr-2" />}
                  Auto-Categorize ({uncategorizedCount})
                </Button>
              )}
              <Button onClick={() => setIsImportOpen(true)} variant="outline" className="border-border hover:bg-accent hover:text-foreground cursor-pointer">
                <Upload size={16} className="mr-2" /> Import
              </Button>
              <Button onClick={handleExport} variant="outline" className="border-border hover:bg-accent hover:text-foreground cursor-pointer">
                <Download size={16} className="mr-2" /> Export
              </Button>
              {activeTab === "history" ? (
                <Button 
                  onClick={() => {
                    setSelectedTx(null);
                    setTxType("expense");
                    setIsAddOpen(true);
                  }}
                  className="shadow-[0_0_15px_rgba(37,99,255,0.25)] hover:shadow-[0_0_20px_rgba(37,99,255,0.4)] transition-all bg-primary text-primary-foreground flex-1 md:flex-none cursor-pointer"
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
                  className="shadow-[0_0_15px_rgba(37,99,255,0.25)] hover:shadow-[0_0_20px_rgba(37,99,255,0.4)] transition-all bg-primary text-primary-foreground flex-1 md:flex-none cursor-pointer"
                >
                  <Plus size={16} className="mr-2" /> Add Recurring
                </Button>
              )}
            </div>
          </div>

          <div className="mb-6 flex gap-4 border-b border-border">
            <button 
              onClick={() => setActiveTab("history")}
              className={`pb-3 px-1 text-sm font-medium transition-colors border-b-2 cursor-pointer ${activeTab === 'history' ? 'border-primary text-primary' : 'border-transparent text-muted-foreground hover:text-foreground'}`}
            >
              Transaction History
            </button>
            <button 
              onClick={() => setActiveTab("recurring")}
              className={`pb-3 px-1 text-sm font-medium transition-colors border-b-2 cursor-pointer ${activeTab === 'recurring' ? 'border-primary text-primary' : 'border-transparent text-muted-foreground hover:text-foreground'}`}
            >
              Recurring
            </button>
          </div>

          {activeTab === "history" && (
            <>
              <TransactionFilterBar
                searchQuery={searchQuery}
                onSearchChange={setSearchQuery}
                isFilterOpen={isFilterOpen}
                onToggleFilter={() => setIsFilterOpen(!isFilterOpen)}
                accountFilter={accountFilter}
                onAccountFilterChange={setAccountFilter}
                categoryFilter={categoryFilter}
                onCategoryFilterChange={setCategoryFilter}
                typeFilter={typeFilter}
                onTypeFilterChange={setTypeFilter}
                accounts={accounts}
                categories={categories}
              />

              <TransactionTable
                transactions={filteredTransactions}
                categories={categories}
                searchQuery={searchQuery}
                onSelectTransaction={openEdit}
                flaggedIds={flaggedIds}
              />
            </>
          )}

          {activeTab === "recurring" && (
            <RecurringTransactionsGrid
              recurringTransactions={recurringTransactions}
              categories={categories}
              onSelectRecurring={openRecurEdit}
            />
          )}
        </div>
      </div>

      <TransactionFormSheet
        open={isAddOpen}
        onClose={handleClose}
        selectedTx={selectedTx}
        accounts={accounts}
        categories={categories}
        txType={txType}
        onTxTypeChange={setTxType}
        getLocalDateString={getLocalDateString}
        getLocalTimeString={getLocalTimeString}
        allTransactions={initialTransactions}
      />

      <RecurringTransactionSheet
        open={isRecurOpen}
        onClose={handleRecurClose}
        selectedRecur={selectedRecur}
        accounts={accounts}
        categories={categories}
        recurType={recurType}
        onRecurTypeChange={setRecurType}
        getLocalDateString={getLocalDateString}
      />
      
      <ImportDialog open={isImportOpen} onOpenChange={setIsImportOpen} accounts={accounts} categories={categories} />

      <ScanReceiptDialog open={isScanOpen} onClose={() => setIsScanOpen(false)} accounts={accounts} categories={categories} />
    </>
  );
}
