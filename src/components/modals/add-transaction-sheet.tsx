"use client";

import React, { useState, useTransition, useRef } from "react";
import { useRouter } from "next/navigation";
import { Wallet, ScanLine } from "lucide-react";
import { toast } from "sonner";
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetDescription } from "@/components/ui/sheet";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Input } from "@/components/ui/input";
import { CurrencyInput } from "@/components/ui/currency-input";
import { Button } from "@/components/ui/button";
import { saveTransaction, createTransfer } from "@/app/dashboard/actions";
import { usePreferences } from "@/components/providers/preferences-provider";
import { ScanReceiptDialog } from "@/components/transactions/scan-receipt-dialog";

interface AddTransactionSheetProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  accounts: any[];
  categories: any[];
  onSuccess?: () => void;
}

export function AddTransactionSheet({
  open,
  onOpenChange,
  accounts = [],
  categories = [],
  onSuccess
}: AddTransactionSheetProps) {
  const router = useRouter();
  const { currencySymbol } = usePreferences();
  const [isPending, startTransition] = useTransition();
  const isSubmittingRef = useRef(false);
  const [txType, setTxType] = useState<string>("expense");
  const [isScanOpen, setIsScanOpen] = useState(false);

  const getLocalDateString = (d = new Date()) => {
    const pad = (n: number) => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  };

  const getLocalTimeString = (d = new Date()) => {
    const pad = (n: number) => String(n).padStart(2, '0');
    return `${pad(d.getHours())}:${pad(d.getMinutes())}`;
  };

  const handleClose = () => {
    onOpenChange(false);
    setTxType("expense");
  };

  const handleOpenScan = () => {
    handleClose();
    setIsScanOpen(true);
  };

  return (
    <>
    <Sheet open={open} onOpenChange={(val) => !val && handleClose()}>
      <SheetContent variant="modal" className="bg-background border-l border-border sm:max-w-md w-full p-0 flex flex-col h-full overflow-hidden">
        <div className="p-6 border-b border-border">
          <SheetHeader>
            <SheetTitle>Add Transaction</SheetTitle>
            <SheetDescription>
              Record a new expense, income, or transfer between accounts.
            </SheetDescription>
          </SheetHeader>
        </div>

        {accounts.length === 0 ? (
          <div className="flex-1 flex flex-col items-center justify-center text-center p-6 gap-4">
            <div className="w-14 h-14 bg-primary/10 rounded-full flex items-center justify-center">
              <Wallet className="w-7 h-7 text-primary" />
            </div>
            <div>
              <p className="font-medium mb-1">Create an account first</p>
              <p className="text-sm text-muted-foreground max-w-[280px]">
                Transactions are recorded against an account. Add your first account to start
                logging expenses.
              </p>
            </div>
            <Button
              onClick={() => {
                handleClose();
                router.push("/dashboard/accounts");
              }}
              className="bg-primary text-primary-foreground cursor-pointer"
            >
              <Wallet size={16} className="mr-2" /> Go to Accounts
            </Button>
          </div>
        ) : (
        <form
          key={open ? "open" : "closed"}
          action={async (formData) => {
            if (isSubmittingRef.current || isPending) return;
            isSubmittingRef.current = true;
            startTransition(async () => {
              try {
                const datePart = (formData.get('datePart') as string) || getLocalDateString();
                const timePart = (formData.get('timePart') as string) || getLocalTimeString();
                formData.set('date', `${datePart}T${timePart}`);

                if (txType === 'transfer') {
                  await createTransfer(formData);
                } else {
                  await saveTransaction(formData);
                }
                router.refresh();
                if (onSuccess) onSuccess();
                handleClose();
              } catch (err) {
                console.error("Failed to save transaction:", err);
                toast.error("Could not save the transaction. Please try again.");
              } finally {
                isSubmittingRef.current = false;
              }
            });
          }}
          className="flex flex-col flex-1 min-h-0"
        >
          <div className="flex-1 overflow-y-auto p-6 pb-3 space-y-6 min-h-0">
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
              <CurrencyInput name="amount" required placeholder="0.00" />
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <label className="text-sm font-medium">Date</label>
                <Input 
                  name="datePart" 
                  type="date" 
                  defaultValue={getLocalDateString()} 
                  required 
                  className="cursor-pointer dark:[color-scheme:dark] [&::-webkit-calendar-picker-indicator]:cursor-pointer [&::-webkit-calendar-picker-indicator]:opacity-70 hover:[&::-webkit-calendar-picker-indicator]:opacity-100" 
                  onClick={(e) => 'showPicker' in e.currentTarget && (e.currentTarget as any).showPicker()} 
                />
              </div>
              <div className="space-y-2">
                <label className="text-sm font-medium">Time</label>
                <Input 
                  name="timePart" 
                  type="time" 
                  defaultValue={getLocalTimeString()} 
                  required 
                  className="cursor-pointer dark:[color-scheme:dark] [&::-webkit-calendar-picker-indicator]:cursor-pointer [&::-webkit-calendar-picker-indicator]:opacity-70 hover:[&::-webkit-calendar-picker-indicator]:opacity-100" 
                  onClick={(e) => 'showPicker' in e.currentTarget && (e.currentTarget as any).showPicker()} 
                />
              </div>
            </div>

            {txType === 'transfer' ? (
              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-2">
                  <label className="text-sm font-medium">From</label>
                  <Select name="sourceAccountId" required>
                    <SelectTrigger className="w-full">
                      <SelectValue placeholder="Account">
                        {(val: any) => !val ? 'Account' : accounts.find(a => a.id === val)?.name || val}
                      </SelectValue>
                    </SelectTrigger>
                    <SelectContent>
                      {accounts.map(a => <SelectItem key={a.id} value={a.id} label={a.name}>{a.name}</SelectItem>)}
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-2">
                  <label className="text-sm font-medium">To</label>
                  <Select name="destinationAccountId" required>
                    <SelectTrigger className="w-full">
                      <SelectValue placeholder="Account">
                        {(val: any) => !val ? 'Account' : accounts.find(a => a.id === val)?.name || val}
                      </SelectValue>
                    </SelectTrigger>
                    <SelectContent>
                      {accounts.map(a => <SelectItem key={a.id} value={a.id} label={a.name}>{a.name}</SelectItem>)}
                    </SelectContent>
                  </Select>
                </div>
              </div>
            ) : (
              <>
                <div className="space-y-2">
                  <label className="text-sm font-medium">{txType === 'income' ? 'Source / Payer' : 'Merchant / Payee'}</label>
                  <Input name="merchant" placeholder={txType === 'income' ? 'e.g. Salary, Client (optional)' : 'e.g. Starbucks, Amazon (optional)'} />
                </div>

                <div className="grid grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <label className="text-sm font-medium">Account</label>
                    <Select name="accountId" defaultValue={accounts[0]?.id} required>
                      <SelectTrigger className="w-full">
                        <SelectValue placeholder="Account">
                          {(val: any) => !val ? 'Account' : accounts.find(a => a.id === val)?.name || val}
                        </SelectValue>
                      </SelectTrigger>
                      <SelectContent>
                        {accounts.map(a => <SelectItem key={a.id} value={a.id} label={a.name}>{a.name}</SelectItem>)}
                      </SelectContent>
                    </Select>
                  </div>

                  <div className="space-y-2">
                    <label className="text-sm font-medium">Category</label>
                    <Select name="categoryId" defaultValue={categories[0]?.id} required>
                      <SelectTrigger className="w-full">
                        <SelectValue placeholder="Category">
                          {(val: any) => !val ? 'Category' : categories.find(c => c.id === val)?.name || val}
                        </SelectValue>
                      </SelectTrigger>
                      <SelectContent>
                        {categories.map(c => <SelectItem key={c.id} value={c.id} label={c.name}>{c.name}</SelectItem>)}
                      </SelectContent>
                    </Select>
                  </div>
                </div>
              </>
            )}

            <div className="space-y-2">
              <label className="text-sm font-medium">Notes (Optional)</label>
              <Input name="notes" placeholder="Add a note..." />
            </div>
          </div>
          </div>

          <div className="shrink-0 border-t border-border bg-background px-6 py-4 pb-[calc(1rem+env(safe-area-inset-bottom))] flex items-center justify-end gap-3">
            <Button
              type="button"
              variant="outline"
              size="icon"
              onClick={handleOpenScan}
              disabled={isPending}
              title="Scan Bill"
              aria-label="Scan Bill"
              className="cursor-pointer"
            >
              <ScanLine size={16} />
            </Button>
            <Button type="button" variant="outline" onClick={handleClose} disabled={isPending}>
              Cancel
            </Button>
            <Button type="submit" disabled={isPending} className="bg-primary text-primary-foreground shadow-lg shadow-primary/25">
              {isPending ? 'Saving...' : 'Add Transaction'}
            </Button>
          </div>
        </form>
        )}
      </SheetContent>
    </Sheet>

    <ScanReceiptDialog
      open={isScanOpen}
      onClose={() => setIsScanOpen(false)}
      accounts={accounts}
      categories={categories}
    />
    </>
  );
}
