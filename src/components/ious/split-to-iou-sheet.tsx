"use client";

import React, { useMemo, useState } from "react";
import { Loader2, Plus, Trash2, Users } from "lucide-react";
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
import { Money } from "@/components/ui/money";
import { calculateEqualSplit, calculatePercentageSplit } from "@/lib/household";
import { convertSplitToIousAction } from "@/app/(workspace)/dashboard/actions/iou-actions";
import { type IouRecord, type PersonRecord } from "@/lib/ious";
import { cn } from "cn";

interface SplitParticipantRow {
  key: string;
  name: string;
  contact: string;
  percentage: number;
}

interface SplitToIouSheetProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  transaction: {
    id: string;
    merchant?: string | null;
    amount: number; // integer minor units
    currency?: string;
    date?: string;
    notes?: string | null;
  } | null;
  people: PersonRecord[];
  defaultCurrency?: string;
  onSuccess?: (created: IouRecord[]) => void;
}

function normalizeDate(raw?: string): string {
  if (raw && /^\d{4}-\d{2}-\d{2}/.test(raw)) return raw.slice(0, 10);
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export function SplitToIouSheet({
  open,
  onOpenChange,
  transaction,
  people,
  defaultCurrency = "USD",
  onSuccess,
}: SplitToIouSheetProps) {
  const [splitMode, setSplitMode] = useState<"equal" | "percentage">("equal");
  const [myPct, setMyPct] = useState(50);
  const [participants, setParticipants] = useState<SplitParticipantRow[]>([]);
  const [dueDate, setDueDate] = useState("");
  const [isSaving, setIsSaving] = useState(false);

  const [prevKey, setPrevKey] = useState("");
  const syncKey = open && transaction ? transaction.id : "closed";
  if (syncKey !== prevKey) {
    setPrevKey(syncKey);
    if (open && transaction) {
      setSplitMode("equal");
      setMyPct(50);
      setParticipants([
        {
          key: "p-1",
          name: people[0]?.name || "",
          contact: people[0]?.contact || "",
          percentage: 50,
        },
      ]);
      setDueDate("");
    }
  }

  const totalMinor = Math.abs(Math.round(transaction?.amount || 0));
  const currency = transaction?.currency || defaultCurrency;

  const computedShares = useMemo(() => {
    const cleanRows = participants.map((p) => ({
      ...p,
      cleanName: p.name.trim(),
    }));
    if (totalMinor <= 0) return [];

    if (splitMode === "equal") {
      const split = calculateEqualSplit(totalMinor, [
        { userId: "me", userName: "You", paidAmountMinorUnits: totalMinor },
        ...cleanRows.map((p) => ({
          userId: p.key,
          userName: p.cleanName || "Friend",
          paidAmountMinorUnits: 0,
        })),
      ]);
      return split.slice(1).map((item, idx) => ({
        key: cleanRows[idx].key,
        name: cleanRows[idx].cleanName,
        contact: cleanRows[idx].contact,
        amountMinor: item.owedAmountMinorUnits,
      }));
    }

    const split = calculatePercentageSplit(totalMinor, [
      {
        userId: "me",
        userName: "You",
        paidAmountMinorUnits: totalMinor,
        percentage: Math.max(0, Math.min(100, myPct)),
      },
      ...cleanRows.map((p) => ({
        userId: p.key,
        userName: p.cleanName || "Friend",
        paidAmountMinorUnits: 0,
        percentage: Math.max(0, Math.min(100, p.percentage)),
      })),
    ]);
    return split.slice(1).map((item, idx) => ({
      key: cleanRows[idx].key,
      name: cleanRows[idx].cleanName,
      contact: cleanRows[idx].contact,
      amountMinor: item.owedAmountMinorUnits,
    }));
  }, [participants, splitMode, totalMinor, myPct]);

  if (!transaction) return null;

  const pctTotal =
    (Number(myPct) || 0) + participants.reduce((sum, p) => sum + (Number(p.percentage) || 0), 0);
  const hasInvalidPctEntry =
    myPct < 0 ||
    myPct > 100 ||
    participants.some((p) => (Number(p.percentage) || 0) < 0 || (Number(p.percentage) || 0) > 100);
  const isPctInvalid =
    splitMode === "percentage" &&
    (hasInvalidPctEntry || !Number.isFinite(pctTotal) || Math.round(pctTotal * 100) !== 10000);
  const validShares = computedShares.filter(
    (s) => s.name.length > 0 && s.amountMinor > 0
  );
  const validTotalMinor = validShares.reduce((sum, s) => sum + s.amountMinor, 0);
  const exceedsParentTotal = validTotalMinor > totalMinor;

  const addParticipant = () => {
    setParticipants((prev) => [
      ...prev,
      {
        key: `p-${Date.now()}-${prev.length}`,
        name: "",
        contact: "",
        percentage: 25,
      },
    ]);
  };

  const removeParticipant = (key: string) => {
    if (participants.length <= 1) return;
    setParticipants((prev) => prev.filter((p) => p.key !== key));
  };

  const handleCreateIous = async (e: React.FormEvent) => {
    e.preventDefault();
    if (validShares.length === 0) {
      toast.error("Enter at least one friend's name with a positive share");
      return;
    }
    if (isPctInvalid || exceedsParentTotal) {
      toast.error(
        exceedsParentTotal
          ? "Split shares cannot exceed the parent transaction amount"
          : "Percentages across everyone must total exactly 100%"
      );
      return;
    }

    setIsSaving(true);
    try {
      const txTitle = transaction.merchant || transaction.notes || "Shared bill";
      const created = await convertSplitToIousAction({
        sourceTransactionId: transaction.id,
        currency,
        date: normalizeDate(transaction.date),
        dueDate: dueDate || null,
        shares: validShares.map((s) => ({
          personName: s.name,
          personContact: s.contact.trim() || null,
          amountMinor: s.amountMinor,
          note: `Split: ${txTitle}`,
        })),
      });
      toast.success(
        `Created ${created.length} IOU${created.length === 1 ? "" : "s"} from split`
      );
      onOpenChange(false);
      onSuccess?.(created);
    } catch (err: any) {
      toast.error(err?.message || "Failed to convert split into IOUs");
    } finally {
      setIsSaving(false);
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
          <SheetTitle className="flex items-center gap-2 text-lg">
            <Users size={18} className="text-primary" />
            Split Bill into IOUs
          </SheetTitle>
          <SheetDescription>
            {transaction.merchant || "Transaction"} · Total{" "}
            <span className="font-semibold text-foreground">
              <Money cents={totalMinor} currency={currency} absolute />
            </span>
          </SheetDescription>
        </SheetHeader>

        <form onSubmit={handleCreateIous} className="flex-1 flex flex-col min-h-0">
          <div className="flex-1 overflow-y-auto px-6 py-5 space-y-4">
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setSplitMode("equal")}
                className={cn(
                  "min-h-[44px] rounded-xl text-sm font-medium border transition-colors cursor-pointer",
                  splitMode === "equal"
                    ? "bg-primary text-primary-foreground border-primary"
                    : "bg-background text-muted-foreground border-border"
                )}
              >
                Equal split
              </button>
              <button
                type="button"
                onClick={() => setSplitMode("percentage")}
                className={cn(
                  "min-h-[44px] rounded-xl text-sm font-medium border transition-colors cursor-pointer",
                  splitMode === "percentage"
                    ? "bg-primary text-primary-foreground border-primary"
                    : "bg-background text-muted-foreground border-border"
                )}
              >
                By percentage
              </button>
            </div>

            {splitMode === "percentage" && (
              <div className="flex items-center justify-between rounded-xl border border-border/70 bg-muted/25 px-3 py-2.5">
                <span className="text-sm font-medium text-foreground">
                  Your share
                </span>
                <div className="flex items-center gap-2">
                  <Input
                    type="number"
                    min={0}
                    max={100}
                    value={myPct}
                    onChange={(e) => setMyPct(Number(e.target.value) || 0)}
                    className="w-20 h-9 rounded-lg text-right"
                    aria-label="Your share percentage"
                  />
                  <span className="text-xs text-muted-foreground">%</span>
                </div>
              </div>
            )}

            <div className="space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="text-sm font-medium text-foreground">
                  Who owes you
                </span>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={addParticipant}
                  className="text-xs text-primary gap-1 cursor-pointer"
                >
                  <Plus size={14} />
                  Add person
                </Button>
              </div>

              {participants.map((row, index) => {
                const share = computedShares[index]?.amountMinor ?? 0;
                return (
                  <div
                    key={row.key}
                    className="rounded-xl border border-border/80 bg-background/70 p-3 space-y-2"
                  >
                    <div className="flex items-center gap-2">
                      <Input
                        value={row.name}
                        list="iou-known-people"
                        onChange={(e) => {
                          const name = e.target.value;
                          const matched = people.find(
                            (p) => p.name.toLowerCase() === name.trim().toLowerCase()
                          );
                          setParticipants((prev) =>
                            prev.map((item) =>
                              item.key === row.key
                                ? {
                                    ...item,
                                    name,
                                    contact: matched?.contact ?? item.contact,
                                  }
                                : item
                            )
                          );
                        }}
                        placeholder="Friend's name"
                        className="h-10 rounded-lg"
                        required
                      />
                      {splitMode === "percentage" && (
                        <Input
                          type="number"
                          min={0}
                          max={100}
                          value={row.percentage}
                          onChange={(e) =>
                            setParticipants((prev) =>
                              prev.map((item) =>
                                item.key === row.key
                                  ? { ...item, percentage: Number(e.target.value) || 0 }
                                  : item
                              )
                            )
                          }
                          className="w-20 h-10 rounded-lg text-right"
                          aria-label={`Share percentage for ${row.name || `person ${index + 1}`}`}
                        />
                      )}
                      {participants.length > 1 && (
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          onClick={() => removeParticipant(row.key)}
                          aria-label="Remove person"
                          className="h-10 w-10 text-muted-foreground hover:text-destructive shrink-0 cursor-pointer"
                        >
                          <Trash2 size={15} />
                        </Button>
                      )}
                    </div>
                    <div className="flex items-center justify-between text-xs text-muted-foreground">
                      <span>Tracked IOU share</span>
                      <span className="font-semibold text-foreground">
                        <Money cents={share} currency={currency} absolute />
                      </span>
                    </div>
                  </div>
                );
              })}

              <datalist id="iou-known-people">
                {people.map((p) => (
                  <option key={p.id} value={p.name} />
                ))}
              </datalist>
            </div>

            {isPctInvalid && (
              <p className="text-xs font-medium text-amber-600 dark:text-amber-400">
                Total allocated is {Number(pctTotal.toFixed(2))}%. Adjust percentages to reach 100%.
              </p>
            )}

            <div className="space-y-1.5">
              <label
                htmlFor="split-due-date"
                className="block text-sm font-medium text-foreground"
              >
                Due date (optional)
              </label>
              <Input
                id="split-due-date"
                type="date"
                value={dueDate}
                onChange={(e) => setDueDate(e.target.value)}
                className="h-11 rounded-xl"
              />
            </div>

            <p className="text-xs text-muted-foreground rounded-xl bg-muted/40 p-3">
              Creates tracked IOUs owed to you without deducting cash from your account a second time.
            </p>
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
              disabled={
                isSaving ||
                validShares.length === 0 ||
                isPctInvalid ||
                exceedsParentTotal
              }
              className="min-h-[44px] px-5 rounded-xl bg-primary text-primary-foreground gap-1.5 cursor-pointer"
            >
              {isSaving ? (
                <>
                  <Loader2 size={16} className="animate-spin" />
                  Creating...
                </>
              ) : (
                `Create ${validShares.length || ""} IOU${validShares.length === 1 ? "" : "s"}`
              )}
            </Button>
          </div>
        </form>
      </SheetContent>
    </Sheet>
  );
}
