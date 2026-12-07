"use client";

import React, { useState, useMemo, useRef } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Trash, Sparkles, Loader2, Wallet, ScanLine, Users, Zap, Check } from "lucide-react";
import { toast } from "sonner";
import { cn } from "cn";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { CurrencyInput } from "@/components/ui/currency-input";
import { Money } from "@/components/ui/money";
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetDescription } from "@/components/ui/sheet";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { saveTransaction, deleteTransaction, createTransfer } from "@/app/(workspace)/dashboard/actions";
import { autoCategorize } from "@/app/(workspace)/dashboard/actions/ai-actions";
import { usePreferences } from "@/components/providers/preferences-provider";
import { ConfirmDialog } from "@/components/modals/confirm-dialog";
import { ScanReceiptDialog } from "@/components/transactions/scan-receipt-dialog";
import { QuickAddBar } from "@/components/transactions/quick-add-bar";
import { useNavPresets } from "@/components/presets/presets-context";
import { MAX_PINNED_PRESETS, getPresetColor, isEmojiIcon } from "@/lib/presets";
import { filterCategoriesByType, resolveCategoryIdForType, transactionIconMap } from "@/lib/transaction-utils";

const FIELD_CLASS =
  "h-10 rounded-xl border-border/80 bg-background/80 px-3 sm:px-3.5 text-base md:text-sm shadow-2xs dark:bg-card/60";

function defaultLocalDateString(dateInput?: string | Date | null) {
  const d = dateInput ? new Date(dateInput) : new Date();
  if (isNaN(d.getTime())) return "";
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

function defaultLocalTimeString(dateInput?: string | Date | null) {
  const d = dateInput ? new Date(dateInput) : new Date();
  if (isNaN(d.getTime())) return "";
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

interface TransactionFormSheetProps {
  open: boolean;
  onClose: () => void;
  selectedTx?: any | null;
  accounts: any[];
  categories: any[];
  txType?: string;
  onTxTypeChange?: (val: string) => void;
  getLocalDateString?: (dateInput?: string | Date | null) => string;
  getLocalTimeString?: (dateInput?: string | Date | null) => string;
  allTransactions?: any[];
  onOpenScan?: () => void;
  onMakePreset?: (tx: any) => void;
  onSplitToIou?: (tx: any) => void;
  onSuccess?: () => void;
}

export function TransactionFormSheet({
  open,
  onClose,
  selectedTx = null,
  accounts = [],
  categories = [],
  txType,
  onTxTypeChange,
  getLocalDateString = defaultLocalDateString,
  getLocalTimeString = defaultLocalTimeString,
  allTransactions = [],
  onOpenScan,
  onMakePreset,
  onSplitToIou,
  onSuccess,
}: TransactionFormSheetProps) {
  const router = useRouter();
  const [isDeleteTxOpen, setIsDeleteTxOpen] = useState(false);
  const [isScanOpen, setIsScanOpen] = useState(false);
  const [internalTxType, setInternalTxType] = useState<string>("expense");

  const activeTxType = txType ?? internalTxType;
  const handleTxTypeChange = onTxTypeChange ?? setInternalTxType;

  const handleClose = () => {
    if (!onTxTypeChange) setInternalTxType("expense");
    onClose();
  };

  const handleOpenScan = () => {
    if (onOpenScan) {
      onOpenScan();
    } else {
      handleClose();
      setIsScanOpen(true);
    }
  };

  const isExistingTx = Boolean(selectedTx?.id);

  return (
    <>
    <Sheet open={open} onOpenChange={(isOpen) => !isOpen && handleClose()}>
      <SheetContent variant="modal" className="bg-background border-l border-border w-full sm:max-w-lg data-[side=right]:sm:max-w-lg p-0 flex flex-col h-full overflow-hidden">
        <div className="px-4 py-4 sm:p-6 border-b border-border">
          <SheetHeader className="p-0 pr-8">
            <SheetTitle>{isExistingTx ? 'Edit Transaction' : 'Add Transaction'}</SheetTitle>
            <SheetDescription>
              {isExistingTx ? 'Update the details of this transaction.' : 'Enter the details of your new transaction.'}
            </SheetDescription>
          </SheetHeader>
        </div>
        
        {open && (
          <TransactionFormContent
            key={selectedTx?.id || (selectedTx ? `${selectedTx.merchant || "prefill"}-${selectedTx.amount ?? ""}` : "new-tx")}
            selectedTx={selectedTx}
            accounts={accounts}
            categories={categories}
            txType={activeTxType}
            onTxTypeChange={handleTxTypeChange}
            onClose={handleClose}
            onOpenDelete={() => setIsDeleteTxOpen(true)}
            getLocalDateString={getLocalDateString}
            getLocalTimeString={getLocalTimeString}
            allTransactions={allTransactions}
            onOpenScan={handleOpenScan}
            onMakePreset={onMakePreset}
            onSplitToIou={onSplitToIou}
            onSuccess={onSuccess}
          />
        )}
      </SheetContent>

      <ConfirmDialog
        open={isDeleteTxOpen}
        onOpenChange={setIsDeleteTxOpen}
        title="Delete Transaction"
        description="Are you sure you want to delete this transaction? This action cannot be undone."
        confirmLabel="Delete"
        variant="destructive"
        onConfirm={async () => {
          if (selectedTx?.id) {
            await deleteTransaction(selectedTx.id);
            router.refresh();
            onSuccess?.();
            setIsDeleteTxOpen(false);
            handleClose();
          }
        }}
      />
    </Sheet>

    {!onOpenScan && (
      <ScanReceiptDialog
        open={isScanOpen}
        onClose={() => setIsScanOpen(false)}
        accounts={accounts}
        categories={categories}
      />
    )}
    </>
  );
}

function TransactionFormContent({
  selectedTx,
  accounts,
  categories,
  txType,
  onTxTypeChange,
  onClose,
  onOpenDelete,
  getLocalDateString,
  getLocalTimeString,
  allTransactions = [],
  onOpenScan,
  onMakePreset,
  onSplitToIou,
  onSuccess,
}: {
  selectedTx: any | null;
  accounts: any[];
  categories: any[];
  txType: string;
  onTxTypeChange: (val: string) => void;
  onClose: () => void;
  onOpenDelete: () => void;
  getLocalDateString: (dateInput?: string | Date | null) => string;
  getLocalTimeString: (dateInput?: string | Date | null) => string;
  allTransactions?: any[];
  onOpenScan?: () => void;
  onMakePreset?: (tx: any) => void;
  onSplitToIou?: (tx: any) => void;
  onSuccess?: () => void;
}) {
  const { currencySymbol } = usePreferences();
  const router = useRouter();
  const { presets, cooldownUntilMap, triggerLogPreset } = useNavPresets();

  const pinnedPresets = useMemo(
    () =>
      presets
        .filter((p) => p.pinned)
        .sort((a, b) => a.sortOrder - b.sortOrder)
        .slice(0, MAX_PINNED_PRESETS),
    [presets]
  );

  const filteredCategories = useMemo(
    () => filterCategoriesByType(categories, txType),
    [categories, txType]
  );

  // Controlled category so type switches and AI suggestions keep categoryId valid.
  const [categoryId, setCategoryId] = useState<string | undefined>(() =>
    resolveCategoryIdForType(categories, txType, selectedTx?.categoryId)
  );
  const activeCategoryId = useMemo(
    () => resolveCategoryIdForType(categories, txType, categoryId),
    [categories, txType, categoryId]
  );
  const [aiLoading, setAiLoading] = useState(false);
  const [showQuickAdd, setShowQuickAdd] = useState(false);
  const isSubmittingRef = useRef(false);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const handleTypeChange = (nextType: string) => {
    onTxTypeChange(nextType);
    setCategoryId((prev) => resolveCategoryIdForType(categories, nextType, prev));
  };

  const handleAutoCategorize = async (e: React.MouseEvent<HTMLButtonElement>) => {
    const form = e.currentTarget.form;
    if (!form) return;
    const merchant = (form.elements.namedItem("merchant") as HTMLInputElement)?.value?.trim();
    if (!merchant) {
      toast.error("Enter a merchant first, then auto-categorize");
      return;
    }
    const notes = (form.elements.namedItem("notes") as HTMLInputElement)?.value || null;
    const amountStr = (form.elements.namedItem("amount") as HTMLInputElement)?.value;
    const parsed = amountStr ? parseFloat(amountStr) : NaN;
    const amount = Number.isFinite(parsed) ? Math.round(Math.abs(parsed) * 100) : null;

    setAiLoading(true);
    try {
      const res = await autoCategorize({ merchant, description: notes, amount, type: txType });
      if (res.categoryId) {
        setCategoryId(res.categoryId);
        toast.success(`${res.categoryName} (${Math.round(res.confidence * 100)}% — ${res.source})`);
      } else {
        toast.error(res.reasoning || "No confident category found");
      }
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : "Auto-categorize failed");
    } finally {
      setAiLoading(false);
    }
  };

  const partnerTx = selectedTx?.transferGroupId && allTransactions.length > 0
    ? allTransactions.find((t: any) => t.transferGroupId === selectedTx.transferGroupId && t.id !== selectedTx.id)
    : null;

  const defaultSourceAccountId = selectedTx?.isTransfer
    ? (selectedTx.amount < 0 ? selectedTx.accountId : partnerTx?.accountId || accounts[0]?.id)
    : accounts[0]?.id;

  const defaultDestAccountId = selectedTx?.isTransfer
    ? (selectedTx.amount > 0 ? selectedTx.accountId : partnerTx?.accountId || accounts[1]?.id || accounts[0]?.id)
    : accounts[1]?.id || accounts[0]?.id;

  // Stable default values initialized once per open session to prevent Base UI defaultValue mutation warnings
  const [initialDate] = useState(() => {
    return selectedTx?.dateStr ? getLocalDateString(selectedTx.dateStr) : getLocalDateString();
  });

  const [initialTime] = useState(() => {
    return selectedTx?.dateStr ? getLocalTimeString(selectedTx.dateStr) : getLocalTimeString();
  });

  const [initialAmount] = useState(() => {
    return selectedTx?.amount != null ? Math.abs(selectedTx.amount) : "";
  });

  const [initialMerchant] = useState(() => {
    return selectedTx?.merchant || "";
  });

  const [initialNotes] = useState(() => {
    return selectedTx?.notes || "";
  });

  // Transactions must belong to an account — guide the user there instead of
  // failing silently server-side when they have none yet. (Placed after all
  // hooks so the hook order stays stable.)
  if (accounts.length === 0) {
    return (
      <div className="flex-1 flex flex-col items-center justify-center text-center p-6 gap-4">
        <div className="w-14 h-14 bg-primary/10 rounded-full flex items-center justify-center">
          <Wallet className="w-7 h-7 text-primary" />
        </div>
        <div>
          <p className="font-medium mb-1">Create an account first</p>
          <p className="text-sm text-muted-foreground max-w-[280px]">
            Transactions are recorded against an account. Add your first account to start logging
            expenses.
          </p>
        </div>
        <Button
          onClick={() => {
            onClose();
            router.push("/dashboard/accounts");
          }}
          className="bg-primary text-primary-foreground cursor-pointer"
        >
          <Wallet size={16} className="mr-2" /> Go to Accounts
        </Button>
      </div>
    );
  }

  const isExistingTx = Boolean(selectedTx?.id);
  const canSplit = Boolean(
    isExistingTx && !selectedTx.isTransfer && !selectedTx.isIou && !selectedTx.isIncome && onSplitToIou
  );
  const canMakePreset = Boolean(
    isExistingTx && !selectedTx.isTransfer && !selectedTx.isIou && onMakePreset
  );
  const hasEditTools = canSplit || canMakePreset;
  const actionWrapClass = hasEditTools
    ? "w-full sm:w-auto sm:ml-auto sm:justify-end"
    : isExistingTx
      ? "ml-auto justify-end"
      : "w-full min-[360px]:w-auto min-[360px]:ml-auto min-[360px]:justify-end";
  const primaryBtnWidthClass = hasEditTools
    ? "flex-1 sm:flex-initial"
    : isExistingTx
      ? ""
      : "flex-1 min-[360px]:flex-initial";

  return (
    <form
      action={async (formData) => {
        if (isSubmittingRef.current) return;
        isSubmittingRef.current = true;
        setIsSubmitting(true);

        const datePart = (formData.get('datePart') as string) || initialDate;
        const timePart = (formData.get('timePart') as string) || initialTime;
        // Send a timezone-aware instant so the server stores the same moment
        // the user picked, instead of re-interpreting it in the server's zone.
        formData.set('date', new Date(`${datePart}T${timePart}`).toISOString());

        if (selectedTx) {
          if (selectedTx.id) formData.append('id', selectedTx.id as string);
          if (selectedTx.recurringId) formData.append('recurringId', selectedTx.recurringId as string);
          if (selectedTx.transferGroupId) formData.append('transferGroupId', selectedTx.transferGroupId as string);
        }

        try {
          if (txType === 'transfer') {
            await createTransfer(formData);
          } else {
            await saveTransaction(formData);
          }
          router.refresh();
          onSuccess?.();
          onClose();
        } catch (err: unknown) {
          console.error("Failed to save transaction:", err);
          toast.error(err instanceof Error ? err.message : "Could not save the transaction. Please try again.");
          isSubmittingRef.current = false;
          setIsSubmitting(false);
        }
      }}
      className="flex flex-col flex-1 min-h-0"
    >
      <div className="flex-1 overflow-y-auto px-4 py-4 sm:p-6 pb-3 space-y-4 min-h-0">
        {!isExistingTx && (showQuickAdd || pinnedPresets.length > 0) && (
          <div className="max-sm:sticky max-sm:-top-4 max-sm:z-20 max-sm:bg-background max-sm:-mx-4 max-sm:px-4 max-sm:pt-2 max-sm:pb-3 max-sm:border-b max-sm:border-border/60 space-y-2.5">
            {showQuickAdd && (
              <QuickAddBar
                variant="sheet"
                autoFocus
                accounts={accounts}
                categories={categories}
                onSaved={(_ids, keepOpen) => {
                  onSuccess?.();
                  if (!keepOpen) onClose();
                }}
              />
            )}
            {pinnedPresets.length > 0 && (
              <div data-testid="sheet-pinned-presets" className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <span className="inline-flex items-center gap-1 text-[11px] font-medium text-muted-foreground">
                    <Zap size={11} className="text-primary" aria-hidden="true" />
                    One-Tap Presets
                  </span>
                  <Link
                    href="/dashboard/transactions?tab=presets"
                    onClick={onClose}
                    className="text-[11px] text-muted-foreground hover:text-foreground transition-colors"
                  >
                    Manage
                  </Link>
                </div>
                <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5 hide-scrollbar">
                  {pinnedPresets.map((preset) => {
                    const accentColor = getPresetColor(preset);
                    const inCooldown = Boolean(cooldownUntilMap[preset.id]);
                    const LucideIcon =
                      preset.icon && !isEmojiIcon(preset.icon)
                        ? transactionIconMap[preset.icon]
                        : preset.category?.icon && transactionIconMap[preset.category.icon]
                          ? transactionIconMap[preset.category.icon]
                          : null;

                    return (
                      <button
                        key={preset.id}
                        type="button"
                        disabled={inCooldown}
                        data-testid={`sheet-preset-chip-${preset.id}`}
                        onClick={async () => {
                          await triggerLogPreset(preset);
                          onSuccess?.();
                          onClose();
                        }}
                        className={cn(
                          "inline-flex items-center gap-1.5 shrink-0 rounded-full border px-2.5 py-1.5 text-xs font-medium transition-colors cursor-pointer",
                          inCooldown
                            ? "border-emerald-500/60 bg-emerald-500/10 text-emerald-500 cursor-default"
                            : "border-border bg-card/80 hover:border-primary/40 hover:bg-accent/60 text-foreground"
                        )}
                      >
                        <span
                          className="w-4 h-4 rounded-full flex items-center justify-center shrink-0 text-[11px]"
                          style={{
                            backgroundColor: inCooldown ? undefined : `${accentColor}20`,
                            color: inCooldown ? undefined : accentColor,
                          }}
                        >
                          {inCooldown ? (
                            <Check size={11} strokeWidth={2.5} />
                          ) : isEmojiIcon(preset.icon) ? (
                            <span aria-hidden="true">{preset.icon}</span>
                          ) : LucideIcon ? (
                            <LucideIcon size={11} aria-hidden="true" />
                          ) : (
                            <Zap size={11} aria-hidden="true" />
                          )}
                        </span>
                        <span className="truncate max-w-[110px]">{preset.label}</span>
                        <span className="text-[11px] text-muted-foreground tabular-nums">
                          <Money cents={preset.amountMinor} currency={preset.currency} disablePeek />
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        )}

        <div className="space-y-1.5">
          <label className="block text-sm font-medium">Type</label>
          <Select name="type" value={txType} onValueChange={(val) => handleTypeChange(val as string)}>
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
        
        <div className="space-y-1.5">
          <label className="block text-sm font-medium">Amount</label>
          <CurrencyInput 
            name="amount" 
            defaultValue={initialAmount} 
            autoFocus={!isExistingTx}
            required 
            placeholder="0.00"
            className={FIELD_CLASS}
          />
        </div>

        <div className="grid grid-cols-1 min-[320px]:grid-cols-2 gap-3 sm:gap-4">
          <div className="space-y-1.5 min-w-0">
            <label className="block text-sm font-medium">Date</label>
            <Input 
              name="datePart" 
              type="date" 
              defaultValue={initialDate} 
              required 
              className={`${FIELD_CLASS} cursor-pointer dark:[color-scheme:dark] [&::-webkit-calendar-picker-indicator]:cursor-pointer [&::-webkit-calendar-picker-indicator]:opacity-70 hover:[&::-webkit-calendar-picker-indicator]:opacity-100`} 
              onClick={(e) => 'showPicker' in e.currentTarget && (e.currentTarget as any).showPicker()} 
            />
          </div>
          <div className="space-y-1.5 min-w-0">
            <label className="block text-sm font-medium">Time</label>
            <Input 
              name="timePart" 
              type="time" 
              defaultValue={initialTime} 
              required 
              className={`${FIELD_CLASS} cursor-pointer dark:[color-scheme:dark] [&::-webkit-calendar-picker-indicator]:cursor-pointer [&::-webkit-calendar-picker-indicator]:opacity-70 hover:[&::-webkit-calendar-picker-indicator]:opacity-100`} 
              onClick={(e) => 'showPicker' in e.currentTarget && (e.currentTarget as any).showPicker()} 
            />
          </div>
        </div>
        
        {txType === 'transfer' ? (
          <>
            <div className="grid grid-cols-1 min-[320px]:grid-cols-2 gap-3 sm:gap-4">
              <div className="space-y-1.5 min-w-0">
                <label className="block text-sm font-medium">From</label>
                <Select name="sourceAccountId" defaultValue={defaultSourceAccountId} required>
                  <SelectTrigger className="w-full"><SelectValue placeholder="Account">{(val: any) => !val ? 'Account' : accounts.find(a => a.id === val)?.name || val}</SelectValue></SelectTrigger>
                  <SelectContent>{accounts.map(a => <SelectItem key={a.id} value={a.id} label={a.name}>{a.name}</SelectItem>)}</SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5 min-w-0">
                <label className="block text-sm font-medium">To</label>
                <Select name="destinationAccountId" defaultValue={defaultDestAccountId} required>
                  <SelectTrigger className="w-full"><SelectValue placeholder="Account">{(val: any) => !val ? 'Account' : accounts.find(a => a.id === val)?.name || val}</SelectValue></SelectTrigger>
                  <SelectContent>{accounts.map(a => <SelectItem key={a.id} value={a.id} label={a.name}>{a.name}</SelectItem>)}</SelectContent>
                </Select>
              </div>
            </div>

            <div className="space-y-1.5">
              <label className="block text-sm font-medium">Category</label>
              <Select name="categoryId" value={activeCategoryId} onValueChange={(val) => setCategoryId(val as string)} required>
                <SelectTrigger className="w-full">
                  <SelectValue placeholder="Category">{(val: any) => !val ? 'Category' : filteredCategories.find(c => c.id === val)?.name || categories.find(c => c.id === val)?.name || val}</SelectValue>
                </SelectTrigger>
                <SelectContent>{filteredCategories.map(c => <SelectItem key={c.id} value={c.id} label={c.name}>{c.name}</SelectItem>)}</SelectContent>
              </Select>
            </div>
          </>
        ) : (
          <>
            <div className="space-y-1.5">
              <label className="block text-sm font-medium">{txType === 'income' ? 'Source / Payer' : 'Merchant / Payee'}</label>
              <Input 
                name="merchant" 
                defaultValue={initialMerchant} 
                placeholder={txType === 'income' ? 'e.g. Salary, Client (optional)' : 'e.g. Starbucks (optional)'}
                className={FIELD_CLASS}
              />
            </div>
            
            <div className="grid grid-cols-1 min-[320px]:grid-cols-2 gap-3 sm:gap-4">
              <div className="space-y-1.5 min-w-0">
                <label className="block text-sm font-medium">Account</label>
                <Select name="accountId" defaultValue={selectedTx?.accountId || accounts[0]?.id} required>
                  <SelectTrigger className="w-full"><SelectValue placeholder="Account">{(val: any) => !val ? 'Account' : accounts.find(a => a.id === val)?.name || val}</SelectValue></SelectTrigger>
                  <SelectContent>{accounts.map(a => <SelectItem key={a.id} value={a.id} label={a.name}>{a.name}</SelectItem>)}</SelectContent>
                </Select>
              </div>
              
              <div className="space-y-1.5 min-w-0">
                <label className="block text-sm font-medium">Category</label>
                <div className="flex items-center gap-1.5">
                  <Select name="categoryId" value={activeCategoryId} onValueChange={(val) => setCategoryId(val as string)} required>
                    <SelectTrigger className="w-full min-w-0">
                      <SelectValue placeholder="Category">{(val: any) => !val ? 'Category' : filteredCategories.find(c => c.id === val)?.name || categories.find(c => c.id === val)?.name || val}</SelectValue>
                    </SelectTrigger>
                    <SelectContent>{filteredCategories.map(c => <SelectItem key={c.id} value={c.id} label={c.name}>{c.name}</SelectItem>)}</SelectContent>
                  </Select>
                  <Button
                    type="button"
                    variant="outline"
                    size="icon"
                    onClick={handleAutoCategorize}
                    disabled={aiLoading}
                    title="Auto-categorize with AI"
                    aria-label="Auto-categorize with AI"
                    className="size-10 shrink-0 rounded-xl border-border/80 bg-background/80 text-primary hover:text-primary hover:bg-primary/10 dark:bg-card/60"
                  >
                    {aiLoading ? <Loader2 className="size-3.5 animate-spin" /> : <Sparkles className="size-3.5" />}
                  </Button>
                </div>
              </div>
            </div>
          </>
        )}
        
        <div className="space-y-1.5">
          <label className="block text-sm font-medium">Notes (Optional)</label>
          <Input 
            name="notes" 
            defaultValue={initialNotes} 
            placeholder="Add a note..."
            className={FIELD_CLASS}
          />
        </div>
      </div>

      <div
        className={cn(
          "shrink-0 border-t border-border bg-background px-4 sm:px-6 py-3 sm:py-4 pb-[calc(0.75rem+env(safe-area-inset-bottom))] flex justify-between gap-2.5 sm:gap-3",
          hasEditTools
            ? "flex-col sm:flex-row sm:items-center"
            : isExistingTx
              ? "flex-row items-center"
              : "flex-col min-[360px]:flex-row min-[360px]:items-center"
        )}
      >
        {isExistingTx ? (
          <div className="flex items-center justify-between sm:justify-start gap-2">
            <Button
              type="button"
              variant="ghost"
              size="icon"
              aria-label="Delete transaction"
              title="Delete transaction"
              className="min-h-[44px] min-w-[44px] sm:min-h-0 sm:min-w-0 sm:size-9 text-destructive hover:text-destructive hover:bg-destructive/10 cursor-pointer shrink-0"
              onClick={onOpenDelete}
            >
              <Trash size={18} />
            </Button>
            {hasEditTools && (
              <div className="flex items-center gap-1.5">
                {canSplit && onSplitToIou && (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => {
                      onClose();
                      onSplitToIou(selectedTx);
                    }}
                    className="h-9 sm:h-8 gap-1.5 whitespace-nowrap cursor-pointer"
                  >
                    <Users size={14} className="text-primary" />
                    Split
                  </Button>
                )}
                {canMakePreset && onMakePreset && (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => {
                      onClose();
                      onMakePreset(selectedTx);
                    }}
                    className="h-9 sm:h-8 gap-1.5 whitespace-nowrap cursor-pointer"
                  >
                    <Zap size={14} className="text-primary" />
                    Make Preset
                  </Button>
                )}
              </div>
            )}
          </div>
        ) : (
          <div className="flex items-center gap-2">
            {onOpenScan && (
              <Button
                type="button"
                variant="outline"
                size="icon"
                onClick={onOpenScan}
                disabled={isSubmitting}
                title="Scan Bill"
                aria-label="Scan Bill"
                className="min-h-[44px] min-w-[44px] sm:min-h-0 sm:min-w-0 sm:size-9 cursor-pointer shrink-0"
              >
                <ScanLine size={16} />
              </Button>
            )}
            <Button
              type="button"
              variant={showQuickAdd ? "secondary" : "outline"}
              size="icon"
              onClick={() => setShowQuickAdd((prev) => !prev)}
              disabled={isSubmitting}
              title="Quick Add"
              aria-label="Toggle quick add"
              aria-pressed={showQuickAdd}
              className="min-h-[44px] min-w-[44px] sm:min-h-0 sm:min-w-0 sm:size-9 cursor-pointer shrink-0"
            >
              <span aria-hidden="true">⚡</span>
            </Button>
          </div>
        )}
        <div className={cn("flex items-center gap-2 sm:gap-2.5", actionWrapClass)}>
          <Button
            type="button"
            variant="outline"
            onClick={onClose}
            disabled={isSubmitting}
            className={cn(
              "min-h-[44px] sm:min-h-0 sm:h-9 cursor-pointer whitespace-nowrap",
              primaryBtnWidthClass
            )}
          >
            Cancel
          </Button>
          <Button
            type="submit"
            disabled={isSubmitting}
            className={cn(
              "min-h-[44px] sm:min-h-0 sm:h-9 bg-primary text-primary-foreground shadow-lg shadow-primary/25 cursor-pointer whitespace-nowrap px-4",
              primaryBtnWidthClass
            )}
          >
            {isSubmitting ? (
              <span className="flex items-center gap-1.5">
                <Loader2 className="size-4 animate-spin" />
                Saving...
              </span>
            ) : (
              isExistingTx ? 'Save' : 'Add Transaction'
            )}
          </Button>
        </div>
      </div>
    </form>
  );
}
