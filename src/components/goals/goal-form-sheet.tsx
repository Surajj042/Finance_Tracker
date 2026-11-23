"use client";

import React from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { saveGoal } from "@/app/dashboard/actions";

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
          action={async (formData) => {
            if (selectedGoal) formData.append('id', selectedGoal.id);
            await saveGoal(formData);
            onOpenChange(false);
          }}
        >
          <div className="space-y-6">
            <div className="space-y-2">
              <label className="text-sm font-medium">Goal Name <span className="text-rose-500">*</span></label>
              <Input name="name" defaultValue={selectedGoal?.name || ''} required placeholder="e.g. Emergency Fund" />
            </div>
            <div className="space-y-2">
              <label className="text-sm font-medium">Target Amount <span className="text-rose-500">*</span></label>
              <Input name="targetAmount" type="number" step="0.01" min="0.01" defaultValue={selectedGoal ? selectedGoal.targetAmount / 100 : ''} required placeholder="0.00" />
            </div>
            {!selectedGoal && (
              <div className="space-y-2">
                <label className="text-sm font-medium text-muted-foreground">Initial Saved Amount (Optional)</label>
                <Input name="currentAmount" type="number" step="0.01" min="0" defaultValue="0" />
              </div>
            )}
            <div className="space-y-2">
              <label className="text-sm font-medium">Category</label>
              <Select name="categoryId" defaultValue={selectedGoal?.categoryId || undefined}>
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
              <Input name="deadline" type="date" defaultValue={selectedGoal?.deadline ? new Date(selectedGoal.deadline).toISOString().split('T')[0] : ''} />
            </div>
            <div className="space-y-2">
              <label className="text-sm font-medium">Description</label>
              <Input name="description" defaultValue={selectedGoal?.description || ''} placeholder="Brief description..." />
            </div>
          </div>
          <div className="pt-6 mt-6 border-t border-border flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)} className="cursor-pointer">Cancel</Button>
            <Button type="submit" className="cursor-pointer">{selectedGoal ? 'Save Changes' : 'Create Goal'}</Button>
          </div>
        </form>
      </SheetContent>
    </Sheet>
  );
}
