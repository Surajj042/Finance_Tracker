"use client";

import React, { useState } from "react";
import { Trash } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetDescription } from "@/components/ui/sheet";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { saveTransaction, deleteTransaction, createTransfer } from "@/app/dashboard/actions";
import { usePreferences } from "@/components/providers/preferences-provider";
import { ConfirmDialog } from "@/components/modals/confirm-dialog";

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
}: TransactionFormSheetProps) {
  const { currencySymbol } = usePreferences();
  const [isDeleteTxOpen, setIsDeleteTxOpen] = useState(false);

  const partnerTx = selectedTx?.transferGroupId && allTransactions.length > 0
    ? allTransactions.find((t: any) => t.transferGroupId === selectedTx.transferGroupId && t.id !== selectedTx.id)
    : null;

  const defaultSourceAccountId = selectedTx?.isTransfer
    ? (selectedTx.amount < 0 ? selectedTx.accountId : partnerTx?.accountId || accounts[0]?.id)
    : accounts[0]?.id;

  const defaultDestAccountId = selectedTx?.isTransfer
    ? (selectedTx.amount > 0 ? selectedTx.accountId : partnerTx?.accountId || accounts[1]?.id || accounts[0]?.id)
    : accounts[1]?.id || accounts[0]?.id;

  return (
    <Sheet open={open} onOpenChange={(isOpen) => !isOpen && onClose()}>
      <SheetContent className="bg-background border-l border-border sm:max-w-md w-full p-0 flex flex-col h-full overflow-hidden">
        <div className="p-6 border-b border-border">
          <SheetHeader>
            <SheetTitle>{selectedTx ? 'Edit Transaction' : 'Add Transaction'}</SheetTitle>
            <SheetDescription>
              {selectedTx ? 'Update the details of this transaction.' : 'Enter the details of your new transaction.'}
            </SheetDescription>
          </SheetHeader>
        </div>
        
        <form 
          key={selectedTx?.id || "new"} 
          action={async (formData) => {
            const datePart = (formData.get('datePart') as string) || getLocalDateString();
            const timePart = (formData.get('timePart') as string) || getLocalTimeString();
            formData.set('date', `${datePart}T${timePart}`);

            if (selectedTx) {
              if (selectedTx.id) formData.append('id', selectedTx.id as string);
              if (selectedTx.transferGroupId) formData.append('transferGroupId', selectedTx.transferGroupId as string);
            }

            if (txType === 'transfer') {
              await createTransfer(formData);
            } else {
              await saveTransaction(formData);
            }
            onClose();
          }} 
          className="flex-1 overflow-y-auto p-6 space-y-6"
        >
          <div className="space-y-4">
            <div className="space-y-2">
              <label className="text-sm font-medium">Type</label>
              <Select name="type" value={txType} onValueChange={(val) => onTxTypeChange(val as string)}>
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
                <span className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground">{currencySymbol}</span>
                <Input name="amount" defaultValue={selectedTx?.amount != null ? Math.abs(selectedTx.amount) : ""} type="number" step="0.01" required className="pl-7 font-numbers" placeholder="0.00" />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <label className="text-sm font-medium">Date</label>
                <Input 
                  name="datePart" 
                  type="date" 
                  defaultValue={selectedTx?.dateStr ? getLocalDateString(selectedTx.dateStr) : getLocalDateString()} 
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
                  defaultValue={selectedTx?.dateStr ? getLocalTimeString(selectedTx.dateStr) : getLocalTimeString()} 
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
                  <Select name="sourceAccountId" defaultValue={defaultSourceAccountId} required>
                    <SelectTrigger className="w-full"><SelectValue placeholder="Account">{(val: any) => !val ? 'Account' : accounts.find(a => a.id === val)?.name || val}</SelectValue></SelectTrigger>
                    <SelectContent>{accounts.map(a => <SelectItem key={a.id} value={a.id} label={a.name}>{a.name}</SelectItem>)}</SelectContent>
                  </Select>
                </div>
                <div className="space-y-2">
                  <label className="text-sm font-medium">To</label>
                  <Select name="destinationAccountId" defaultValue={defaultDestAccountId} required>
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
                className="text-destructive hover:text-destructive hover:bg-destructive/10 cursor-pointer"
                onClick={() => setIsDeleteTxOpen(true)}
              >
                <Trash size={18} />
              </Button>
            )}
            <div className="flex gap-3 ml-auto">
              <Button type="button" variant="outline" onClick={onClose} className="cursor-pointer">Cancel</Button>
              <Button type="submit" className="bg-primary text-primary-foreground shadow-lg shadow-primary/25 cursor-pointer">
                {selectedTx ? 'Save Changes' : 'Add Transaction'}
              </Button>
            </div>
          </div>
        </form>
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
