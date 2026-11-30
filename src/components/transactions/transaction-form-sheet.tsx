"use client";

import React, { useState, useMemo, useRef } from "react";
import { useRouter } from "next/navigation";
import { Trash, Sparkles, Loader2, Wallet, ScanLine, Users, Zap } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { CurrencyInput } from "@/components/ui/currency-input";
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetDescription } from "@/components/ui/sheet";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { saveTransaction, deleteTransaction, createTransfer } from "@/app/dashboard/actions";
import { autoCategorize } from "@/app/dashboard/actions/ai-actions";
import { usePreferences } from "@/components/providers/preferences-provider";
import { ConfirmDialog } from "@/components/modals/confirm-dialog";
import { filterCategoriesByType, resolveCategoryIdForType } from "@/lib/transaction-utils";

const FIELD_CLASS =
  "h-10 rounded-xl border-border/80 bg-background/80 px-3.5 text-sm shadow-2xs dark:bg-card/60";

interface TransactionFormSheetProps {
  open: boolean;
  onClose: () => void;
  selectedTx: any | null;
  accounts: any[];
  categories: any[];
  txType: string;
  onTxTypeChange: (val: string) => void;
  getLocalDateString: (dateInput?: string | Date | null) => string;
  getLocalTimeString: (dateInput?: string | Date | null) => string;
  allTransactions?: any[];
  onOpenScan?: () => void;
  onMakePreset?: (tx: any) => void;
  onSplitToIou?: (tx: any) => void;
}

export function TransactionFormSheet({
  open,
  onClose,
  selectedTx,
  accounts,
  categories,
  txType,
  onTxTypeChange,
  getLocalDateString,
  getLocalTimeString,
  allTransactions = [],
  onOpenScan,
  onMakePreset,
  onSplitToIou,
}: TransactionFormSheetProps) {
  const [isDeleteTxOpen, setIsDeleteTxOpen] = useState(false);

  return (
    <Sheet open={open} onOpenChange={(isOpen) => !isOpen && onClose()}>
      <SheetContent variant="modal" className="bg-background border-l border-border sm:max-w-md w-full p-0 flex flex-col h-full overflow-hidden">
        <div className="p-6 border-b border-border">
          <SheetHeader className="p-0 pr-8">
            <SheetTitle>{selectedTx ? 'Edit Transaction' : 'Add Transaction'}</SheetTitle>
            <SheetDescription>
              {selectedTx ? 'Update the details of this transaction.' : 'Enter the details of your new transaction.'}
            </SheetDescription>
          </SheetHeader>
        </div>
        
        {open && (
          <TransactionFormContent
            key={selectedTx?.id || "new-tx"}
            selectedTx={selectedTx}
            accounts={accounts}
            categories={categories}
            txType={txType}
            onTxTypeChange={onTxTypeChange}
            onClose={onClose}
            onOpenDelete={() => setIsDeleteTxOpen(true)}
            getLocalDateString={getLocalDateString}
            getLocalTimeString={getLocalTimeString}
            allTransactions={allTransactions}
            onOpenScan={onOpenScan}
            onMakePreset={onMakePreset}
            onSplitToIou={onSplitToIou}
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
            setIsDeleteTxOpen(false);
            onClose();
          }
        }}
      />
    </Sheet>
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
}) {
  const { currencySymbol } = usePreferences();
  const router = useRouter();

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
          if (selectedTx.transferGroupId) formData.append('transferGroupId', selectedTx.transferGroupId as string);
        }

        try {
          if (txType === 'transfer') {
            await createTransfer(formData);
          } else {
            await saveTransaction(formData);
          }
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
      <div className="flex-1 overflow-y-auto p-6 pb-3 space-y-4 min-h-0">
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
            required 
            placeholder="0.00"
            className={FIELD_CLASS}
          />
        </div>

        <div className="grid grid-cols-2 gap-4">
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
            <div className="grid grid-cols-2 gap-4">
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
            
            <div className="grid grid-cols-2 gap-4">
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

      <div className="shrink-0 border-t border-border bg-background px-6 py-4 pb-[calc(1rem+env(safe-area-inset-bottom))] flex items-center justify-between gap-3">
        {selectedTx && (
          <Button
            type="button"
            variant="ghost"
            className="text-destructive hover:text-destructive hover:bg-destructive/10 cursor-pointer"
            onClick={onOpenDelete}
          >
            <Trash size={18} />
          </Button>
        )}
        <div className="flex items-center gap-3 ml-auto">
          {selectedTx && !selectedTx.isTransfer && !selectedTx.isIou && !selectedTx.isIncome && onSplitToIou && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => {
                onClose();
                onSplitToIou(selectedTx);
              }}
              className="gap-1.5 cursor-pointer"
            >
              <Users size={14} className="text-primary" />
              Split
            </Button>
          )}
          {selectedTx && !selectedTx.isTransfer && !selectedTx.isIou && onMakePreset && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => {
                onClose();
                onMakePreset(selectedTx);
              }}
              className="gap-1.5 cursor-pointer"
            >
              <Zap size={14} className="text-primary" />
              Make Preset
            </Button>
          )}
          {!selectedTx && onOpenScan && (
            <Button
              type="button"
              variant="outline"
              size="icon"
              onClick={onOpenScan}
              disabled={isSubmitting}
              title="Scan Bill"
              aria-label="Scan Bill"
              className="cursor-pointer"
            >
              <ScanLine size={16} />
            </Button>
          )}
          <Button type="button" variant="outline" onClick={onClose} disabled={isSubmitting} className="cursor-pointer">Cancel</Button>
          <Button type="submit" disabled={isSubmitting} className="bg-primary text-primary-foreground shadow-lg shadow-primary/25 cursor-pointer">
            {isSubmitting ? (
              <span className="flex items-center gap-1.5">
                <Loader2 className="size-4 animate-spin" />
                Saving...
              </span>
            ) : (
              selectedTx ? 'Save Changes' : 'Add Transaction'
            )}
          </Button>
        </div>
      </div>
    </form>
  );
}
