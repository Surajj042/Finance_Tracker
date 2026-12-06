"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Check,
  MoreHorizontal,
  Plus,
  Settings2,
  Sparkles,
  Trash2,
  Edit2,
  PinOff,
  DollarSign,
  X,
  Zap,
} from "lucide-react";
import { toast } from "sonner";
import { cn } from "cn";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Money } from "@/components/ui/money";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import {
  DISMISSED_PRESET_SUGGESTIONS_STORAGE_KEY,
  MAX_PINNED_PRESETS,
  detectPresetSuggestions,
  getPresetColor,
  isEmojiIcon,
  type PresetItem,
  type PresetSuggestion,
} from "@/lib/presets";
import { fromMinorUnits, toMinorUnits } from "@/lib/financial";
import { transactionIconMap } from "@/lib/transaction-utils";
import { usePreferences } from "@/components/providers/preferences-provider";
import { useNavPresets } from "@/components/presets/presets-context";
import { PresetEditorDialog, type PresetDraft } from "@/components/presets/preset-editor-dialog";
import {
  deletePresetAction,
  dismissPresetSuggestionAction,
  savePresetAction,
} from "@/app/(workspace)/dashboard/actions";

const LONG_PRESS_MS = 480;

interface PresetStripProps {
  accounts: Array<{ id: string; name: string; type?: string; isArchived?: boolean }>;
  categories: Array<{ id: string; name: string; type: string; icon?: string | null; color?: string | null }>;
  transactions?: Array<{
    merchant?: string | null;
    amount: number;
    type?: string;
    date: string | Date;
    categoryId?: string | null;
    category?: { name?: string | null; icon?: string | null; color?: string | null } | null;
    accountId: string;
    account?: { name?: string | null } | null;
    transferGroupId?: string | null;
  }>;
  dismissedSuggestions?: string[];
  className?: string;
}

export function PresetStrip({
  accounts,
  categories,
  transactions = [],
  dismissedSuggestions = [],
  className,
}: PresetStripProps) {
  const router = useRouter();
  const prefsCtx = usePreferences() as Partial<ReturnType<typeof usePreferences>> | undefined;
  const defaultCurrency = prefsCtx?.preferences?.currency || "NPR";

  const {
    presets,
    setPresets,
    cooldownUntilMap,
    triggerLogPreset,
  } = useNavPresets();

  const [isEditorOpen, setIsEditorOpen] = useState(false);
  const [editorDraft, setEditorDraft] = useState<Partial<PresetDraft> | null>(null);
  const [actionSheetPreset, setActionSheetPreset] = useState<PresetItem | null>(null);
  const [customLogPreset, setCustomLogPreset] = useState<PresetItem | null>(null);
  const [customAmountInput, setCustomAmountInput] = useState("");
  const [isCustomSubmitting, setIsCustomSubmitting] = useState(false);

  const [localDismissedKeys, setLocalDismissedKeys] = useState<string[]>(() => {
    if (typeof window === "undefined") return [];
    try {
      const raw = localStorage.getItem(DISMISSED_PRESET_SUGGESTIONS_STORAGE_KEY);
      const parsed = raw ? JSON.parse(raw) : [];
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  });

  const holdTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const longPressFiredRef = useRef(false);

  const clearHold = () => {
    if (holdTimerRef.current) {
      clearTimeout(holdTimerRef.current);
      holdTimerRef.current = null;
    }
  };

  useEffect(() => clearHold, []);

  const pinnedPresets = useMemo(
    () =>
      presets
        .filter((p) => p.pinned)
        .sort((a, b) => a.sortOrder - b.sortOrder)
        .slice(0, MAX_PINNED_PRESETS),
    [presets]
  );

  const totalPinnedCount = useMemo(
    () => presets.filter((p) => p.pinned).length,
    [presets]
  );

  const dismissedSet = useMemo(
    () => new Set([...dismissedSuggestions, ...localDismissedKeys]),
    [dismissedSuggestions, localDismissedKeys]
  );

  const suggestions = useMemo(() => {
    const mapped = transactions.map((t) => ({
      merchant: t.merchant,
      amount: t.amount,
      type: t.type,
      date: t.date,
      categoryId: t.categoryId,
      categoryName: t.category?.name || null,
      categoryIcon: t.category?.icon || null,
      categoryColor: t.category?.color || null,
      accountId: t.accountId,
      accountName: t.account?.name || null,
      transferGroupId: t.transferGroupId,
    }));
    return detectPresetSuggestions(mapped, presets, dismissedSet, {
      defaultCurrency,
      isMinorUnits: true,
    });
  }, [transactions, presets, dismissedSet, defaultCurrency]);

  const topSuggestion: PresetSuggestion | undefined = suggestions[0];

  const openCustomAmountModal = (preset: PresetItem) => {
    setActionSheetPreset(null);
    setCustomAmountInput(String(fromMinorUnits(preset.amountMinor)));
    setCustomLogPreset(preset);
  };

  const handleOpenEdit = (preset: PresetItem) => {
    setActionSheetPreset(null);
    setEditorDraft({
      id: preset.id,
      label: preset.label,
      amountMinor: preset.amountMinor,
      currency: preset.currency,
      type: preset.type,
      categoryId: preset.categoryId ?? null,
      accountId: preset.accountId,
      merchant: preset.merchant || "",
      notes: preset.notes || "",
      tags: preset.tags || [],
      icon: preset.icon ?? null,
      color: preset.color ?? null,
      pinned: preset.pinned,
      sortOrder: preset.sortOrder,
    });
    setIsEditorOpen(true);
  };

  const handleUnpin = async (preset: PresetItem) => {
    setActionSheetPreset(null);
    try {
      const updated = await savePresetAction({
        id: preset.id,
        label: preset.label,
        amountMinor: preset.amountMinor,
        currency: preset.currency,
        type: preset.type,
        categoryId: preset.categoryId ?? null,
        accountId: preset.accountId,
        merchant: preset.merchant || preset.label,
        notes: preset.notes || null,
        tags: preset.tags || [],
        icon: preset.icon || null,
        color: preset.color || null,
        sortOrder: preset.sortOrder,
        pinned: false,
      });
      setPresets((prev) => prev.map((p) => (p.id === preset.id ? updated : p)));
      toast.success(`Unpinned "${preset.label}"`);
      router.refresh();
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : "Could not unpin preset");
    }
  };

  const handleDeletePreset = async (preset: PresetItem) => {
    setActionSheetPreset(null);
    try {
      await deletePresetAction(preset.id);
      setPresets((prev) => prev.filter((p) => p.id !== preset.id));
      toast.success(`Deleted "${preset.label}"`);
      router.refresh();
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : "Could not delete preset");
    }
  };

  const handleAcceptSuggestion = async (suggestion: PresetSuggestion) => {
    if (totalPinnedCount >= MAX_PINNED_PRESETS) {
      toast.error(`All ${MAX_PINNED_PRESETS} pinned slots are full. Manage presets to make room.`);
      return;
    }
    try {
      const saved = await savePresetAction({
        label: suggestion.label,
        amountMinor: suggestion.amountMinor,
        currency: suggestion.currency,
        type: suggestion.type,
        categoryId: suggestion.categoryId || null,
        accountId: suggestion.accountId,
        merchant: suggestion.merchant,
        notes: null,
        tags: [],
        icon: suggestion.icon || "☕",
        color: suggestion.color || null,
        sortOrder: presets.length,
        pinned: true,
      });
      setPresets((prev) => [...prev, saved]);
      toast.success(`Pinned "${saved.label}" as a 1-tap preset`);
      router.refresh();
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : "Could not create preset");
    }
  };

  const handleDismissSuggestion = async (key: string) => {
    const next = [...localDismissedKeys, key];
    setLocalDismissedKeys(next);
    try {
      localStorage.setItem(DISMISSED_PRESET_SUGGESTIONS_STORAGE_KEY, JSON.stringify(next));
    } catch {}
    dismissPresetSuggestionAction(key).catch(() => {});
  };

  const handleCustomSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!customLogPreset || isCustomSubmitting) return;
    const val = Number(customAmountInput);
    if (!Number.isFinite(val) || val <= 0) {
      toast.error("Enter a positive amount");
      return;
    }
    try {
      setIsCustomSubmitting(true);
      await triggerLogPreset(customLogPreset, { amountMinor: toMinorUnits(val) });
      setCustomLogPreset(null);
    } finally {
      setIsCustomSubmitting(false);
    }
  };

  return (
    <section
      aria-label="One-tap presets"
      data-testid="preset-strip"
      className={cn("mb-6 space-y-2.5", className)}
    >
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <Zap size={15} className="text-primary shrink-0" aria-hidden="true" />
          <h2 className="text-sm font-semibold text-foreground tracking-tight whitespace-nowrap">
            One-Tap Presets
          </h2>
          {presets.length > 0 && (
            <span className="hidden sm:inline text-[11px] text-muted-foreground whitespace-nowrap">
              ({totalPinnedCount}/{MAX_PINNED_PRESETS} pinned)
            </span>
          )}
        </div>
        <div className="flex items-center gap-1.5">
          <Link href="/dashboard/transactions?tab=presets">
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="min-h-[44px] sm:min-h-[32px] text-xs text-muted-foreground hover:text-foreground gap-1 cursor-pointer"
            >
              <Settings2 size={13} />
              Manage
            </Button>
          </Link>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => {
              setEditorDraft({
                currency: defaultCurrency,
                pinned: totalPinnedCount < MAX_PINNED_PRESETS,
              });
              setIsEditorOpen(true);
            }}
            disabled={accounts.length === 0}
            className="min-h-[44px] sm:min-h-[32px] text-xs gap-1 cursor-pointer"
          >
            <Plus size={13} />
            New
          </Button>
        </div>
      </div>

      {/* Recurring pattern suggestion banner */}
      {topSuggestion && (
        <div
          data-testid="preset-suggestion-banner"
          className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-primary/30 bg-primary/5 px-3.5 py-2.5 text-xs"
        >
          <div className="flex items-center gap-2 min-w-0">
            <Sparkles size={14} className="text-primary shrink-0" />
            <span className="text-foreground truncate">
              Logged <strong>{topSuggestion.merchant}</strong> (
              <Money cents={topSuggestion.amountMinor} currency={topSuggestion.currency} disablePeek />)
              {" "}<strong>{topSuggestion.occurrenceCount}x</strong> in 30 days — Pin for 1-tap logging?
            </span>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            <Button
              type="button"
              size="sm"
              onClick={() => void handleAcceptSuggestion(topSuggestion)}
              className="min-h-[44px] sm:min-h-[30px] text-xs bg-primary text-primary-foreground cursor-pointer"
            >
              Pin Preset
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              aria-label="Dismiss preset suggestion"
              onClick={() => void handleDismissSuggestion(topSuggestion.key)}
              className="min-h-[44px] min-w-[44px] sm:min-h-[30px] sm:min-w-[30px] text-muted-foreground hover:text-foreground cursor-pointer"
            >
              <X size={14} />
            </Button>
          </div>
        </div>
      )}

      {/* Pinned Presets Row OR Empty State */}
      {pinnedPresets.length === 0 ? (
        <div
          data-testid="preset-empty-state"
          className="rounded-xl border border-dashed border-border bg-card/60 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
        >
          <div className="space-y-1">
            <p className="text-sm font-medium text-foreground">Pin your first preset</p>
            <p className="text-xs text-muted-foreground">
              Pin 3 to 5 daily expenses like{" "}
              <span className="inline-flex items-center gap-1 rounded-md border border-border bg-accent/50 px-1.5 py-0.5 text-foreground font-medium">
                ☕ Coffee • <Money cents={12000} currency={defaultCurrency} disablePeek />
              </span>{" "}
              to log them in a single tap.
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={accounts.length === 0}
              onClick={() => {
                setEditorDraft({
                  label: "Coffee",
                  amountMinor: 12000,
                  currency: defaultCurrency,
                  type: "expense",
                  categoryId:
                    categories.find((c) => /dining|coffee|food/i.test(c.name) && c.type === "expense")?.id ||
                    categories.find((c) => c.type === "expense")?.id ||
                    null,
                  accountId: accounts[0]?.id || "",
                  merchant: "Coffee",
                  icon: "☕",
                  color: "#F59E0B",
                  pinned: true,
                });
                setIsEditorOpen(true);
              }}
              className="min-h-[44px] sm:min-h-[34px] text-xs cursor-pointer"
            >
              Use Example
            </Button>
            {presets.length > 0 && (
              <Link href="/dashboard/transactions?tab=presets">
                <Button type="button" size="sm" variant="secondary" className="min-h-[44px] sm:min-h-[34px] text-xs cursor-pointer">
                  Pin Saved ({presets.length})
                </Button>
              </Link>
            )}
          </div>
        </div>
      ) : (
        <div
          className={cn(
            "flex overflow-x-auto snap-x snap-mandatory gap-2.5 pb-1 hide-scrollbar",
            "md:grid md:grid-cols-3 lg:grid-cols-5 md:overflow-visible md:pb-0 md:gap-3"
          )}
        >
          {pinnedPresets.map((preset) => {
            const accentColor = getPresetColor(preset);
            const inCooldown = Boolean(cooldownUntilMap[preset.id]);
            const LucideIcon =
              preset.icon && !isEmojiIcon(preset.icon)
                ? transactionIconMap[preset.icon]
                : preset.category?.icon && transactionIconMap[preset.category.icon]
                  ? transactionIconMap[preset.category.icon]
                  : null;

            return (
              <div
                key={preset.id}
                role="group"
                data-preset-id={preset.id}
                className={cn(
                  "relative shrink-0 min-w-[156px] sm:min-w-[168px] md:min-w-0 snap-start rounded-xl border bg-card transition-all overflow-hidden",
                  inCooldown
                    ? "border-emerald-500/60 bg-emerald-500/5"
                    : "border-border hover:border-primary/40 hover:shadow-xs"
                )}
              >
                {/* Left Category Accent Strip */}
                <span
                  aria-hidden="true"
                  className="absolute left-0 top-0 bottom-0 w-1"
                  style={{ backgroundColor: accentColor }}
                />

                <div className="relative flex items-stretch">
                  {/* Primary One-Tap Log Trigger */}
                  <button
                    type="button"
                    data-testid={`preset-tile-${preset.id}`}
                    aria-label={
                      inCooldown
                        ? `${preset.label} logged`
                        : `Log preset ${preset.label}`
                    }
                    onContextMenu={(e) => {
                      e.preventDefault();
                      setActionSheetPreset(preset);
                    }}
                    onPointerDown={(e) => {
                      longPressFiredRef.current = false;
                      if (e.pointerType === "mouse" && e.button !== 0) return;
                      clearHold();
                      holdTimerRef.current = setTimeout(() => {
                        longPressFiredRef.current = true;
                        if (typeof navigator !== "undefined" && typeof navigator.vibrate === "function") {
                          navigator.vibrate(15);
                        }
                        setActionSheetPreset(preset);
                      }, LONG_PRESS_MS);
                    }}
                    onPointerMove={clearHold}
                    onPointerUp={clearHold}
                    onPointerCancel={clearHold}
                    onClick={() => {
                      if (longPressFiredRef.current) {
                        longPressFiredRef.current = false;
                        return;
                      }
                      void triggerLogPreset(preset);
                    }}
                    className="flex-1 min-h-[62px] sm:min-h-[60px] pl-3.5 pr-2.5 py-2.5 flex items-center gap-2.5 text-left cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring active:scale-[0.98] transition-transform min-w-0"
                  >
                    <div
                      className="w-9 h-9 rounded-lg flex items-center justify-center shrink-0 text-base font-medium"
                      style={{
                        backgroundColor: inCooldown ? undefined : `${accentColor}1A`,
                        color: inCooldown ? undefined : accentColor,
                      }}
                    >
                      {inCooldown ? (
                        <Check size={16} className="text-emerald-500" strokeWidth={2.5} />
                      ) : isEmojiIcon(preset.icon) ? (
                        <span aria-hidden="true">{preset.icon}</span>
                      ) : LucideIcon ? (
                        <LucideIcon size={16} aria-hidden="true" />
                      ) : (
                        <Zap size={16} aria-hidden="true" />
                      )}
                    </div>

                    <div className="min-w-0 flex-1">
                      <span className="block pr-7 text-xs sm:text-sm font-medium text-foreground truncate">
                        {inCooldown ? "Logged" : preset.label}
                      </span>
                      <div className="flex items-center justify-between gap-1 mt-0.5 min-w-0">
                        <p className="text-xs text-muted-foreground font-numbers whitespace-nowrap">
                          <Money
                            cents={preset.amountMinor}
                            currency={preset.currency}
                            sign={preset.type === "income" ? "+" : ""}
                            disablePeek
                          />
                        </p>
                        {preset.todayCount >= 1 && (
                          <span
                            data-testid={`preset-today-badge-${preset.id}`}
                            className="shrink-0 rounded-full bg-primary/10 px-1.5 py-0.2 text-[10px] font-semibold text-primary whitespace-nowrap"
                          >
                            x{preset.todayCount} today
                          </span>
                        )}
                      </div>
                    </div>
                  </button>

                  {/* Desktop/Accessible "..." Menu Trigger (anchored top-right so row 2 keeps full width) */}
                  <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                      <button
                        type="button"
                        aria-label={`Preset options for ${preset.label}`}
                        className="absolute right-1 top-1 h-7 w-7 max-sm:h-9 max-sm:w-9 inline-flex items-center justify-center rounded-md text-muted-foreground hover:text-foreground hover:bg-accent/50 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                      >
                        <MoreHorizontal size={14} />
                      </button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="end" className="w-52">
                      <DropdownMenuItem onClick={() => openCustomAmountModal(preset)}>
                        <DollarSign size={14} className="mr-2" />
                        Log custom amount...
                      </DropdownMenuItem>
                      <DropdownMenuItem onClick={() => handleOpenEdit(preset)}>
                        <Edit2 size={14} className="mr-2" />
                        Edit preset
                      </DropdownMenuItem>
                      <DropdownMenuItem onClick={() => void handleUnpin(preset)}>
                        <PinOff size={14} className="mr-2" />
                        Unpin from Dashboard
                      </DropdownMenuItem>
                      <DropdownMenuSeparator />
                      <DropdownMenuItem
                        className="text-destructive focus:text-destructive"
                        onClick={() => void handleDeletePreset(preset)}
                      >
                        <Trash2 size={14} className="mr-2" />
                        Delete preset
                      </DropdownMenuItem>
                    </DropdownMenuContent>
                  </DropdownMenu>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Mobile Long-Press / Context-Menu Bottom Sheet */}
      <Sheet open={actionSheetPreset !== null} onOpenChange={(o) => !o && setActionSheetPreset(null)}>
        <SheetContent variant="modal" className="bg-popover p-4">
          <SheetHeader className="p-0 pb-3">
            <SheetTitle className="text-sm">{actionSheetPreset?.label}</SheetTitle>
            <SheetDescription className="text-xs">
              One-time amount override or preset settings
            </SheetDescription>
          </SheetHeader>
          {actionSheetPreset && (
            <div className="space-y-1.5">
              <Button
                type="button"
                variant="outline"
                className="w-full justify-start min-h-[44px] cursor-pointer"
                onClick={() => openCustomAmountModal(actionSheetPreset)}
              >
                <DollarSign size={15} className="mr-2" />
                Edit amount for this use...
              </Button>
              <Button
                type="button"
                variant="outline"
                className="w-full justify-start min-h-[44px] cursor-pointer"
                onClick={() => handleOpenEdit(actionSheetPreset)}
              >
                <Edit2 size={15} className="mr-2" />
                Edit preset
              </Button>
              <Button
                type="button"
                variant="outline"
                className="w-full justify-start min-h-[44px] cursor-pointer"
                onClick={() => void handleUnpin(actionSheetPreset)}
              >
                <PinOff size={15} className="mr-2" />
                Unpin from Dashboard
              </Button>
              <Button
                type="button"
                variant="destructive"
                className="w-full justify-start min-h-[44px] cursor-pointer"
                onClick={() => void handleDeletePreset(actionSheetPreset)}
              >
                <Trash2 size={15} className="mr-2" />
                Delete preset
              </Button>
            </div>
          )}
        </SheetContent>
      </Sheet>

      {/* One-Time Custom Amount Modal */}
      <Dialog open={customLogPreset !== null} onOpenChange={(o) => !o && setCustomLogPreset(null)}>
        <DialogContent className="sm:max-w-sm">
          <DialogHeader>
            <DialogTitle>Log {customLogPreset?.label} (Custom Amount)</DialogTitle>
            <DialogDescription>
              Updates only this transaction without changing your saved preset.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleCustomSubmit} className="space-y-4">
            <div className="space-y-1.5">
              <label htmlFor="preset-custom-amount" className="text-xs font-medium">
                Amount ({customLogPreset?.currency})
              </label>
              <Input
                id="preset-custom-amount"
                type="number"
                inputMode="decimal"
                step="0.01"
                min="0.01"
                value={customAmountInput}
                onChange={(e) => setCustomAmountInput(e.target.value)}
                autoFocus
                required
                className="min-h-[44px] sm:min-h-[38px]"
              />
            </div>
            <DialogFooter className="gap-2">
              <Button
                type="button"
                variant="outline"
                onClick={() => setCustomLogPreset(null)}
                className="min-h-[44px] sm:min-h-[36px]"
              >
                Cancel
              </Button>
              <Button
                type="submit"
                disabled={isCustomSubmitting}
                className="min-h-[44px] sm:min-h-[36px] bg-primary text-primary-foreground"
              >
                {isCustomSubmitting ? "Logging..." : "Log Once"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Create / Edit Preset Modal */}
      <PresetEditorDialog
        open={isEditorOpen}
        onOpenChange={setIsEditorOpen}
        accounts={accounts}
        categories={categories}
        initialDraft={editorDraft}
        pinnedCount={totalPinnedCount}
        onSaved={(saved) => {
          setPresets((prev) => {
            const exists = prev.some((p) => p.id === saved.id);
            return exists
              ? prev.map((p) => (p.id === saved.id ? saved : p))
              : [...prev, saved];
          });
          router.refresh();
        }}
      />
    </section>
  );
}
