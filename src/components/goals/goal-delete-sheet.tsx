"use client";

import React, { useTransition } from "react";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { deleteGoal } from "@/app/(workspace)/dashboard/actions";
import { toast } from "sonner";

interface GoalDeleteSheetProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  goalToDelete: any | null;
}

export function GoalDeleteSheet({
  open,
  onOpenChange,
  goalToDelete,
}: GoalDeleteSheetProps) {
  const [isPending, startTransition] = useTransition();

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent variant="modal" className="bg-background border-border sm:max-w-md w-full p-0 flex flex-col">
        <div className="p-6 border-b border-border">
          <SheetHeader>
            <SheetTitle className="text-xl text-rose-500">Delete Goal</SheetTitle>
          </SheetHeader>
        </div>
        <div className="p-6 flex-1 overflow-y-auto">
          <p className="mb-4">Are you sure you want to delete <strong>{goalToDelete?.name}</strong>?</p>
          <p className="text-sm text-muted-foreground mb-6">
            Deleting this goal will remove it from your savings dashboard. 
            This action will not delete any related financial transactions from your main accounts.
          </p>
          <div className="pt-6 mt-6 border-t border-border flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)} className="cursor-pointer">Cancel</Button>
            <Button 
              type="button" 
              variant="destructive" 
              disabled={isPending}
              className="cursor-pointer"
              onClick={() => {
                if (goalToDelete) {
                  startTransition(async () => {
                    try {
                      await deleteGoal(goalToDelete.id);
                      toast.success("Goal deleted successfully");
                      onOpenChange(false);
                    } catch (err: any) {
                      toast.error(err?.message || "Failed to delete goal");
                    }
                  });
                }
              }}
            >
              {isPending ? "Deleting..." : "Delete Goal"}
            </Button>
          </div>
        </div>
      </SheetContent>
    </Sheet>
  );
}
