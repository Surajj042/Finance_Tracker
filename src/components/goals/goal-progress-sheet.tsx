"use client";

import React, { useTransition } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { CurrencyInput } from "@/components/ui/currency-input";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { updateGoalProgress } from "@/app/dashboard/actions";
import { usePreferences } from "@/components/providers/preferences-provider";
import { toast } from "sonner";

interface GoalProgressSheetProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  progressGoal: any | null;
}

export function GoalProgressSheet({
  open,
  onOpenChange,
  progressGoal,
}: GoalProgressSheetProps) {
  const { formatCurrency } = usePreferences();
  const [isPending, startTransition] = useTransition();

  const target = (progressGoal?.targetAmount ?? progressGoal?.target_amount ?? 1);
  const current = (progressGoal?.currentAmount ?? progressGoal?.current_amount ?? 0);
  const pct = progressGoal?.percent ?? (target > 0 ? (current / target) * 100 : 0);
  const remaining = progressGoal?.remaining ?? Math.max(0, (target - current) / 100);

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent variant="modal" className="bg-background border-border sm:max-w-md w-full p-0 flex flex-col">
        <div className="p-6 border-b border-border">
          <SheetHeader>
            <SheetTitle className="text-xl">Add Money</SheetTitle>
            <p className="text-sm text-muted-foreground mt-1">
              Contribute to {progressGoal?.name}
            </p>
          </SheetHeader>
        </div>
        <form 
          className="p-6 flex-1 overflow-y-auto" 
          action={(formData) => {
            startTransition(async () => {
              try {
                if (progressGoal?.id) formData.append('id', progressGoal.id);
                await updateGoalProgress(formData);
                toast.success("Contribution added successfully");
                onOpenChange(false);
              } catch (err: any) {
                console.error("Failed to add contribution:", err);
                toast.error(err?.message || "Failed to add contribution");
              }
            });
          }}
        >
          <div className="bg-accent/20 border border-border p-4 rounded-lg mb-6 flex justify-between items-center">
            <div>
              <p className="text-xs text-muted-foreground uppercase tracking-wider mb-1">Current Progress</p>
              <p className="font-medium font-numbers text-lg">{Number.isFinite(pct) ? Math.min(pct, 100).toFixed(1) : "0.0"}%</p>
            </div>
            <div className="text-right">
              <p className="text-xs text-muted-foreground uppercase tracking-wider mb-1">Remaining</p>
              <p className="font-medium font-numbers text-lg">{formatCurrency(Math.round((Number.isFinite(remaining) ? remaining : 0) * 100))}</p>
            </div>
          </div>
          
          <div className="space-y-6">
            <div className="space-y-2">
              <label className="text-sm font-medium">Contribution Amount <span className="text-rose-500">*</span></label>
              <CurrencyInput name="addAmount" min="0.01" required placeholder="0.00" />
            </div>
            <div className="space-y-2">
              <label className="text-sm font-medium">Date</label>
              <Input name="date" type="date" defaultValue={new Date().toISOString().split('T')[0]} />
            </div>
            <div className="space-y-2">
              <label className="text-sm font-medium">Note (Optional)</label>
              <Input name="note" maxLength={500} placeholder="What's this for?" />
            </div>
          </div>
          <div className="pt-6 mt-6 border-t border-border flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)} className="cursor-pointer">Cancel</Button>
            <Button type="submit" disabled={isPending} className="cursor-pointer">
              {isPending ? "Saving..." : "Confirm Contribution"}
            </Button>
          </div>
        </form>
      </SheetContent>
    </Sheet>
  );
}
