"use client";

import { CompactHeader } from "@/components/layout/compact-header";

import React, { useState, useMemo, useEffect, useTransition } from "react";
import Image from "next/image";
import { useSearchParams, useRouter } from "next/navigation";
import { Plus, Download, Upload, ScanLine, Sparkles, Loader2, Trash2, Tag, X } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { PartialLoadBanner } from "@/components/ui/partial-load-banner";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { ConfirmDialog } from "@/components/modals/confirm-dialog";
import { deleteTransactions, updateTransactionsCategory } from "@/app/(workspace)/dashboard/actions";
import { ProfileDropdown } from "@/components/layout/ProfileDropdown";
import { NotificationDropdown } from "@/components/notifications/NotificationDropdown";
import { GlobalSearch } from "@/components/layout/global-search";
import { PrivacyToggle } from "@/components/layout/privacy-toggle";
import { ImportDialog } from "./import-dialog";
import { useNavPlacement } from "@/components/layout/nav-shell";
import { TransactionFilterBar } from "@/components/transactions/transaction-filter-bar";
import { TransactionTable } from "@/components/transactions/transaction-table";
import { RecurringTransactionsGrid } from "@/components/transactions/recurring-transactions-grid";
import { TransactionFormSheet } from "@/components/transactions/transaction-form-sheet";
import { RecurringTransactionSheet } from "@/components/transactions/recurring-transaction-sheet";
import { ScanReceiptDialog } from "@/components/transactions/scan-receipt-dialog";
import { QuickAddBar } from "@/components/transactions/quick-add-bar";
import { PresetEditorDialog, type PresetDraft } from "@/components/presets/preset-editor-dialog";
import { ManagePresetsClient } from "@/components/presets/manage-presets-client";
import { useNavPresets } from "@/components/presets/presets-context";
import { usePreferences } from "@/components/providers/preferences-provider";
import { toMinorUnits } from "@/lib/financial";
import { autoCategorizeUncategorized } from "@/app/(workspace)/dashboard/actions/ai-actions";
import { SplitToIouSheet } from "@/components/ious/split-to-iou-sheet";
import type { PersonRecord } from "@/lib/ious";

function getLocalDateString(dateInput?: string | Date | null) {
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
}

function getLocalTimeString(dateInput?: string | Date | null) {
  const d = dateInput ? new Date(dateInput) : new Date();
  if (isNaN(d.getTime())) return '';
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export default function TransactionsClient({
  initialTransactions,
  accounts,
  categories,
  recurringTransactions = [],
  user,
  flaggedIds = [],
  initialPeople = [],
  partialLoadErrors = [],
}: {
  initialTransactions: any[];
  accounts: any[];
  categories: any[];
  recurringTransactions?: any[];
  user?: any;
  flaggedIds?: string[];
  initialPeople?: PersonRecord[];
  partialLoadErrors?: string[];
}) {
  const { navPlacement } = useNavPlacement();
  
  // Transaction State
  const [selectedTx, setSelectedTx] = useState<any | null>(null);
  const searchParams = useSearchParams();
  const router = useRouter();
  const initialTab = searchParams.get("tab");
  const [activeTab, setActiveTab] = useState<"history" | "recurring" | "presets">(
    initialTab === "recurring" || initialTab === "presets" ? initialTab : "history"
  );
  const [isAddOpen, setIsAddOpen] = useState(() => searchParams.get("add") === "true");

  useEffect(() => {
    if (searchParams.get("add") === "true") {
      router.replace("/dashboard/transactions", { scroll: false });
    }
  }, [searchParams, router]);

  const [isFilterOpen, setIsFilterOpen] = useState(false);
  const [isQuickAddOpen, setIsQuickAddOpen] = useState(false);
  const [txType, setTxType] = useState<string>("expense");

  // Recurring Transaction State
  const [selectedRecur, setSelectedRecur] = useState<any | null>(null);
  const [isRecurOpen, setIsRecurOpen] = useState(false);
  const [recurType, setRecurType] = useState<string>("expense");

  const [isImportOpen, setIsImportOpen] = useState(false);
  const [isScanOpen, setIsScanOpen] = useState(false);
  const [bulkLoading, startBulk] = useTransition();
  const [selectedIds, setSelectedIds] = useState<Set<string>>(() => new Set());

  const tabParam = searchParams.get("tab");
  useEffect(() => {
    if (tabParam !== "history" && tabParam !== "recurring" && tabParam !== "presets") return;
    const rafId = window.requestAnimationFrame(() => {
      setActiveTab(tabParam);
      if (tabParam !== "history") setSelectedIds(new Set());
      router.replace("/dashboard/transactions", { scroll: false });
    });
    return () => window.cancelAnimationFrame(rafId);
  }, [tabParam, router]);
  const [isBulkDeleteOpen, setIsBulkDeleteOpen] = useState(false);
  const [isBulkActionBusy, setIsBulkActionBusy] = useState(false);

  const prefsCtx = usePreferences() as Partial<ReturnType<typeof usePreferences>> | undefined;
  const { presets, setPresets } = useNavPresets();
  const [presetDraft, setPresetDraft] = useState<Partial<PresetDraft> | null>(null);
  const [isPresetModalOpen, setIsPresetModalOpen] = useState(false);
  const [splitTxTarget, setSplitTxTarget] = useState<any | null>(null);
  const [people, setPeople] = useState<PersonRecord[]>(initialPeople);

  const handleMakePresetFromTx = (tx: any) => {
    if (!tx || tx.isTransfer) return;
    const cat = categories.find((c) => c.id === tx.categoryId);
    setPresetDraft({
      label: (tx.merchant || tx.category || "Preset").slice(0, 60),
      amountMinor: toMinorUnits(Math.abs(Number(tx.amount) || 0)),
      currency: prefsCtx?.preferences?.currency || "NPR",
      type: tx.isIncome ? "income" : "expense",
      categoryId: tx.categoryId || null,
      accountId: tx.accountId,
      merchant: tx.merchant || "",
      notes: tx.notes || "",
      icon: cat?.icon || null,
      color: cat?.color || null,
    });
    setIsPresetModalOpen(true);
  };

  // Deep link from the mobile "More" sheet quick action (Scan Receipt)
  useEffect(() => {
    if (searchParams.get("scan") !== "true") return;
    const rafId = window.requestAnimationFrame(() => {
      setIsScanOpen(true);
      router.replace("/dashboard/transactions", { scroll: false });
    });
    return () => window.cancelAnimationFrame(rafId);
  }, [searchParams, router, setIsScanOpen]);

  const uncategorizedCount = useMemo(
    () => initialTransactions.filter(tx => !tx.categoryId && !tx.isTransfer && !tx.isIou && !tx.isInvestment).length,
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
    const rafId = window.requestAnimationFrame(() => {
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
    });
    return () => window.cancelAnimationFrame(rafId);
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
        if (typeFilter === "income" && tx.type !== "income") return false;
        if (typeFilter === "expense" && tx.type !== "expense") return false;
        if (typeFilter === "transfer" && !tx.isTransfer) return false;
        if (typeFilter === "iou" && !tx.isIou) return false;
      }
      return true;
    });
  }, [initialTransactions, searchQuery, accountFilter, categoryFilter, typeFilter]);

  const handleExport = async (rowsToExport?: any[]) => {
    if (!rowsToExport) {
      const params = new URLSearchParams();
      if (searchQuery.trim()) params.set("q", searchQuery.trim());
      if (accountFilter !== "all") params.set("account_id", accountFilter);
      if (categoryFilter !== "all") params.set("category_id", categoryFilter);
      if (typeFilter !== "all") params.set("type", typeFilter);
      const qs = params.toString();
      try {
        const res = await fetch(`/api/export/transactions${qs ? `?${qs}` : ""}`, {
          cache: "no-store",
        });
        if (!res.ok) throw new Error("Export failed");
        const csvBlob = await res.blob();
        const url = URL.createObjectURL(csvBlob);
        const link = document.createElement("a");
        link.href = url;
        link.setAttribute("download", `transactions_export_${new Date().toISOString().split('T')[0]}.csv`);
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
        return;
      } catch {
        toast.error("Failed to export transactions");
        return;
      }
    }

    const escapeCsv = (value: unknown) => {
      let str = value === null || value === undefined ? '' : String(value);
      // Neutralize CSV formula injection triggers (=, +, -, @, \t, \r)
      if (/^[=+\-@\t\r]/.test(str)) str = "'" + str;
      return `"${str.replace(/"/g, '""')}"`;
    };
    const csvHeader = "Date,Account,Category,Type,Amount,Status,Merchant,Notes\n";
    const csvRows = rowsToExport.map(tx => {
      const isoDate = tx.dateStr ? getLocalDateString(tx.dateStr) : tx.date;
      const amtNum = Number(tx.amount ?? 0);
      return [
        escapeCsv(isoDate),
        escapeCsv(tx.account),
        escapeCsv(tx.category),
        escapeCsv(tx.isTransfer ? "transfer" : tx.type || (tx.isIncome ? "income" : "expense")),
        escapeCsv(Number.isFinite(amtNum) ? amtNum.toFixed(2) : "0.00"),
        escapeCsv(tx.status || "completed"),
        escapeCsv(tx.merchant || ""),
        escapeCsv(tx.notes || "")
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

  const validTxIds = useMemo(
    () => new Set(initialTransactions.map((tx) => tx.id)),
    [initialTransactions]
  );
  const activeSelectedIds = useMemo(
    () => new Set(Array.from(selectedIds).filter((id) => validTxIds.has(id))),
    [selectedIds, validTxIds]
  );
  const selectedTransactions = useMemo(
    () => initialTransactions.filter((tx) => activeSelectedIds.has(tx.id)),
    [initialTransactions, activeSelectedIds]
  );
  const selectedNonTransfers = useMemo(
    () => selectedTransactions.filter((tx) => !tx.isTransfer && tx.dateStr),
    [selectedTransactions]
  );
  const allFilteredSelected =
    filteredTransactions.length > 0 &&
    filteredTransactions.every((tx) => activeSelectedIds.has(tx.id));

  const toggleSelect = (id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const toggleSelectAll = () => {
    setSelectedIds((prev) => {
      const allSelected =
        filteredTransactions.length > 0 &&
        filteredTransactions.every((tx) => prev.has(tx.id));
      const next = new Set(prev);
      if (allSelected) {
        filteredTransactions.forEach((tx) => next.delete(tx.id));
      } else {
        filteredTransactions.forEach((tx) => next.add(tx.id));
      }
      return next;
    });
  };

  const clearSelection = () => setSelectedIds(new Set());

  useEffect(() => {
    if (activeSelectedIds.size === 0) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") clearSelection();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [activeSelectedIds.size]);

  const handleBulkDelete = async () => {
    const ids = Array.from(activeSelectedIds);
    if (ids.length === 0) return;
    try {
      setIsBulkActionBusy(true);
      await deleteTransactions(ids);
      toast.success(`Deleted ${ids.length} transaction${ids.length === 1 ? "" : "s"}`);
      clearSelection();
      setIsBulkDeleteOpen(false);
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : "Failed to delete selected transactions");
    } finally {
      setIsBulkActionBusy(false);
    }
  };

  const handleBulkCategory = async (categoryId: string | null) => {
    if (selectedNonTransfers.length === 0) return;
    try {
      setIsBulkActionBusy(true);
      const res = await updateTransactionsCategory(
        selectedNonTransfers.map((tx) => ({
          id: tx.id,
          amount: tx.amount,
          type: tx.isIncome ? "income" : "expense",
          accountId: tx.accountId,
          merchant: tx.merchant || undefined,
          date: tx.dateStr,
          notes: tx.notes || undefined,
        })),
        categoryId
      );
      const skipped = selectedTransactions.length - selectedNonTransfers.length;
      toast.success(
        `Updated category for ${res.updated} transaction${res.updated === 1 ? "" : "s"}${
          skipped > 0 ? ` (${skipped} transfer${skipped === 1 ? "" : "s"} skipped)` : ""
        }`
      );
      clearSelection();
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : "Failed to update category");
    } finally {
      setIsBulkActionBusy(false);
    }
  };

  return (
    <>
      <CompactHeader placement={navPlacement} className={`h-16 border-b border-border px-4 md:px-8 flex items-center justify-between max-lg:bg-background max-lg:backdrop-blur-none bg-background/80 backdrop-blur-md z-10 shrink-0 ${navPlacement === 'top' ? 'lg:hidden' : ''}`}>
          <div className="flex items-center gap-4">
            <div className="lg:hidden">
              <Image src="/brand/icon.svg" alt="FinSpace Logo" width={32} height={32} className="rounded-full shadow-[0_0_15px_rgba(37,99,255,0.4)]" />
            </div>
            <h1 className="text-lg font-medium hidden sm:block">Transactions</h1>
          </div>
          
          <div className="flex items-center gap-2 shrink-0">
            <div className="hidden min-[360px]:flex">
              <PrivacyToggle />
            </div>
            <GlobalSearch />
            <NotificationDropdown transactions={initialTransactions} />
            <ProfileDropdown user={user} />
          </div>
      </CompactHeader>

      <main className="flex-1 overflow-y-auto w-full">
        <div className="px-4 sm:px-6 lg:px-8 pt-6 md:pt-8 pb-[calc(7rem+env(safe-area-inset-bottom))] lg:pb-12 max-w-7xl 2xl:max-w-[1600px] mx-auto w-full flex flex-col">
          <PartialLoadBanner errors={partialLoadErrors} />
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
              <Button onClick={() => handleExport()} variant="outline" className="border-border hover:bg-accent hover:text-foreground cursor-pointer">
                <Download size={16} className="mr-2" /> Export
              </Button>
              {activeTab === "recurring" ? (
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
              ) : (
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
              )}
            </div>
          </div>

          <div className="mb-6 flex flex-wrap gap-x-4 gap-y-1 border-b border-border">
            <button 
              onClick={() => setActiveTab("history")}
              className={`pb-3 px-1 text-sm font-medium whitespace-nowrap shrink-0 transition-colors border-b-2 cursor-pointer ${activeTab === 'history' ? 'border-primary text-primary' : 'border-transparent text-muted-foreground hover:text-foreground'}`}
            >
              Transaction History
            </button>
            <button 
              onClick={() => {
                setActiveTab("recurring");
                clearSelection();
              }}
              className={`pb-3 px-1 text-sm font-medium whitespace-nowrap shrink-0 transition-colors border-b-2 cursor-pointer ${activeTab === 'recurring' ? 'border-primary text-primary' : 'border-transparent text-muted-foreground hover:text-foreground'}`}
            >
              Recurring
            </button>
            <button 
              onClick={() => {
                setActiveTab("presets");
                clearSelection();
              }}
              className={`pb-3 px-1 text-sm font-medium whitespace-nowrap shrink-0 transition-colors border-b-2 cursor-pointer ${activeTab === 'presets' ? 'border-primary text-primary' : 'border-transparent text-muted-foreground hover:text-foreground'}`}
            >
              Presets{presets.length > 0 ? ` (${presets.length})` : ""}
            </button>
          </div>

          {activeTab === "history" && (
            <>
              <TransactionFilterBar
                searchQuery={searchQuery}
                onSearchChange={setSearchQuery}
                isFilterOpen={isFilterOpen}
                onToggleFilter={() => setIsFilterOpen(!isFilterOpen)}
                isQuickAddOpen={isQuickAddOpen}
                onToggleQuickAdd={() => setIsQuickAddOpen((prev) => !prev)}
                accountFilter={accountFilter}
                onAccountFilterChange={setAccountFilter}
                categoryFilter={categoryFilter}
                onCategoryFilterChange={setCategoryFilter}
                typeFilter={typeFilter}
                onTypeFilterChange={setTypeFilter}
                accounts={accounts}
                categories={categories}
              />

              {isQuickAddOpen && (
                <QuickAddBar
                  autoFocus
                  accounts={accounts}
                  categories={categories}
                  transactions={initialTransactions}
                  className="-mt-2 mb-6"
                />
              )}

              {activeSelectedIds.size > 0 && (
                <div
                  role="toolbar"
                  aria-label="Bulk transaction actions"
                  className="sticky top-2 z-30 mb-4 rounded-xl border border-primary/30 bg-card/95 backdrop-blur-md shadow-lg px-3 sm:px-4 py-2.5 flex flex-wrap items-center justify-between gap-2.5"
                >
                  <div className="flex items-center gap-2 sm:gap-3">
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      onClick={clearSelection}
                      aria-label="Clear selection"
                      className="h-8 w-8 rounded-lg cursor-pointer"
                    >
                      <X size={16} />
                    </Button>
                    <span className="text-sm font-medium text-foreground">
                      {activeSelectedIds.size} selected
                    </span>
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={toggleSelectAll}
                      className="text-xs text-muted-foreground hover:text-foreground h-8 px-2.5 cursor-pointer"
                    >
                      {allFilteredSelected ? "Deselect all" : `Select all (${filteredTransactions.length})`}
                    </Button>
                  </div>

                  <div className="flex items-center gap-2 flex-wrap">
                    <DropdownMenu>
                      <DropdownMenuTrigger asChild>
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          disabled={isBulkActionBusy || selectedNonTransfers.length === 0}
                          className="h-8 text-xs gap-1.5 border-border cursor-pointer"
                        >
                          {isBulkActionBusy ? <Loader2 size={14} className="animate-spin" /> : <Tag size={14} />}
                          Set Category
                        </Button>
                      </DropdownMenuTrigger>
                      <DropdownMenuContent align="end" className="w-52 max-h-64 overflow-y-auto">
                        <DropdownMenuItem onClick={() => handleBulkCategory(null)}>
                          Uncategorized
                        </DropdownMenuItem>
                        {(() => {
                          const types = new Set(selectedNonTransfers.map((tx) => (tx.isIncome ? "income" : "expense")));
                          const bulkCategories = categories.filter((cat) =>
                            types.size === 1 ? types.has(cat.type) : cat.type === "income" || cat.type === "expense"
                          );
                          return bulkCategories.map((cat) => (
                            <DropdownMenuItem key={cat.id} onClick={() => handleBulkCategory(cat.id)}>
                              {cat.name}
                            </DropdownMenuItem>
                          ));
                        })()}
                      </DropdownMenuContent>
                    </DropdownMenu>

                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      disabled={isBulkActionBusy}
                      onClick={() => handleExport(selectedTransactions)}
                      className="h-8 text-xs gap-1.5 border-border cursor-pointer"
                    >
                      <Download size={14} />
                      Export
                    </Button>

                    <Button
                      type="button"
                      variant="destructive"
                      size="sm"
                      disabled={isBulkActionBusy}
                      onClick={() => setIsBulkDeleteOpen(true)}
                      className="h-8 text-xs gap-1.5 cursor-pointer"
                    >
                      <Trash2 size={14} />
                      Delete
                    </Button>
                  </div>
                </div>
              )}

              <TransactionTable
                transactions={filteredTransactions}
                categories={categories}
                searchQuery={searchQuery}
                onSelectTransaction={openEdit}
                flaggedIds={flaggedIds}
                selectedIds={activeSelectedIds}
                onToggleSelect={toggleSelect}
                onToggleSelectAll={toggleSelectAll}
                onMakePreset={handleMakePresetFromTx}
                onSplitToIou={(tx) => setSplitTxTarget(tx)}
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

          {activeTab === "presets" && (
            <ManagePresetsClient
              embedded
              initialPresets={presets}
              accounts={accounts}
              categories={categories}
            />
          )}
        </div>
      </main>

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
        onMakePreset={handleMakePresetFromTx}
        onSplitToIou={(tx) => setSplitTxTarget(tx)}
        onOpenScan={() => {
          handleClose();
          setIsScanOpen(true);
        }}
      />

      <PresetEditorDialog
        open={isPresetModalOpen}
        onOpenChange={setIsPresetModalOpen}
        accounts={accounts}
        categories={categories}
        initialDraft={presetDraft}
        pinnedCount={presets.filter((p) => p.pinned).length}
        onSaved={(saved) => {
          setPresets((prev) =>
            prev.some((p) => p.id === saved.id)
              ? prev.map((p) => (p.id === saved.id ? saved : p))
              : [...prev, saved]
          );
          router.refresh();
        }}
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

      <SplitToIouSheet
        open={Boolean(splitTxTarget)}
        onOpenChange={(open) => {
          if (!open) setSplitTxTarget(null);
        }}
        transaction={
          splitTxTarget
            ? {
                id: splitTxTarget.id,
                merchant: splitTxTarget.merchant,
                amount: toMinorUnits(Math.abs(Number(splitTxTarget.amount) || 0)),
                currency: prefsCtx?.preferences?.currency || "NPR",
                date: splitTxTarget.dateStr || splitTxTarget.date,
                notes: splitTxTarget.notes,
              }
            : null
        }
        people={people}
        defaultCurrency={prefsCtx?.preferences?.currency || "NPR"}
        onSuccess={(created) => {
          setPeople((prev) => {
            const next = [...prev];
            for (const item of created) {
              if (!next.some((p) => p.id === item.person.id)) {
                next.push(item.person);
              }
            }
            return next;
          });
          router.refresh();
        }}
      />

      <ConfirmDialog
        open={isBulkDeleteOpen}
        onOpenChange={setIsBulkDeleteOpen}
        title={`Delete ${activeSelectedIds.size} Transaction${activeSelectedIds.size === 1 ? "" : "s"}`}
        description={`Are you sure you want to delete ${activeSelectedIds.size} selected transaction${activeSelectedIds.size === 1 ? "" : "s"}? This action cannot be undone and will update affected account balances.`}
        confirmLabel={`Delete (${activeSelectedIds.size})`}
        variant="destructive"
        isLoading={isBulkActionBusy}
        onConfirm={handleBulkDelete}
      />
    </>
  );
}
