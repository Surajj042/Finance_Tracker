"use client";

import React, { useState } from "react";
import { Clock, Copy, MessageSquare, Send, Share2 } from "lucide-react";
import { toast } from "sonner";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { Button } from "@/components/ui/button";
import { Money } from "@/components/ui/money";
import {
  buildReminderMessage,
  buildShareUrls,
  type IouRecord,
} from "@/lib/ious";
import { snoozeIouAction } from "@/app/(workspace)/dashboard/actions/iou-actions";
import { usePreferences } from "@/components/providers/preferences-provider";
import { cn } from "cn";

interface ReminderDialogProps {
  iou: IouRecord | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSnoozed?: (updated: IouRecord) => void;
}

export function ReminderDialog({
  iou,
  open,
  onOpenChange,
  onSnoozed,
}: ReminderDialogProps) {
  const { preferences } = usePreferences();
  const [tone, setTone] = useState<"friendly" | "neutral">("friendly");
  const [message, setMessage] = useState("");
  const [isSnoozing, setIsSnoozing] = useState(false);

  const [prevKey, setPrevKey] = useState("");
  const syncKey = open && iou ? `${iou.id}-${iou.outstandingMinor}` : "closed";
  if (syncKey !== prevKey) {
    setPrevKey(syncKey);
    if (open && iou) {
      setTone("friendly");
      setMessage(
        buildReminderMessage({
          personName: iou.person.name,
          amountMinor: iou.outstandingMinor,
          currency: iou.currency,
          direction: iou.direction,
          dueDate: iou.dueDate,
          note: iou.note,
          tone: "friendly",
          numberFormatting: preferences?.numberFormatting,
          decimalPrecision: preferences?.decimalPrecision,
        })
      );
    }
  }

  if (!iou) return null;

  const handleToneChange = (nextTone: "friendly" | "neutral") => {
    setTone(nextTone);
    setMessage(
      buildReminderMessage({
        personName: iou.person.name,
        amountMinor: iou.outstandingMinor,
        currency: iou.currency,
        direction: iou.direction,
        dueDate: iou.dueDate,
        note: iou.note,
        tone: nextTone,
        numberFormatting: preferences?.numberFormatting,
        decimalPrecision: preferences?.decimalPrecision,
      })
    );
  };

  const { smsHref, whatsappHref } = buildShareUrls({
    contact: iou.person.contact,
    message,
  });

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(message);
      toast.success("Reminder copied to clipboard");
    } catch {
      toast.error("Unable to copy automatically");
    }
  };

  const handleNativeShare = async () => {
    if (typeof navigator !== "undefined" && typeof navigator.share === "function") {
      try {
        await navigator.share({
          title: `Reminder for ${iou.person.name}`,
          text: message,
        });
        return;
      } catch {
        // User cancelled share or unavailable
      }
    }
    await handleCopy();
  };

  const handleSnooze = async (days: number) => {
    setIsSnoozing(true);
    try {
      const updated = await snoozeIouAction(iou.id, days);
      toast.success(`Snoozed reminder for ${days} days`);
      onOpenChange(false);
      onSnoozed?.(updated);
    } catch (err: any) {
      toast.error(err?.message || "Failed to snooze reminder");
    } finally {
      setIsSnoozing(false);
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
          <SheetTitle className="text-lg">Send Reminder</SheetTitle>
          <SheetDescription>
            {iou.person.name} ·{" "}
            <span className="font-semibold text-foreground">
              <Money cents={iou.outstandingMinor} currency={iou.currency} absolute />
            </span>
          </SheetDescription>
        </SheetHeader>

        <div className="flex-1 overflow-y-auto px-6 py-5 space-y-4">
          <div className="space-y-1.5">
            <span className="block text-xs font-medium text-muted-foreground uppercase tracking-wide">
              Tone
            </span>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => handleToneChange("friendly")}
                className={cn(
                  "min-h-[44px] rounded-xl text-sm font-medium border transition-colors cursor-pointer",
                  tone === "friendly"
                    ? "bg-primary text-primary-foreground border-primary"
                    : "bg-background text-muted-foreground border-border hover:text-foreground"
                )}
              >
                Friendly
              </button>
              <button
                type="button"
                onClick={() => handleToneChange("neutral")}
                className={cn(
                  "min-h-[44px] rounded-xl text-sm font-medium border transition-colors cursor-pointer",
                  tone === "neutral"
                    ? "bg-primary text-primary-foreground border-primary"
                    : "bg-background text-muted-foreground border-border hover:text-foreground"
                )}
              >
                Neutral
              </button>
            </div>
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="reminder-message"
              className="block text-sm font-medium text-foreground"
            >
              Message (editable)
            </label>
            <textarea
              id="reminder-message"
              rows={4}
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              className="w-full rounded-xl border border-border bg-background/80 p-3 text-sm text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            />
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <Button
              type="button"
              variant="outline"
              onClick={handleNativeShare}
              className="min-h-[44px] rounded-xl gap-2 cursor-pointer"
            >
              <Share2 size={15} />
              Share / Copy
            </Button>
            <Button
              type="button"
              variant="outline"
              onClick={handleCopy}
              className="min-h-[44px] rounded-xl gap-2 cursor-pointer"
            >
              <Copy size={15} />
              Copy Text
            </Button>
            <a
              href={whatsappHref}
              target="_blank"
              rel="noopener noreferrer"
              className="min-h-[44px] rounded-xl border border-border bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-500/20 text-sm font-medium inline-flex items-center justify-center gap-2 transition-colors"
            >
              <Send size={15} />
              WhatsApp
            </a>
            <a
              href={smsHref}
              className="min-h-[44px] rounded-xl border border-border bg-sky-500/10 text-sky-700 dark:text-sky-300 hover:bg-sky-500/20 text-sm font-medium inline-flex items-center justify-center gap-2 transition-colors"
            >
              <MessageSquare size={15} />
              SMS
            </a>
          </div>

          <div className="pt-2 border-t border-border/60 space-y-2">
            <span className="flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
              <Clock size={13} />
              Not ready yet? Snooze reminder
            </span>
            <div className="flex items-center gap-2">
              <Button
                type="button"
                variant="ghost"
                size="sm"
                disabled={isSnoozing}
                onClick={() => handleSnooze(3)}
                className="min-h-[44px] rounded-xl border border-border/70 px-3 text-xs cursor-pointer"
              >
                Snooze 3 days
              </Button>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                disabled={isSnoozing}
                onClick={() => handleSnooze(7)}
                className="min-h-[44px] rounded-xl border border-border/70 px-3 text-xs cursor-pointer"
              >
                Snooze 7 days
              </Button>
            </div>
          </div>
        </div>
      </SheetContent>
    </Sheet>
  );
}
