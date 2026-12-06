"use client";

import React, { useMemo, useState } from "react";
import { CheckCircle2, Loader2 } from "lucide-react";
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
import { CurrencyInput } from "@/components/ui/currency-input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Money } from "@/components/ui/money";
import { getCurrencySymbol } from "@/lib/currency";
import { fromMinorUnits, parseUserAmount, toMinorUnits } from "@/lib/financial";
import { type IouRecord, validateRepaymentAmount } from "@/lib/ious";
import { recordIouPaymentAction } from "@/app/(workspace)/dashboard/actions/iou-actions";
import { cn } from "cn";

function todayLocalISO(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

interface RepaymentDialogProps {
  iou: IouRecord | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  accounts: Array<{ id: string; name: string; type?: string; isArchived?: boolean }>;
  onSuccess?: (updated: IouRecord) => void;
}

export function RepaymentDialog({
  iou,
  open,
  onOpenChange,
  accounts,
  onSuccess,
}: RepaymentDialogProps) {
  const activeAccounts = useMemo(() => {
    const openAcc = accounts.filter((a) => !a.isArchived);
    return openAcc.length > 0 ? openAcc : accounts;
  }, [accounts]);

  const [amountText, setAmountText] = useState("");
  const [accountId, setAccountId] = useState<string>("");
  const [date, setDate] = useState(todayLocalISO);
  const [note, setNote] = useState("");
  const [isSaving, setIsSaving] = useState(false);

  const [prevKey, setPrevKey] = useState("");
  const syncKey = open && iou ? `${iou.id}-${iou.outstandingMinor}` : "closed";
  if (syncKey !== prevKey) {
    setPrevKey(syncKey);
    if (open && iou) {
      setAmountText(String(fromMinorUnits(iou.outstandingMinor)));
      setAccountId(iou.linkedAccountId || activeAccounts[0]?.id || "none");
      setDate(todayLocalISO());
      setNote("");
    }
  }

  if (!iou) return null;

  const symbol = getCurrencySymbol(iou.currency);
  const parsedMajor = parseUserAmount(amountText);
  const amountMinor = toMinorUnits(parsedMajor);
  const check = validateRepaymentAmount(
    amountMinor,
    iou.outstandingMinor,
    iou.status
  );
  const hasTyped = amountText.trim().length > 0;
  const validationError = hasTyped && !check.valid ? check.error : null;

  const setQuickAmount = (minor: number) => {
    const clamped = Math.max(1, Math.min(iou.outstandingMinor, minor));
    setAmountText(String(fromMinorUnits(clamped)));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!check.valid) {
      toast.error(check.error || "Enter a valid repayment amount");
      return;
    }

    setIsSaving(true);
    try {
      const updated = await recordIouPaymentAction(iou.id, {
        amountMinor,
        date,
        accountId: accountId && accountId !== "none" ? accountId : null,
        note: note.trim() || null,
      });
      toast.success(
        updated.status === "settled"
          ? `Settled balance with ${iou.person.name}`
          : `Repayment recorded for ${iou.person.name}`
      );
      onOpenChange(false);
      onSuccess?.(updated);
    } catch (err: any) {
      toast.error(err?.message || "Failed to record repayment");
    } finally {
      setIsSaving(false);
    }
  };

  const isLent = iou.direction === "lent";

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent
        side="right"
        variant="modal"
        className="w-full sm:max-w-md flex flex-col p-0 overflow-hidden"
      >
        <SheetHeader className="px-6 pt-6 pb-4 border-b border-border/60">
          <SheetTitle className="flex items-center gap-2.5 text-lg">
            <span
              className="w-8 h-8 rounded-full flex items-center justify-center text-xs font-semibold text-white shrink-0"
              style={{ backgroundColor: iou.person.avatarColor || "#5B8CFF" }}
            >
              {iou.person.name.slice(0, 2).toUpperCase()}
            </span>
            <span>{isLent ? "Record Repayment Received" : "Record Repayment Sent"}</span>
          </SheetTitle>
          <SheetDescription>
            {isLent
              ? `${iou.person.name} currently owes `
              : `You currently owe ${iou.person.name} `}
            <span className="font-semibold text-foreground">
              <Money cents={iou.outstandingMinor} currency={iou.currency} absolute />
            </span>
            {iou.note ? ` · ${iou.note}` : ""}
          </SheetDescription>
        </SheetHeader>

        <form onSubmit={handleSubmit} className="flex-1 flex flex-col min-h-0">
          <div className="flex-1 overflow-y-auto px-6 py-5 space-y-4">
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <label
                  htmlFor="repayment-amount"
                  className="text-sm font-medium text-foreground"
                >
                  Repayment amount ({iou.currency})
                </label>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setQuickAmount(Math.floor(iou.outstandingMinor / 2))}
                    className="min-h-[32px] px-2.5 rounded-full text-xs font-medium bg-muted hover:bg-muted/80 text-foreground transition-colors cursor-pointer"
                  >
                    Half
                  </button>
                  <button
                    type="button"
                    onClick={() => setQuickAmount(iou.outstandingMinor)}
                    className="min-h-[32px] px-2.5 rounded-full text-xs font-medium bg-primary/10 hover:bg-primary/20 text-primary transition-colors cursor-pointer"
                  >
                    Full
                  </button>
                </div>
              </div>
              <CurrencyInput
                id="repayment-amount"
                currencyPrefix={symbol}
                value={amountText}
                onChange={(e) => setAmountText(e.target.value)}
                placeholder="0.00"
                className={cn(
                  "h-11 rounded-xl",
                  validationError && "border-amber-500 focus-visible:ring-amber-500/30"
                )}
              />
              {validationError ? (
                <p
                  role="alert"
                  className="text-xs font-medium text-amber-600 dark:text-amber-400"
                >
                  {validationError}
                </p>
              ) : (
                <p className="text-xs text-muted-foreground">
                  Remaining after this payment:{" "}
                  <Money
                    cents={Math.max(0, iou.outstandingMinor - Math.max(0, amountMinor))}
                    currency={iou.currency}
                    absolute
                  />
                </p>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <label className="block text-sm font-medium text-foreground">
                  {isLent ? "Deposit into account" : "Pay from account"}
                </label>
                <Select
                  value={accountId}
                  onValueChange={(val) => setAccountId((val as string) || "none")}
                >
                  <SelectTrigger className="w-full h-11 rounded-xl">
                    <SelectValue placeholder="Choose account">
                      {(val: any) =>
                        val === "none"
                          ? "No account cash change"
                          : activeAccounts.find((a) => a.id === val)?.name || "Choose account"
                      }
                    </SelectValue>
                  </SelectTrigger>
                  <SelectContent>
                    {activeAccounts.map((acc) => (
                      <SelectItem key={acc.id} value={acc.id} label={acc.name}>
                        {acc.name}
                      </SelectItem>
                    ))}
                    <SelectItem value="none" label="No account cash change">
                      No account cash change
                    </SelectItem>
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="repayment-date"
                  className="block text-sm font-medium text-foreground"
                >
                  Date
                </label>
                <Input
                  id="repayment-date"
                  type="date"
                  value={date}
                  onChange={(e) => setDate(e.target.value)}
                  className="h-11 rounded-xl"
                  required
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="repayment-note"
                className="block text-sm font-medium text-foreground"
              >
                Note (optional)
              </label>
              <Input
                id="repayment-note"
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder="e.g. eSewa transfer, partial cash"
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
              disabled={isSaving}
              className="min-h-[44px] px-4 rounded-xl cursor-pointer"
            >
              Cancel
            </Button>
            <Button
              type="submit"
              disabled={isSaving || !check.valid}
              className="min-h-[44px] px-5 rounded-xl bg-primary text-primary-foreground gap-1.5 cursor-pointer"
            >
              {isSaving ? (
                <>
                  <Loader2 size={16} className="animate-spin" />
                  Saving...
                </>
              ) : (
                <>
                  <CheckCircle2 size={16} />
                  Record Repayment
                </>
              )}
            </Button>
          </div>
        </form>
      </SheetContent>
    </Sheet>
  );
}
