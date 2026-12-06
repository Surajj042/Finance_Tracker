"use client";

import React, { useTransition } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { CurrencyInput } from "@/components/ui/currency-input";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { saveGoal } from "@/app/(workspace)/dashboard/actions";
import { toast } from "sonner";

interface GoalFormSheetProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  selectedGoal: any | null;
  categories: any[];
}

export function GoalFormSheet({
  open,
  onOpenChange,
  selectedGoal,
  categories,
}: GoalFormSheetProps) {
  const [isPending, startTransition] = useTransition();

  const targetAmountVal = selectedGoal
    ? (selectedGoal.targetAmount ?? selectedGoal.target_amount ?? 0) / 100
    : "";
  const currentAmountVal = selectedGoal
    ? (selectedGoal.currentAmount ?? selectedGoal.current_amount ?? 0) / 100
    : "0.00";
  const deadlineVal = selectedGoal?.deadline
    ? new Date(selectedGoal.deadline).toISOString().split("T")[0]
    : "";
  const categoryIdVal = selectedGoal?.categoryId ?? selectedGoal?.category_id ?? undefined;

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent variant="modal" className="bg-background border-border sm:max-w-md w-full p-0 flex flex-col">
        <div className="p-6 border-b border-border">
          <SheetHeader>
            <SheetTitle className="text-xl">{selectedGoal ? 'Edit Goal' : 'Create Goal'}</SheetTitle>
          </SheetHeader>
        </div>
        <form 
          key={selectedGoal?.id || "new"} 
          className="p-6 flex-1 overflow-y-auto" 
          action={(formData) => {
            startTransition(async () => {
              try {
                if (selectedGoal) formData.append('id', selectedGoal.id);
                await saveGoal(formData);
                toast.success(selectedGoal ? "Goal updated successfully" : "Goal created successfully");
                onOpenChange(false);
              } catch (err: any) {
                console.error("Failed to save goal:", err);
                toast.error(err?.message || "Failed to save goal");
              }
            });
          }}
        >
          <div className="space-y-6">
            <div className="space-y-2">
              <label className="text-sm font-medium">Goal Name <span className="text-rose-500">*</span></label>
              <Input name="name" defaultValue={selectedGoal?.name || ''} maxLength={100} required placeholder="e.g. Emergency Fund" />
            </div>
            <div className="space-y-2">
              <label className="text-sm font-medium">Target Amount <span className="text-rose-500">*</span></label>
              <CurrencyInput name="targetAmount" min="0.01" defaultValue={targetAmountVal} required placeholder="0.00" />
            </div>
            {!selectedGoal && (
              <div className="space-y-2">
                <label className="text-sm font-medium text-muted-foreground">Initial Saved Amount (Optional)</label>
                <CurrencyInput name="currentAmount" min="0" defaultValue={currentAmountVal} />
              </div>
            )}
            <div className="space-y-2">
              <label className="text-sm font-medium">Category</label>
              <Select name="categoryId" defaultValue={categoryIdVal}>
                <SelectTrigger><SelectValue placeholder="Select Category" /></SelectTrigger>
                <SelectContent>
                  {categories.filter(c => c.type === 'expense').map(c => (
                    <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <label className="text-sm font-medium">Target Date</label>
              <Input name="deadline" type="date" defaultValue={deadlineVal} />
            </div>
            <div className="space-y-2">
              <label className="text-sm font-medium">Description</label>
              <Input name="description" defaultValue={selectedGoal?.description || ''} maxLength={500} placeholder="Brief description..." />
            </div>
          </div>
          <div className="pt-6 mt-6 border-t border-border flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)} className="cursor-pointer">Cancel</Button>
            <Button type="submit" disabled={isPending} className="cursor-pointer">
              {isPending ? "Saving..." : (selectedGoal ? 'Save Changes' : 'Create Goal')}
            </Button>
          </div>
        </form>
      </SheetContent>
    </Sheet>
  );
}
