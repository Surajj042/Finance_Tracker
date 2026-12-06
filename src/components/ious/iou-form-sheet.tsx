"use client";

import React, { useMemo, useState } from "react";
import { ArrowDownLeft, ArrowUpRight, Loader2, UserPlus } from "lucide-react";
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
import { SUPPORTED_CURRENCIES, getCurrencySymbol } from "@/lib/currency";
import { parseUserAmount, toMinorUnits } from "@/lib/financial";
import {
  IOU_AVATAR_PALETTE,
  pickAvatarColor,
  type IouDirection,
  type IouRecord,
  type PersonRecord,
} from "@/lib/ious";
import { createIouAction } from "@/app/(workspace)/dashboard/actions/iou-actions";
import { usePreferences } from "@/components/providers/preferences-provider";
import { cn } from "cn";

function todayLocalISO(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

interface IouFormSheetProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  people: PersonRecord[];
  accounts: Array<{ id: string; name: string; type?: string; isArchived?: boolean }>;
  defaultDirection?: IouDirection;
  preselectedPersonId?: string | null;
  onCreated?: (iou: IouRecord) => void;
}

export function IouFormSheet({
  open,
  onOpenChange,
  people,
  accounts,
  defaultDirection = "lent",
  preselectedPersonId = null,
  onCreated,
}: IouFormSheetProps) {
  const { preferences } = usePreferences();
  const defaultCurrency = preferences?.currency || "USD";

  const activeAccounts = useMemo(() => {
    const openAcc = accounts.filter((a) => !a.isArchived);
    return openAcc.length > 0 ? openAcc : accounts;
  }, [accounts]);

  const [direction, setDirection] = useState<IouDirection>(defaultDirection);
  const [useNewPerson, setUseNewPerson] = useState(people.length === 0);
  const [personId, setPersonId] = useState("");
  const [personName, setPersonName] = useState("");
  const [personContact, setPersonContact] = useState("");
  const [avatarColor, setAvatarColor] = useState<string>(IOU_AVATAR_PALETTE[0]);
  const [amountText, setAmountText] = useState("");
  const [currency, setCurrency] = useState(defaultCurrency);
  const [accountId, setAccountId] = useState("");
  const [date, setDate] = useState(todayLocalISO);
  const [dueDate, setDueDate] = useState("");
  const [note, setNote] = useState("");
  const [isSaving, setIsSaving] = useState(false);

  const [prevKey, setPrevKey] = useState("");
  const syncKey = open
    ? `open-${defaultDirection}-${preselectedPersonId || "none"}-${people.length}`
    : "closed";
  if (syncKey !== prevKey) {
    setPrevKey(syncKey);
    if (open) {
      setDirection(defaultDirection);
      const hasPre = Boolean(
        preselectedPersonId && people.some((p) => p.id === preselectedPersonId)
      );
      const shouldNew = people.length === 0;
      setUseNewPerson(shouldNew && !hasPre);
      setPersonId(hasPre ? preselectedPersonId! : people[0]?.id || "");
      setPersonName("");
      setPersonContact("");
      setAvatarColor(IOU_AVATAR_PALETTE[0]);
      setAmountText("");
      setCurrency(defaultCurrency);
      setAccountId(activeAccounts[0]?.id || "none");
      setDate(todayLocalISO());
      setDueDate("");
      setNote("");
    }
  }

  const amountMinor = toMinorUnits(parseUserAmount(amountText));

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (amountMinor <= 0) {
      toast.error("Please enter an amount greater than zero");
      return;
    }
    if (useNewPerson && !personName.trim()) {
      toast.error("Please enter the person's name");
      return;
    }
    if (!useNewPerson && !personId) {
      toast.error("Please choose a person");
      return;
    }

    setIsSaving(true);
    try {
      const recordCash = Boolean(accountId && accountId !== "none");
      const created = await createIouAction({
        personId: useNewPerson ? null : personId,
        personName: useNewPerson ? personName.trim() : undefined,
        personContact: useNewPerson ? personContact.trim() || null : undefined,
        personAvatarColor: useNewPerson
          ? avatarColor || pickAvatarColor(personName)
          : undefined,
        direction,
        principalMinor: amountMinor,
        currency,
        date,
        dueDate: dueDate || null,
        note: note.trim() || null,
        linkedAccountId: recordCash ? accountId : null,
        recordCashMovement: recordCash,
      });
      toast.success(
        direction === "lent"
          ? `Recorded IOU: ${created.person.name} owes you`
          : `Recorded IOU: you owe ${created.person.name}`
      );
      onOpenChange(false);
      onCreated?.(created);
    } catch (err: any) {
      toast.error(err?.message || "Failed to save IOU");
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
        <SheetHeader className="px-4 sm:px-6 pt-4 sm:pt-6 pb-3 sm:pb-4 border-b border-border/60 shrink-0">
          <SheetTitle className="text-lg">New IOU</SheetTitle>
          <SheetDescription>
            Kept separate from your spending and income reports so budgets stay
            accurate.
          </SheetDescription>
        </SheetHeader>

        <form onSubmit={handleSubmit} className="flex-1 flex flex-col min-h-0">
          <div className="flex-1 min-h-0 overflow-y-auto px-4 sm:px-6 py-3 sm:py-5 space-y-3 sm:space-y-4">
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setDirection("lent")}
                className={cn(
                  "min-h-[44px] rounded-xl px-3 text-sm font-medium border flex items-center justify-center gap-1.5 transition-colors cursor-pointer",
                  direction === "lent"
                    ? "bg-primary/12 text-primary border-primary/40"
                    : "bg-background text-muted-foreground border-border hover:text-foreground"
                )}
              >
                <ArrowUpRight size={15} />
                I lent
              </button>
              <button
                type="button"
                onClick={() => setDirection("borrowed")}
                className={cn(
                  "min-h-[44px] rounded-xl px-3 text-sm font-medium border flex items-center justify-center gap-1.5 transition-colors cursor-pointer",
                  direction === "borrowed"
                    ? "bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/40"
                    : "bg-background text-muted-foreground border-border hover:text-foreground"
                )}
              >
                <ArrowDownLeft size={15} />
                I borrowed
              </button>
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <label className="text-sm font-medium text-foreground">
                  Person
                </label>
                {people.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setUseNewPerson((prev) => !prev)}
                    className="text-xs font-medium text-primary hover:underline inline-flex items-center gap-1 min-h-[32px] px-1.5 cursor-pointer"
                  >
                    <UserPlus size={13} />
                    {useNewPerson ? "Choose existing" : "Add new person"}
                  </button>
                )}
              </div>

              {useNewPerson ? (
                <div className="space-y-3 rounded-xl border border-border/70 bg-muted/20 p-3">
                  <Input
                    value={personName}
                    onChange={(e) => {
                      const val = e.target.value;
                      setPersonName(val);
                      if (val.trim()) setAvatarColor(pickAvatarColor(val));
                    }}
                    placeholder="Person's name (e.g. Ram)"
                    maxLength={120}
                    className="h-11 rounded-xl"
                    required
                  />
                  <Input
                    value={personContact}
                    onChange={(e) => setPersonContact(e.target.value)}
                    placeholder="Phone or email (optional, for reminders)"
                    maxLength={120}
                    className="h-11 rounded-xl"
                  />
                  <div className="flex items-center gap-2">
                    <span className="text-xs text-muted-foreground">Color</span>
                    <div className="flex flex-wrap items-center gap-0.5">
                      {IOU_AVATAR_PALETTE.map((hex) => (
                        <button
                          key={hex}
                          type="button"
                          data-swatch="true"
                          aria-label={`Select color ${hex}`}
                          onClick={() => setAvatarColor(hex)}
                          className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-full cursor-pointer group"
                        >
                          <span
                            className={cn(
                              "w-6 h-6 rounded-full transition-transform block",
                              avatarColor === hex &&
                                "ring-2 ring-offset-2 ring-primary scale-110"
                            )}
                            style={{ backgroundColor: hex }}
                          />
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              ) : (
                <Select
                  value={personId}
                  onValueChange={(val) => setPersonId((val as string) || "")}
                >
                  <SelectTrigger className="w-full h-11 rounded-xl">
                    <SelectValue placeholder="Choose person">
                      {(val: any) =>
                        people.find((p) => p.id === val)?.name || "Choose person"
                      }
                    </SelectValue>
                  </SelectTrigger>
                  <SelectContent>
                    {people.map((p) => (
                      <SelectItem key={p.id} value={p.id} label={p.name}>
                        {p.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              )}
            </div>

            <div className="grid grid-cols-[minmax(0,1fr)_96px] sm:grid-cols-[minmax(0,1fr)_110px] gap-2.5">
              <div className="space-y-1.5">
                <label
                  htmlFor="iou-amount"
                  className="block text-sm font-medium text-foreground"
                >
                  Amount
                </label>
                <CurrencyInput
                  id="iou-amount"
                  currencyPrefix={getCurrencySymbol(currency)}
                  value={amountText}
                  onChange={(e) => setAmountText(e.target.value)}
                  placeholder="0.00"
                  className="h-11 rounded-xl"
                  required
                />
              </div>

              <div className="space-y-1.5">
                <label className="block text-sm font-medium text-foreground">
                  Currency
                </label>
                <Select
                  value={currency}
                  onValueChange={(val) => setCurrency((val as string) || defaultCurrency)}
                >
                  <SelectTrigger className="w-full h-11 rounded-xl">
                    <SelectValue>{(val: any) => val}</SelectValue>
                  </SelectTrigger>
                  <SelectContent>
                    {Object.values(SUPPORTED_CURRENCIES).map((c) => (
                      <SelectItem key={c.code} value={c.code} label={c.code}>
                        {c.code} ({c.symbol})
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="space-y-1.5">
              <label className="block text-sm font-medium text-foreground">
                {direction === "lent"
                  ? "Move money out of account"
                  : "Deposit borrowed money into"}
              </label>
              <Select
                value={accountId}
                onValueChange={(val) => setAccountId((val as string) || "none")}
              >
                <SelectTrigger className="w-full h-11 rounded-xl">
                  <SelectValue placeholder="Choose account">
                    {(val: any) =>
                      val === "none"
                        ? "Track only (no account balance change)"
                        : activeAccounts.find((a) => a.id === val)?.name ||
                          "Choose account"
                    }
                  </SelectValue>
                </SelectTrigger>
                <SelectContent>
                  {activeAccounts.map((acc) => (
                    <SelectItem key={acc.id} value={acc.id} label={acc.name}>
                      {acc.name}
                    </SelectItem>
                  ))}
                  <SelectItem
                    value="none"
                    label="Track only (no account balance change)"
                  >
                    Track only (no account balance change)
                  </SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <label
                  htmlFor="iou-date"
                  className="block text-sm font-medium text-foreground"
                >
                  Date
                </label>
                <Input
                  id="iou-date"
                  type="date"
                  value={date}
                  onChange={(e) => setDate(e.target.value)}
                  className="h-11 rounded-xl"
                  required
                />
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="iou-due-date"
                  className="block text-sm font-medium text-foreground"
                >
                  Due date (optional)
                </label>
                <Input
                  id="iou-due-date"
                  type="date"
                  value={dueDate}
                  onChange={(e) => setDueDate(e.target.value)}
                  className="h-11 rounded-xl"
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="iou-note"
                className="block text-sm font-medium text-foreground"
              >
                Note (optional)
              </label>
              <Input
                id="iou-note"
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder="e.g. Dinner split, rent advance"
                maxLength={500}
                className="h-11 rounded-xl"
              />
            </div>
          </div>

          <div className="shrink-0 border-t border-border/60 bg-background px-4 sm:px-6 py-3 sm:py-4 pb-[calc(0.75rem+env(safe-area-inset-bottom))] flex flex-wrap items-center justify-end gap-2 sm:gap-2.5">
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
              disabled={isSaving || amountMinor <= 0}
              className="min-h-[44px] px-5 rounded-xl bg-primary text-primary-foreground cursor-pointer"
            >
              {isSaving ? (
                <span className="inline-flex items-center gap-1.5">
                  <Loader2 size={16} className="animate-spin" />
                  Saving...
                </span>
              ) : (
                "Create IOU"
              )}
            </Button>
          </div>
        </form>
      </SheetContent>
    </Sheet>
  );
}
