"use client";

import React, { useState, useMemo, useRef } from "react";
import { Trash, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { CurrencyInput } from "@/components/ui/currency-input";
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetDescription } from "@/components/ui/sheet";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { saveRecurringTransaction, deleteRecurringTransaction } from "@/app/(workspace)/dashboard/import-actions";
import { dateOnlyToLocalNoonISO } from "@/lib/financial";
import { usePreferences } from "@/components/providers/preferences-provider";
import { ConfirmDialog } from "@/components/modals/confirm-dialog";
import { toast } from "sonner";
import { filterCategoriesByType, resolveCategoryIdForType } from "@/lib/transaction-utils";

const FIELD_CLASS =
  "h-10 rounded-xl border-border/80 bg-background/80 px-3.5 text-sm shadow-2xs dark:bg-card/60";

interface RecurringTransactionSheetProps {
  open: boolean;
  onClose: () => void;
  selectedRecur: any | null;
  accounts: any[];
  categories: any[];
  recurType: string;
  onRecurTypeChange: (val: string) => void;
  getLocalDateString: (dateInput?: string | Date | null) => string;
}

export function RecurringTransactionSheet({
  open,
  onClose,
  selectedRecur,
  accounts,
  categories,
  recurType,
  onRecurTypeChange,
  getLocalDateString,
}: RecurringTransactionSheetProps) {
  const [isDeleteRecurOpen, setIsDeleteRecurOpen] = useState(false);

  return (
    <Sheet open={open} onOpenChange={(isOpen) => !isOpen && onClose()}>
      <SheetContent variant="modal" className="bg-background border-l border-border sm:max-w-md w-full p-0 flex flex-col h-full overflow-hidden">
        <div className="p-6 border-b border-border">
          <SheetHeader className="p-0 pr-8">
            <SheetTitle>{selectedRecur ? 'Edit Recurring' : 'Add Recurring'}</SheetTitle>
            <SheetDescription>
              {selectedRecur ? 'Update this automated transaction rule.' : 'Schedule a recurring transaction.'}
            </SheetDescription>
          </SheetHeader>
        </div>
        
        {open && (
          <RecurringTransactionFormContent
            key={selectedRecur?.id || "new-recur"}
            selectedRecur={selectedRecur}
            accounts={accounts}
            categories={categories}
            recurType={recurType}
            onRecurTypeChange={onRecurTypeChange}
            onClose={onClose}
            onOpenDelete={() => setIsDeleteRecurOpen(true)}
            getLocalDateString={getLocalDateString}
          />
        )}
      </SheetContent>

      <ConfirmDialog
        open={isDeleteRecurOpen}
        onOpenChange={setIsDeleteRecurOpen}
        title="Delete Recurring Transaction"
        description="Are you sure you want to delete this recurring transaction? Future scheduled executions will be cancelled."
        confirmLabel="Delete"
        variant="destructive"
        onConfirm={async () => {
          if (selectedRecur?.id) {
            await deleteRecurringTransaction(selectedRecur.id);
            setIsDeleteRecurOpen(false);
            onClose();
          }
        }}
      />
    </Sheet>
  );
}

function RecurringTransactionFormContent({
  selectedRecur,
  accounts,
  categories,
  recurType,
  onRecurTypeChange,
  onClose,
  onOpenDelete,
  getLocalDateString,
}: {
  selectedRecur: any | null;
  accounts: any[];
  categories: any[];
  recurType: string;
  onRecurTypeChange: (val: string) => void;
  onClose: () => void;
  onOpenDelete: () => void;
  getLocalDateString: (dateInput?: string | Date | null) => string;
}) {
  const { currencySymbol } = usePreferences();

  const initialAmount = useMemo(() => {
    return selectedRecur ? (selectedRecur.amount / 100).toFixed(2) : "";
  }, [selectedRecur]);

  const initialMerchant = useMemo(() => {
    return selectedRecur?.merchant || "";
  }, [selectedRecur]);

  const initialNextDate = useMemo(() => {
    return selectedRecur?.nextDate ? getLocalDateString(selectedRecur.nextDate) : getLocalDateString();
  }, [selectedRecur, getLocalDateString]);

  const initialStartDate = useMemo(() => {
    return selectedRecur?.startDate ? getLocalDateString(selectedRecur.startDate) : getLocalDateString();
  }, [selectedRecur, getLocalDateString]);

  const initialEndDate = useMemo(() => {
    return selectedRecur?.endDate ? getLocalDateString(selectedRecur.endDate) : "";
  }, [selectedRecur, getLocalDateString]);

  const initialNotes = useMemo(() => {
    return selectedRecur?.notes || "";
  }, [selectedRecur]);

  const filteredCategories = useMemo(
    () => filterCategoriesByType(categories, recurType),
    [categories, recurType]
  );
  const [categoryId, setCategoryId] = useState<string | undefined>(() =>
    resolveCategoryIdForType(categories, recurType, selectedRecur?.categoryId)
  );
  const activeCategoryId = useMemo(
    () => resolveCategoryIdForType(categories, recurType, categoryId),
    [categories, recurType, categoryId]
  );
  const isSubmittingRef = useRef(false);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const handleTypeChange = (nextType: string) => {
    onRecurTypeChange(nextType);
    setCategoryId((prev) => resolveCategoryIdForType(categories, nextType, prev));
  };

  return (
    <form 
      action={async (formData) => {
        if (isSubmittingRef.current) return;
        isSubmittingRef.current = true;
        setIsSubmitting(true);
        try {
          const data = {
            id: selectedRecur?.id,
            type: recurType,
            amount: formData.get('amount'),
            merchant: formData.get('merchant'),
            accountId: formData.get('accountId'),
            categoryId: formData.get('categoryId'),
            frequency: formData.get('frequency'),
            startDate: dateOnlyToLocalNoonISO(formData.get('startDate') as string),
            endDate: formData.get('endDate') ? dateOnlyToLocalNoonISO(formData.get('endDate') as string) : null,
            nextDate: dateOnlyToLocalNoonISO(formData.get('nextDate') as string),
            notes: formData.get('notes'),
            status: formData.get('status')
          };
          await saveRecurringTransaction(data);
          toast.success("Recurring transaction saved");
          onClose();
        } catch (err: unknown) {
          console.error("Failed to save recurring:", err);
          toast.error(err instanceof Error ? err.message : "Failed to save recurring transaction");
          isSubmittingRef.current = false;
          setIsSubmitting(false);
        }
      }} 
      className="flex flex-col flex-1 min-h-0"
    >
      <div className="flex-1 overflow-y-auto p-6 pb-3 space-y-4 min-h-0">
        <div className="space-y-1.5">
          <label className="block text-sm font-medium">Type</label>
          <Select name="type" value={recurType} onValueChange={(val) => handleTypeChange(val as string)}>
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
        
        <div className="space-y-1.5">
          <label className="block text-sm font-medium">Amount</label>
          <CurrencyInput name="amount" defaultValue={initialAmount} required placeholder="0.00" className={FIELD_CLASS} />
        </div>

        <div className="space-y-1.5">
          <label className="block text-sm font-medium">{recurType === 'income' ? 'Source' : 'Merchant'}</label>
          <Input name="merchant" defaultValue={initialMerchant} placeholder={recurType === 'income' ? 'e.g. Salary (optional)' : 'e.g. Netflix (optional)'} className={FIELD_CLASS} />
        </div>
        
        <div className="grid grid-cols-2 gap-4">
          <div className="space-y-1.5 min-w-0">
            <label className="block text-sm font-medium">Account</label>
            <Select name="accountId" defaultValue={selectedRecur?.accountId || accounts[0]?.id} required>
              <SelectTrigger className="w-full"><SelectValue placeholder="Account">{(val: any) => !val ? 'Account' : accounts.find(a => a.id === val)?.name || val}</SelectValue></SelectTrigger>
              <SelectContent>{accounts.map(a => <SelectItem key={a.id} value={a.id} label={a.name}>{a.name}</SelectItem>)}</SelectContent>
            </Select>
          </div>
          
          <div className="space-y-1.5 min-w-0">
            <label className="block text-sm font-medium">Category</label>
            <Select name="categoryId" value={activeCategoryId} onValueChange={(val) => setCategoryId(val as string)} required>
              <SelectTrigger className="w-full"><SelectValue placeholder="Category">{(val: any) => !val ? 'Category' : filteredCategories.find(c => c.id === val)?.name || categories.find(c => c.id === val)?.name || val}</SelectValue></SelectTrigger>
              <SelectContent>{filteredCategories.map(c => <SelectItem key={c.id} value={c.id} label={c.name}>{c.name}</SelectItem>)}</SelectContent>
            </Select>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-4">
          <div className="space-y-1.5 min-w-0">
            <label className="block text-sm font-medium">Frequency</label>
            <Select name="frequency" defaultValue={selectedRecur?.frequency || 'monthly'} required>
              <SelectTrigger className="w-full"><SelectValue placeholder="Freq">{(val: any) => val === 'daily' ? 'Daily' : val === 'weekly' ? 'Weekly' : val === 'monthly' ? 'Monthly' : val === 'yearly' ? 'Yearly' : 'Freq'}</SelectValue></SelectTrigger>
              <SelectContent>
                <SelectItem value="daily" label="Daily">Daily</SelectItem>
                <SelectItem value="weekly" label="Weekly">Weekly</SelectItem>
                <SelectItem value="monthly" label="Monthly">Monthly</SelectItem>
                <SelectItem value="yearly" label="Yearly">Yearly</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1.5 min-w-0">
            <label className="block text-sm font-medium">Status</label>
            <Select name="status" defaultValue={selectedRecur?.status || 'active'} required>
              <SelectTrigger className="w-full"><SelectValue placeholder="Status">{(val: any) => val === 'active' ? 'Active' : val === 'paused' ? 'Paused' : 'Status'}</SelectValue></SelectTrigger>
              <SelectContent>
                <SelectItem value="active" label="Active">Active</SelectItem>
                <SelectItem value="paused" label="Paused">Paused</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </div>

        <div className="space-y-1.5">
          <label className="block text-sm font-medium">First / Next Scheduled Date</label>
          <Input 
            name="nextDate" 
            type="date" 
            defaultValue={initialNextDate} 
            required 
            className={`${FIELD_CLASS} cursor-pointer dark:[color-scheme:dark] [&::-webkit-calendar-picker-indicator]:cursor-pointer [&::-webkit-calendar-picker-indicator]:opacity-70 hover:[&::-webkit-calendar-picker-indicator]:opacity-100`} 
            onClick={(e) => 'showPicker' in e.currentTarget && (e.currentTarget as any).showPicker()} 
          />
        </div>

        <div className="grid grid-cols-2 gap-4">
          <div className="space-y-1.5 min-w-0">
            <label className="block text-sm font-medium">Start Date</label>
            <Input 
              name="startDate" 
              type="date" 
              defaultValue={initialStartDate} 
              required 
              className={`${FIELD_CLASS} cursor-pointer dark:[color-scheme:dark] [&::-webkit-calendar-picker-indicator]:cursor-pointer [&::-webkit-calendar-picker-indicator]:opacity-70 hover:[&::-webkit-calendar-picker-indicator]:opacity-100`} 
              onClick={(e) => 'showPicker' in e.currentTarget && (e.currentTarget as any).showPicker()} 
            />
          </div>
          <div className="space-y-1.5 min-w-0">
            <label className="block text-sm font-medium">End Date (Opt)</label>
            <Input 
              name="endDate" 
              type="date" 
              defaultValue={initialEndDate} 
              className={`${FIELD_CLASS} cursor-pointer dark:[color-scheme:dark] [&::-webkit-calendar-picker-indicator]:cursor-pointer [&::-webkit-calendar-picker-indicator]:opacity-70 hover:[&::-webkit-calendar-picker-indicator]:opacity-100`} 
              onClick={(e) => 'showPicker' in e.currentTarget && (e.currentTarget as any).showPicker()} 
            />
          </div>
        </div>
        
        <div className="space-y-1.5">
          <label className="block text-sm font-medium">Notes</label>
          <Input name="notes" defaultValue={initialNotes} placeholder="Add a note..." className={FIELD_CLASS} />
        </div>
      </div>

      <div className="shrink-0 border-t border-border bg-background px-6 py-4 pb-[calc(1rem+env(safe-area-inset-bottom))] flex items-center justify-between gap-3">
        {selectedRecur && (
          <Button
            type="button"
            variant="ghost"
            className="text-destructive hover:text-destructive hover:bg-destructive/10 cursor-pointer"
            onClick={onOpenDelete}
          >
            <Trash size={18} />
          </Button>
        )}
        <div className="flex gap-3 ml-auto">
          <Button type="button" variant="outline" onClick={onClose} disabled={isSubmitting} className="cursor-pointer">Cancel</Button>
          <Button type="submit" disabled={isSubmitting} className="bg-primary text-primary-foreground shadow-lg shadow-primary/25 cursor-pointer">
            {isSubmitting ? (
              <span className="flex items-center gap-1.5">
                <Loader2 className="size-4 animate-spin" />
                Saving...
              </span>
            ) : (
              selectedRecur ? 'Save Changes' : 'Save Recurring'
            )}
          </Button>
        </div>
      </div>
    </form>
  );
}
