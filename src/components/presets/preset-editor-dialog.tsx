"use client";

import React, { useMemo, useState } from "react";
import { Check, Loader2, Pin } from "lucide-react";
import { toast } from "sonner";
import { cn } from "cn";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { SUPPORTED_CURRENCIES } from "@/lib/currency";
import { fromMinorUnits, toMinorUnits } from "@/lib/financial";
import {
  MAX_PINNED_PRESETS,
  PRESET_COLOR_PALETTE,
  PRESET_EMOJI_OPTIONS,
  type PresetItem,
} from "@/lib/presets";
import { savePresetAction } from "@/app/(workspace)/dashboard/actions";
import { usePreferences } from "@/components/providers/preferences-provider";

export interface PresetDraft {
  id?: string;
  label: string;
  amountMinor: number;
  currency: string;
  type: "expense" | "income";
  categoryId: string | null;
  accountId: string;
  merchant: string;
  notes: string;
  tags: string[];
  icon: string | null;
  color: string | null;
  pinned: boolean;
  sortOrder?: number;
}

interface PresetEditorDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  accounts: Array<{ id: string; name: string; type?: string; isArchived?: boolean }>;
  categories: Array<{ id: string; name: string; type: string; icon?: string | null; color?: string | null }>;
  initialDraft?: Partial<PresetDraft> | null;
  pinnedCount: number;
  onSaved?: (preset: PresetItem) => void;
}

export function PresetEditorDialog({
  open,
  onOpenChange,
  accounts,
  categories,
  initialDraft,
  pinnedCount,
  onSaved,
}: PresetEditorDialogProps) {
  const prefsCtx = usePreferences() as Partial<ReturnType<typeof usePreferences>> | undefined;
  const defaultCurrency = prefsCtx?.preferences?.currency || "NPR";

  const activeAccounts = useMemo(() => {
    const openAcc = accounts.filter((a) => !a.isArchived);
    return openAcc.length > 0 ? openAcc : accounts;
  }, [accounts]);

  const [label, setLabel] = useState("");
  const [amountMajor, setAmountMajor] = useState("");
  const [currency, setCurrency] = useState(defaultCurrency);
  const [txType, setTxType] = useState<"expense" | "income">("expense");
  const [accountId, setAccountId] = useState("");
  const [categoryId, setCategoryId] = useState<string>("");
  const [merchant, setMerchant] = useState("");
  const [notes, setNotes] = useState("");
  const [tagsText, setTagsText] = useState("");
  const [icon, setIcon] = useState<string>("☕");
  const [color, setColor] = useState<string>("");
  const [pinned, setPinned] = useState(true);
  const [isSaving, setIsSaving] = useState(false);

  const [prevKey, setPrevKey] = useState("");
  const syncKey = open ? `${initialDraft?.id || "new"}-${initialDraft?.label || ""}-${initialDraft?.amountMinor || 0}` : "closed";
  if (syncKey !== prevKey) {
    setPrevKey(syncKey);
    if (open) {
      const initType = initialDraft?.type || "expense";
      const validCats = categories.filter((c) => c.type === initType);
      const fallbackCat = validCats[0]?.id || "";
      setLabel(initialDraft?.label || "");
      setAmountMajor(
        initialDraft?.amountMinor && initialDraft.amountMinor > 0
          ? String(fromMinorUnits(initialDraft.amountMinor))
          : ""
      );
      setCurrency(initialDraft?.currency || defaultCurrency);
      setTxType(initType);
      setAccountId(initialDraft?.accountId || activeAccounts[0]?.id || "");
      setCategoryId(initialDraft?.categoryId !== undefined ? (initialDraft.categoryId || "") : fallbackCat);
      setMerchant(initialDraft?.merchant || "");
      setNotes(initialDraft?.notes || "");
      setTagsText((initialDraft?.tags || []).join(", "));
      setIcon(initialDraft?.icon || "☕");
      setColor(initialDraft?.color || "");
      setPinned(
        initialDraft?.pinned !== undefined
          ? initialDraft.pinned
          : pinnedCount < MAX_PINNED_PRESETS
      );
    }
  }

  const typedCategories = useMemo(
    () => categories.filter((c) => c.type === txType),
    [categories, txType]
  );

  const isEditingExistingPinned = Boolean(initialDraft?.id && initialDraft?.pinned);
  const pinLimitReached = !isEditingExistingPinned && pinnedCount >= MAX_PINNED_PRESETS;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSaving) return;

    const cleanLabel = label.trim();
    const numericAmt = Number(amountMajor);
    if (!cleanLabel) {
      toast.error("Preset label is required");
      return;
    }
    if (!Number.isFinite(numericAmt) || numericAmt <= 0) {
      toast.error("Enter a valid positive amount");
      return;
    }
    if (!accountId) {
      toast.error("Please select an account");
      return;
    }
    if (pinned && pinLimitReached) {
      toast.error(`Limit reached: only ${MAX_PINNED_PRESETS} presets can be pinned on Dashboard.`);
      return;
    }

    const tags = tagsText
      .split(",")
      .map((t) => t.trim().replace(/^#/, ""))
      .filter(Boolean);

    try {
      setIsSaving(true);
      const saved = await savePresetAction({
        id: initialDraft?.id,
        label: cleanLabel,
        amountMinor: toMinorUnits(numericAmt),
        currency,
        type: txType,
        categoryId: categoryId || null,
        accountId,
        merchant: merchant.trim() || cleanLabel,
        notes: notes.trim() || null,
        tags,
        icon: icon.trim() || null,
        color: color || null,
        sortOrder: initialDraft?.sortOrder ?? 0,
        pinned,
      });
      toast.success(initialDraft?.id ? "Preset updated" : "Preset saved");
      onSaved?.(saved);
      onOpenChange(false);
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : "Could not save preset");
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{initialDraft?.id ? "Edit Preset" : "Create One-Tap Preset"}</DialogTitle>
          <DialogDescription>
            Log frequent identical expenses or income in one tap with its own currency and category.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-3.5">
          <div className="grid grid-cols-2 gap-2">
            {(["expense", "income"] as const).map((t) => (
              <Button
                key={t}
                type="button"
                variant={txType === t ? "default" : "outline"}
                className="min-h-[44px] sm:min-h-[36px] capitalize cursor-pointer"
                onClick={() => {
                  setTxType(t);
                  const first = categories.find((c) => c.type === t);
                  if (first) setCategoryId(first.id);
                }}
              >
                {t}
              </Button>
            ))}
          </div>

          <div className="space-y-1.5">
            <label htmlFor="preset-label" className="text-xs font-medium text-foreground">
              Label
            </label>
            <Input
              id="preset-label"
              value={label}
              onChange={(e) => setLabel(e.target.value)}
              placeholder="e.g. Morning Coffee, Bus Commute, Parking"
              maxLength={60}
              required
              className="min-h-[44px] sm:min-h-[38px]"
            />
          </div>

          <div className="grid grid-cols-3 gap-2">
            <div className="col-span-2 space-y-1.5">
              <label htmlFor="preset-amount" className="text-xs font-medium text-foreground">
                Amount
              </label>
              <Input
                id="preset-amount"
                type="number"
                inputMode="decimal"
                step="0.01"
                min="0.01"
                value={amountMajor}
                onChange={(e) => setAmountMajor(e.target.value)}
                placeholder="120.00"
                required
                className="min-h-[44px] sm:min-h-[38px]"
              />
            </div>
            <div className="space-y-1.5">
              <label htmlFor="preset-currency" className="text-xs font-medium text-foreground">
                Currency
              </label>
              <select
                id="preset-currency"
                value={currency}
                onChange={(e) => setCurrency(e.target.value)}
                className="w-full min-h-[44px] sm:min-h-[38px] rounded-lg border border-input bg-background px-2.5 text-sm text-foreground"
              >
                {Object.keys(SUPPORTED_CURRENCIES).map((code) => (
                  <option key={code} value={code}>
                    {code}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <div className="space-y-1.5">
              <label htmlFor="preset-account" className="text-xs font-medium text-foreground">
                Account
              </label>
              <select
                id="preset-account"
                value={accountId}
                onChange={(e) => setAccountId(e.target.value)}
                required
                className="w-full min-h-[44px] sm:min-h-[38px] rounded-lg border border-input bg-background px-2.5 text-sm text-foreground"
              >
                {activeAccounts.map((acc) => (
                  <option key={acc.id} value={acc.id}>
                    {acc.name}
                  </option>
                ))}
              </select>
            </div>
            <div className="space-y-1.5">
              <label htmlFor="preset-category" className="text-xs font-medium text-foreground">
                Category
              </label>
              <select
                id="preset-category"
                value={categoryId}
                onChange={(e) => {
                  const nextId = e.target.value;
                  setCategoryId(nextId);
                  const matched = categories.find((c) => c.id === nextId);
                  if (matched?.color && !color) setColor(matched.color);
                }}
                className="w-full min-h-[44px] sm:min-h-[38px] rounded-lg border border-input bg-background px-2.5 text-sm text-foreground"
              >
                <option value="">Uncategorized</option>
                {typedCategories.map((cat) => (
                  <option key={cat.id} value={cat.id}>
                    {cat.name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <div className="space-y-1.5">
              <label htmlFor="preset-merchant" className="text-xs font-medium text-foreground">
                Merchant (optional)
              </label>
              <Input
                id="preset-merchant"
                value={merchant}
                onChange={(e) => setMerchant(e.target.value)}
                placeholder="Defaults to label"
                className="min-h-[44px] sm:min-h-[38px]"
              />
            </div>
            <div className="space-y-1.5">
              <label htmlFor="preset-tags" className="text-xs font-medium text-foreground">
                Tags (comma separated)
              </label>
              <Input
                id="preset-tags"
                value={tagsText}
                onChange={(e) => setTagsText(e.target.value)}
                placeholder="daily, commute"
                className="min-h-[44px] sm:min-h-[38px]"
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <span className="text-xs font-medium text-foreground block">Icon / Emoji</span>
            <div className="flex flex-wrap gap-1.5">
              {PRESET_EMOJI_OPTIONS.map((emoji) => (
                <button
                  key={emoji}
                  type="button"
                  onClick={() => setIcon(emoji)}
                  aria-label={`Select icon ${emoji}`}
                  className={cn(
                    "min-h-[40px] min-w-[40px] rounded-lg border text-base flex items-center justify-center cursor-pointer transition-colors",
                    icon === emoji
                      ? "border-primary bg-primary/15"
                      : "border-border bg-background hover:bg-accent"
                  )}
                >
                  {emoji}
                </button>
              ))}
              <button
                type="button"
                onClick={() => setIcon("")}
                className={cn(
                  "min-h-[40px] px-2.5 rounded-lg border text-xs font-medium cursor-pointer transition-colors",
                  !icon
                    ? "border-primary bg-primary/15 text-primary"
                    : "border-border bg-background text-muted-foreground hover:bg-accent"
                )}
              >
                Category Icon
              </button>
            </div>
          </div>

          <div className="space-y-1.5">
            <span className="text-xs font-medium text-foreground block">Color Accent</span>
            <div className="flex flex-wrap items-center gap-2">
              {PRESET_COLOR_PALETTE.map((swatch) => {
                const selected = color.toLowerCase() === swatch.value.toLowerCase();
                return (
                  <button
                    key={swatch.value}
                    type="button"
                    aria-label={`Color ${swatch.label}`}
                    onClick={() => setColor(selected ? "" : swatch.value)}
                    style={{ backgroundColor: swatch.value }}
                    className={cn(
                      "w-7 h-7 rounded-full flex items-center justify-center cursor-pointer transition-transform",
                      selected ? "ring-2 ring-offset-2 ring-foreground scale-110" : "hover:scale-105"
                    )}
                  >
                    {selected && <Check size={13} className="text-white" strokeWidth={3} />}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="flex items-center justify-between rounded-xl border border-border bg-accent/30 px-3 py-2.5">
            <div className="min-w-0 pr-2">
              <p className="text-xs font-medium text-foreground flex items-center gap-1.5">
                <Pin size={13} className="text-primary shrink-0" />
                Pin to Dashboard strip
              </p>
              <p className="text-[11px] text-muted-foreground">
                {pinLimitReached
                  ? `All ${MAX_PINNED_PRESETS} pinned slots used — unpin one first to pin here.`
                  : `${pinnedCount}/${MAX_PINNED_PRESETS} pinned slots used`}
              </p>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={pinned}
              aria-label="Pin preset to dashboard"
              onClick={() => {
                if (!pinned && pinLimitReached) {
                  toast.error(`You can pin up to ${MAX_PINNED_PRESETS} presets. Unpin one first.`);
                  return;
                }
                setPinned(!pinned);
              }}
              className={cn(
                "relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                pinned ? "bg-primary" : "bg-muted"
              )}
            >
              <span
                className={cn(
                  "pointer-events-none block h-5 w-5 rounded-full bg-background shadow-xs transition-transform",
                  pinned ? "translate-x-5" : "translate-x-0"
                )}
              />
            </button>
          </div>

          <DialogFooter className="pt-2 gap-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
              className="min-h-[44px] sm:min-h-[36px]"
            >
              Cancel
            </Button>
            <Button
              type="submit"
              disabled={isSaving || activeAccounts.length === 0}
              className="min-h-[44px] sm:min-h-[36px] bg-primary text-primary-foreground"
            >
              {isSaving ? (
                <>
                  <Loader2 size={14} className="mr-1.5 animate-spin" />
                  Saving...
                </>
              ) : initialDraft?.id ? (
                "Save Preset"
              ) : (
                "Create Preset"
              )}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
