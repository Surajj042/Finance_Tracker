"use client";

import React, { useMemo, useState } from "react";
import { HeartHandshake, Loader2 } from "lucide-react";
import { toast } from "sonner";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Money } from "@/components/ui/money";
import { type IouRecord } from "@/lib/ious";
import { forgiveIouAction } from "@/app/(workspace)/dashboard/actions/iou-actions";
import { filterCategoriesByType } from "@/lib/transaction-utils";

interface ForgiveDialogProps {
  iou: IouRecord | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  categories: Array<{ id: string; name: string; type: string }>;
  onSuccess?: (updated: IouRecord) => void;
}

export function ForgiveDialog({
  iou,
  open,
  onOpenChange,
  categories,
  onSuccess,
}: ForgiveDialogProps) {
  const expenseCategories = useMemo(
    () => filterCategoriesByType(categories, "expense"),
    [categories]
  );

  const [convertToExpense, setConvertToExpense] = useState(false);
  const [categoryId, setCategoryId] = useState("");
  const [note, setNote] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);

  const [prevKey, setPrevKey] = useState("");
  const syncKey = open && iou ? iou.id : "closed";
  if (syncKey !== prevKey) {
    setPrevKey(syncKey);
    if (open && iou) {
      setConvertToExpense(false);
      setCategoryId(expenseCategories[0]?.id || "");
      setNote("");
    }
  }

  if (!iou) return null;

  const canConvertToExpense = iou.direction === "lent";

  const handleConfirm = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSubmitting(true);
    try {
      const updated = await forgiveIouAction(iou.id, {
        convertToExpense: canConvertToExpense && convertToExpense,
        categoryId:
          canConvertToExpense && convertToExpense && categoryId
            ? categoryId
            : null,
        note: note.trim() || null,
      });
      toast.success(
        updated.forgivenAsExpense
          ? `Forgiven and recorded remaining balance as an expense`
          : `Marked ${iou.person.name}'s IOU as forgiven`
      );
      onOpenChange(false);
      onSuccess?.(updated);
    } catch (err: any) {
      toast.error(err?.message || "Failed to forgive IOU");
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent
        side="right"
        variant="modal"
        className="w-full sm:max-w-md flex flex-col p-0 overflow-hidden"
      >
        <SheetHeader className="px-6 pt-6 pb-4 border-b border-border/60">
          <SheetTitle className="flex items-center gap-2.5 text-lg">
            <span className="w-8 h-8 rounded-full bg-amber-500/15 text-amber-600 dark:text-amber-400 flex items-center justify-center shrink-0">
              <HeartHandshake size={18} />
            </span>
            Forgive Remaining Balance
          </SheetTitle>
          <SheetDescription>
            Write off the remaining{" "}
            <span className="font-semibold text-foreground">
              <Money cents={iou.outstandingMinor} currency={iou.currency} absolute />
            </span>{" "}
            with {iou.person.name}.
          </SheetDescription>
        </SheetHeader>

        <form onSubmit={handleConfirm} className="flex-1 flex flex-col min-h-0">
          <div className="flex-1 overflow-y-auto px-6 py-5 space-y-4">
            {canConvertToExpense && (
              <label className="flex items-start gap-3 p-3.5 rounded-xl border border-border/80 bg-muted/30 cursor-pointer hover:bg-muted/50 transition-colors">
                <input
                  type="checkbox"
                  checked={convertToExpense}
                  onChange={(e) => setConvertToExpense(e.target.checked)}
                  className="mt-0.5 h-4 w-4 rounded border-border accent-primary cursor-pointer"
                />
                <div className="space-y-1 text-sm">
                  <span className="font-medium text-foreground block">
                    Convert remaining balance to an expense
                  </span>
                  <span className="text-xs text-muted-foreground block">
                    Includes the written-off amount in your spending reports and
                    budgets without deducting cash from your account a second time.
                  </span>
                </div>
              </label>
            )}

            {canConvertToExpense && convertToExpense && (
              <div className="space-y-1.5">
                <label className="block text-sm font-medium text-foreground">
                  Expense category
                </label>
                <Select
                  value={categoryId}
                  onValueChange={(val) => setCategoryId((val as string) || "")}
                >
                  <SelectTrigger className="w-full h-11 rounded-xl">
                    <SelectValue placeholder="Choose category">
                      {(val: any) =>
                        expenseCategories.find((c) => c.id === val)?.name ||
                        "Choose category"
                      }
                    </SelectValue>
                  </SelectTrigger>
                  <SelectContent>
                    {expenseCategories.map((cat) => (
                      <SelectItem key={cat.id} value={cat.id} label={cat.name}>
                        {cat.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            )}

            <div className="space-y-1.5">
              <label
                htmlFor="forgive-note"
                className="block text-sm font-medium text-foreground"
              >
                Note (optional)
              </label>
              <Input
                id="forgive-note"
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder="e.g. Treat on me"
                maxLength={500}
                className="h-11 rounded-xl"
              />
            </div>
          </div>

          <div className="shrink-0 border-t border-border/60 bg-background px-6 py-4 pb-[calc(1rem+env(safe-area-inset-bottom))] flex items-center justify-end gap-2.5">
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
              disabled={isSubmitting}
              className="min-h-[44px] px-4 rounded-xl cursor-pointer"
            >
              Cancel
            </Button>
            <Button
              type="submit"
              disabled={isSubmitting}
              className="min-h-[44px] px-5 rounded-xl bg-primary text-primary-foreground gap-1.5 cursor-pointer"
            >
              {isSubmitting ? (
                <>
                  <Loader2 size={16} className="animate-spin" />
                  Updating...
                </>
              ) : (
                "Forgive Balance"
              )}
            </Button>
          </div>
        </form>
      </SheetContent>
    </Sheet>
  );
}
