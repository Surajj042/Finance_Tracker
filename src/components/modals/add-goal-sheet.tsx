"use client";

import React, { useTransition } from "react";
import { useRouter } from "next/navigation";
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetDescription } from "@/components/ui/sheet";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { saveGoal } from "@/app/dashboard/actions";
import { usePreferences } from "@/components/providers/preferences-provider";

interface AddGoalSheetProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  categories: any[];
  onSuccess?: () => void;
}

export function AddGoalSheet({
  open,
  onOpenChange,
  categories = [],
  onSuccess
}: AddGoalSheetProps) {
  const router = useRouter();
  const { currencySymbol } = usePreferences();
  const [isPending, startTransition] = useTransition();

  const handleClose = () => {
    onOpenChange(false);
  };

  const expenseCategories = categories.filter(c => c.type === 'expense');

  return (
    <Sheet open={open} onOpenChange={(val) => !val && handleClose()}>
      <SheetContent variant="modal" className="bg-background border-l border-border sm:max-w-md w-full p-0 flex flex-col h-full overflow-hidden">
        <div className="p-6 border-b border-border">
          <SheetHeader>
            <SheetTitle>Create Savings Goal</SheetTitle>
            <SheetDescription>
              Set up a target amount and date to track your savings progress.
            </SheetDescription>
          </SheetHeader>
        </div>

        <form
          key={open ? "open" : "closed"}
          action={async (formData) => {
            startTransition(async () => {
              try {
                await saveGoal(formData);
                router.refresh();
                if (onSuccess) onSuccess();
                handleClose();
              } catch (err) {
                console.error("Failed to create goal:", err);
              }
            });
          }}
          className="flex flex-col flex-1 min-h-0"
        >
          <div className="flex-1 overflow-y-auto p-6 pb-3 space-y-6 min-h-0">
          <div className="space-y-4">
            <div className="space-y-2">
              <label className="text-sm font-medium">Goal Name <span className="text-rose-500">*</span></label>
              <Input name="name" required placeholder="e.g. Emergency Fund, New Laptop" />
            </div>

            <div className="space-y-2">
              <label className="text-sm font-medium">Target Amount <span className="text-rose-500">*</span></label>
              <div className="relative">
                <span className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground">{currencySymbol}</span>
                <Input name="targetAmount" type="number" step="0.01" min="0.01" required placeholder="0.00" className="pl-7 font-numbers" />
              </div>
            </div>

            <div className="space-y-2">
              <label className="text-sm font-medium text-muted-foreground">Initial Saved Amount (Optional)</label>
              <div className="relative">
                <span className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground">{currencySymbol}</span>
                <Input name="currentAmount" type="number" step="0.01" min="0" defaultValue="0.00" className="pl-7 font-numbers" />
              </div>
            </div>

            <div className="space-y-2">
              <label className="text-sm font-medium">Category</label>
              <Select name="categoryId" defaultValue={expenseCategories[0]?.id}>
                <SelectTrigger className="w-full">
                  <SelectValue placeholder="Select Category">
                    {(val: any) => !val ? 'Select Category' : categories.find(c => c.id === val)?.name || val}
                  </SelectValue>
                </SelectTrigger>
                <SelectContent>
                  {expenseCategories.map(c => (
                    <SelectItem key={c.id} value={c.id} label={c.name}>{c.name}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-2">
              <label className="text-sm font-medium">Target Date (Optional)</label>
              <Input 
                name="deadline" 
                type="date" 
                className="cursor-pointer dark:[color-scheme:dark] [&::-webkit-calendar-picker-indicator]:cursor-pointer [&::-webkit-calendar-picker-indicator]:opacity-70 hover:[&::-webkit-calendar-picker-indicator]:opacity-100" 
                onClick={(e) => 'showPicker' in e.currentTarget && (e.currentTarget as any).showPicker()} 
              />
            </div>

            <div className="space-y-2">
              <label className="text-sm font-medium">Description (Optional)</label>
              <Input name="description" placeholder="Brief note about this goal..." />
            </div>
          </div>
          </div>

          <div className="shrink-0 border-t border-border bg-background px-6 py-4 pb-[calc(1rem+env(safe-area-inset-bottom))] flex items-center justify-end gap-3">
            <Button type="button" variant="outline" onClick={handleClose} disabled={isPending}>
              Cancel
            </Button>
            <Button type="submit" disabled={isPending} className="bg-primary text-primary-foreground shadow-lg shadow-primary/25">
              {isPending ? 'Creating...' : 'Create Goal'}
            </Button>
          </div>
        </form>
      </SheetContent>
    </Sheet>
  );
}
