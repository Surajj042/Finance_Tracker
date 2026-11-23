"use client";

import React from "react";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { deleteGoal } from "@/app/dashboard/actions";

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
              className="cursor-pointer"
              onClick={async () => {
                if (goalToDelete) {
                  await deleteGoal(goalToDelete.id);
                  onOpenChange(false);
                }
              }}
            >
              Delete Goal
            </Button>
          </div>
        </div>
      </SheetContent>
    </Sheet>
  );
}
