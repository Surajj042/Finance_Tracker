"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import { ArrowRight, Bell, CheckCircle2, Clock, Send } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Money } from "@/components/ui/money";
import {
  getDueBadge,
  isIouDueAlert,
  type IouRecord,
} from "@/lib/ious";
import { snoozeIouAction } from "@/app/(workspace)/dashboard/actions/iou-actions";
import { RepaymentDialog } from "./repayment-dialog";
import { ReminderDialog } from "./reminder-dialog";
import { cn } from "cn";

interface IouRemindersCardProps {
  initialIous: IouRecord[];
  accounts: Array<{ id: string; name: string; type?: string; isArchived?: boolean }>;
}

export function IouRemindersCard({
  initialIous,
  accounts,
}: IouRemindersCardProps) {
  const [ious, setIous] = useState<IouRecord[]>(initialIous);
  const [prevInitial, setPrevInitial] = useState<IouRecord[]>(initialIous);
  if (initialIous !== prevInitial) {
    setPrevInitial(initialIous);
    setIous(initialIous);
  }
  const [repayTarget, setRepayTarget] = useState<IouRecord | null>(null);
  const [remindTarget, setRemindTarget] = useState<IouRecord | null>(null);
  const [snoozingId, setSnoozingId] = useState<string | null>(null);

  const dueItems = useMemo(
    () =>
      ious
        .filter((item) => isIouDueAlert(item))
        .sort((a, b) => (a.dueDate || "").localeCompare(b.dueDate || ""))
        .slice(0, 4),
    [ious]
  );

  if (dueItems.length === 0) return null;

  const replaceIou = (updated: IouRecord) => {
    setIous((prev) => prev.map((i) => (i.id === updated.id ? updated : i)));
  };

  const handleQuickSnooze = async (iou: IouRecord) => {
    setSnoozingId(iou.id);
    try {
      const updated = await snoozeIouAction(iou.id, 3);
      replaceIou(updated);
      toast.success(`Snoozed ${iou.person.name}'s reminder for 3 days`);
    } catch (err: any) {
      toast.error(err?.message || "Could not snooze reminder");
    } finally {
      setSnoozingId(null);
    }
  };

  return (
    <>
      <section
        aria-label="IOU reminders"
        className="rounded-2xl border border-amber-500/25 bg-card/85 backdrop-blur-sm p-4 shadow-xs"
      >
        <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
          <div className="flex items-center gap-2">
            <span className="w-8 h-8 rounded-xl bg-amber-500/15 text-amber-600 dark:text-amber-400 flex items-center justify-center">
              <Bell size={16} />
            </span>
            <div>
              <h2 className="text-sm font-semibold text-foreground">
                IOU Reminders
              </h2>
              <p className="text-xs text-muted-foreground">
                {dueItems.length} due or upcoming peer {dueItems.length === 1 ? "balance" : "balances"}
              </p>
            </div>
          </div>

          <Link
            href="/dashboard/ious"
            className="text-xs font-medium text-primary hover:underline inline-flex items-center gap-1 min-h-[36px] px-2"
          >
            People &amp; IOUs
            <ArrowRight size={13} />
          </Link>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
          {dueItems.map((iou) => {
            const badge = getDueBadge(iou);
            const isLent = iou.direction === "lent";
            return (
              <div
                key={iou.id}
                className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-xl border border-border/70 bg-background/70 p-3"
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <span
                    className="w-9 h-9 rounded-full flex items-center justify-center text-xs font-semibold text-white shrink-0"
                    style={{ backgroundColor: iou.person.avatarColor || "#5B8CFF" }}
                  >
                    {iou.person.name.slice(0, 2).toUpperCase()}
                  </span>
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-sm font-medium text-foreground truncate">
                        {iou.person.name}
                      </span>
                      {badge && (
                        <span
                          className={cn(
                            "text-[11px] font-medium px-2 py-0.5 rounded-full",
                            badge.kind === "overdue"
                              ? "bg-amber-500/15 text-amber-700 dark:text-amber-300"
                              : "bg-muted text-muted-foreground"
                          )}
                        >
                          {badge.label}
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-muted-foreground truncate">
                      {isLent ? "Owes you " : "You owe "}
                      <span className="font-semibold text-foreground">
                        <Money cents={iou.outstandingMinor} currency={iou.currency} absolute />
                      </span>
                      {iou.note ? ` · ${iou.note}` : ""}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => setRemindTarget(iou)}
                    className="min-h-[38px] px-2.5 rounded-lg text-xs gap-1 cursor-pointer"
                  >
                    <Send size={13} />
                    Remind
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="secondary"
                    onClick={() => setRepayTarget(iou)}
                    className="min-h-[38px] px-2.5 rounded-lg text-xs gap-1 cursor-pointer"
                  >
                    <CheckCircle2 size={13} />
                    Pay
                  </Button>
                  <Button
                    type="button"
                    size="icon"
                    variant="ghost"
                    disabled={snoozingId === iou.id}
                    onClick={() => handleQuickSnooze(iou)}
                    title="Snooze 3 days"
                    aria-label={`Snooze reminder for ${iou.person.name}`}
                    className="min-h-[38px] min-w-[38px] rounded-lg text-muted-foreground cursor-pointer"
                  >
                    <Clock size={14} />
                  </Button>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      <RepaymentDialog
        iou={repayTarget}
        open={Boolean(repayTarget)}
        onOpenChange={(open) => {
          if (!open) setRepayTarget(null);
        }}
        accounts={accounts}
        onSuccess={replaceIou}
      />

      <ReminderDialog
        iou={remindTarget}
        open={Boolean(remindTarget)}
        onOpenChange={(open) => {
          if (!open) setRemindTarget(null);
        }}
        onSnoozed={replaceIou}
      />
    </>
  );
}
