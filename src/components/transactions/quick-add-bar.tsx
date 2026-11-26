"use client";

import React, { useState, useMemo, useRef, useEffect, useCallback } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import {
  Zap,
  AlertTriangle,
  Check,
  Sparkles,
  Loader2,
  Calendar,
  Tag,
  Wallet,
  Type as TypeIcon,
  FileText,
  SlidersHorizontal,
  Trash2,
  Plus,
  CornerDownLeft,
} from "lucide-react";
import { cn } from "cn";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Money } from "@/components/ui/money";
import { Popover, PopoverTrigger, PopoverContent } from "@/components/ui/popover";
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetDescription } from "@/components/ui/sheet";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog";
import {
  parseQuickAdd,
  parseQuickAddBatch,
  type ParsedQuickAdd,
  type QuickAddAccount,
  type QuickAddCategory,
  type LearnedMerchantMapping,
} from "@/lib/quick-add/parser";
import {
  loadLearnedMappings,
  saveLearnedCorrection,
  buildMergedLearnedMappings,
} from "@/lib/quick-add/learning";
import { fromMinorUnits, toMinorUnits, dateOnlyToLocalNoonISO } from "@/lib/financial";
import { formatMoney } from "@/lib/currency";
import { usePreferences } from "@/components/providers/preferences-provider";
import { usePrivacy } from "@/hooks/use-privacy";
import { quickSaveTransactions, deleteTransactions } from "@/app/dashboard/actions";
import { recordCategoryCorrection, quickParseWithAi } from "@/app/dashboard/actions/ai-actions";
import type { QuickAddTransactionInput } from "@/lib/schemas";

export const QUICK_ADD_AI_STORAGE_KEY = "finspace_quickadd_ai_fallback";

const ROTATING_EXAMPLES = [
  'Quick add: "Coffee 350 cash" or "Internet 1500 bank"',
  'Try "Yesterday groceries 1.5k esewa" or "+5000 freelance"',
  'Try "Last fri dinner 2k card #Dining" or paste multiple lines',
];

type ChipKey = "type" | "merchant" | "amount" | "category" | "account" | "date";

interface QuickAddOverrides {
  type?: "expense" | "income";
  merchant?: string;
  amountCents?: number;
  currency?: string;
  category?: { id: string | null; name: string };
  account?: { id: string; name: string };
  date?: string;
}

interface BatchDraftRow {
  rowId: string;
  raw: string;
  parsed: ParsedQuickAdd;
  type: "expense" | "income";
  merchant: string;
  amountCents: number | null;
  currency: string;
  categoryId: string | null;
  categoryName: string;
  accountId: string;
  accountName: string;
  date: string;
}

export interface QuickAddBarProps {
  accounts: QuickAddAccount[];
  categories: QuickAddCategory[];
  transactions?: Array<{
    merchant?: string | null;
    categoryId?: string | null;
    category_id?: string | null;
    accountId?: string | null;
    account_id?: string | null;
    type?: string;
    transferGroupId?: string | null;
  }>;
  variant?: "bar" | "sheet";
  autoFocus?: boolean;
  onSaved?: (ids: string[], keepOpen?: boolean) => void;
  className?: string;
}

function addDaysYmd(days: number): string {
  const d = new Date();
  d.setDate(d.getDate() + days);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

function formatDateChipLabel(ymd: string): string {
  if (ymd === addDaysYmd(0)) return "Today";
  if (ymd === addDaysYmd(-1)) return "Yesterday";
  if (ymd === addDaysYmd(1)) return "Tomorrow";
  return ymd;
}

function useReducedMotionFlag(): boolean {
  const prefsCtx = usePreferences() as Partial<ReturnType<typeof usePreferences>> | undefined;
  const [osReduced, setOsReduced] = useState(false);

  useEffect(() => {
    if (typeof window === "undefined" || typeof window.matchMedia !== "function") return;
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    const sync = () => setOsReduced(mq.matches);
    sync();
    mq.addEventListener?.("change", sync);
    return () => mq.removeEventListener?.("change", sync);
  }, []);

  return Boolean(osReduced || prefsCtx?.preferences?.reducedMotion);
}

function useIsMobileBreakpoint(): boolean {
  const [isMobile, setIsMobile] = useState(false);

  useEffect(() => {
    if (typeof window === "undefined" || typeof window.matchMedia !== "function") return;
    const mq = window.matchMedia("(max-width: 639px)");
    const sync = () => setIsMobile(mq.matches);
    sync();
    mq.addEventListener?.("change", sync);
    return () => mq.removeEventListener?.("change", sync);
  }, []);

  return isMobile;
}

export function QuickAddBar({
  accounts,
  categories,
  transactions = [],
  variant = "bar",
  autoFocus = false,
  onSaved,
  className,
}: QuickAddBarProps) {
  const router = useRouter();
  const prefsCtx = usePreferences() as Partial<ReturnType<typeof usePreferences>> | undefined;
  const { isPrivacyMode } = usePrivacy();
  const reducedMotion = useReducedMotionFlag();
  const isMobile = useIsMobileBreakpoint();
  const defaultCurrency = prefsCtx?.preferences?.currency || "USD";

  const activeAccounts = useMemo(() => {
    const open = accounts.filter((a) => !a.isArchived);
    return open.length > 0 ? open : accounts;
  }, [accounts]);

  const inputRef = useRef<HTMLInputElement>(null);

  const [input, setInput] = useState("");
  const [isFocused, setIsFocused] = useState(false);
  const [placeholderIdx, setPlaceholderIdx] = useState(0);
  const [overrides, setOverrides] = useState<QuickAddOverrides>({});
  const [activeChip, setActiveChip] = useState<ChipKey | null>(null);
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [isAiBusy, setIsAiBusy] = useState(false);
  const [batchSessionCount, setBatchSessionCount] = useState(0);

  // Learned corrections + opt-in AI setting (strictly default OFF; safe because preview chips only show after user input)
  const [storedMappings, setStoredMappings] = useState<Record<string, LearnedMerchantMapping>>(() =>
    typeof window !== "undefined" ? loadLearnedMappings() : {}
  );
  const [aiFallbackEnabled, setAiFallbackEnabled] = useState<boolean>(() => {
    if (typeof window === "undefined") return false;
    try {
      return localStorage.getItem(QUICK_ADD_AI_STORAGE_KEY) === "true";
    } catch {
      return false;
    }
  });

  // Rotate example placeholder cleanly unless focused, non-empty, or reduced-motion
  useEffect(() => {
    if (reducedMotion || isFocused || input.length > 0) return;
    const id = setInterval(() => {
      setPlaceholderIdx((i) => (i + 1) % ROTATING_EXAMPLES.length);
    }, 4500);
    return () => clearInterval(id);
  }, [reducedMotion, isFocused, input]);

  // Inline editor scratch states (populated on chip open)
  const [draftMerchant, setDraftMerchant] = useState("");
  const [draftAmount, setDraftAmount] = useState("");
  const [draftDate, setDraftDate] = useState("");

  // Multi-line paste review state
  const [batchRows, setBatchRows] = useState<BatchDraftRow[]>([]);
  const [isBatchOpen, setIsBatchOpen] = useState(false);

  const learnedMappings = useMemo(
    () => buildMergedLearnedMappings(transactions, storedMappings),
    [transactions, storedMappings]
  );

  const parsed = useMemo(
    () =>
      parseQuickAdd(input, {
        accounts: activeAccounts,
        categories,
        defaultCurrency,
        learnedMappings,
      }),
    [input, activeAccounts, categories, defaultCurrency, learnedMappings]
  );

  const effectiveType = overrides.type ?? parsed.type.value;
  const effectiveMerchant = overrides.merchant !== undefined ? overrides.merchant : parsed.merchant.value;
  const effectiveAmountCents =
    overrides.amountCents !== undefined ? overrides.amountCents : parsed.amount.value;
  const effectiveCurrency = overrides.currency ?? parsed.currency;
  const effectiveCategory =
    overrides.category !== undefined ? overrides.category : parsed.category.value;
  const effectiveAccount =
    overrides.account !== undefined ? overrides.account : parsed.account.value;
  const effectiveDate = overrides.date ?? parsed.date.value;

  const isAmountMissingOrUncertain =
    effectiveAmountCents === null ||
    effectiveAmountCents <= 0 ||
    (overrides.amountCents === undefined && parsed.amount.confidence < 0.65);
  const isMerchantLow = !effectiveMerchant.trim();
  const isAccountMissingOrUncertain =
    !effectiveAccount || (overrides.account === undefined && parsed.account.confidence < 0.6);
  const isCategoryLow =
    !overrides.category && (parsed.category.confidence < 0.6 || !effectiveCategory?.id);
  const isDateLow = !overrides.date && parsed.date.confidence < 0.75;

  const usableCategories = useMemo(() => {
    const typed = categories.filter((c) => c.type === effectiveType);
    const others = categories.filter((c) => c.type !== effectiveType && c.type !== "transfer");
    return [...typed, ...others];
  }, [categories, effectiveType]);

  const toggleAiFallback = (next: boolean) => {
    setAiFallbackEnabled(next);
    try {
      localStorage.setItem(QUICK_ADD_AI_STORAGE_KEY, String(next));
    } catch {}
  };

  const openChipEditor = (chip: ChipKey) => {
    if (chip === "merchant") {
      setDraftMerchant(effectiveMerchant);
    } else if (chip === "amount") {
      setDraftAmount(effectiveAmountCents !== null ? String(fromMinorUnits(effectiveAmountCents)) : "");
    } else if (chip === "date") {
      setDraftDate(effectiveDate);
    }
    setActiveChip((prev) => (prev === chip ? null : chip));
  };

  const persistCorrection = useCallback(
    (merchantName: string, patch: { categoryId?: string | null; accountId?: string | null }) => {
      const targetMerchant = merchantName.trim();
      if (!targetMerchant) return;
      const next = saveLearnedCorrection(targetMerchant, patch);
      setStoredMappings(next);
      if (patch.categoryId) {
        recordCategoryCorrection(targetMerchant, patch.categoryId).catch(() => {});
      }
    },
    []
  );

  const handleSelectCategory = (cat: { id: string | null; name: string }) => {
    setOverrides((prev) => ({ ...prev, category: cat }));
    if (effectiveMerchant.trim() && cat.id) {
      persistCorrection(effectiveMerchant, { categoryId: cat.id });
    }
    setActiveChip(null);
  };

  const handleSelectAccount = (acc: { id: string; name: string }) => {
    setOverrides((prev) => ({ ...prev, account: acc }));
    if (effectiveMerchant.trim()) {
      persistCorrection(effectiveMerchant, { accountId: acc.id });
    }
    setActiveChip(null);
  };

  const handleInputChange = (val: string) => {
    setInput(val);
    if (!val.trim()) {
      setOverrides({});
      setActiveChip(null);
    }
  };

  const showUndoToast = useCallback(
    (ids: string[], summaryTitle: string, summaryDesc: string) => {
      toast.success(summaryTitle, {
        description: summaryDesc,
        duration: 6000,
        action:
          ids.length > 0
            ? {
                label: "Undo",
                onClick: async () => {
                  try {
                    await deleteTransactions(ids);
                    router.refresh();
                    toast.success(ids.length > 1 ? "Transactions undone" : "Transaction undone");
                  } catch {
                    toast.error("Could not undo transaction");
                  }
                },
              }
            : undefined,
      });
    },
    [router]
  );

  const handleSingleSave = async (keepFocus: boolean) => {
    if (isSaving || !input.trim()) return;

    if (isMerchantLow) {
      openChipEditor("merchant");
      toast.error("Add a merchant or description before saving");
      return;
    }
    if (isAmountMissingOrUncertain) {
      openChipEditor("amount");
      toast.error(parsed.amount.reason || "Confirm transaction amount before saving");
      return;
    }
    if (isAccountMissingOrUncertain || !effectiveAccount) {
      openChipEditor("account");
      toast.error(parsed.account.reason || "Choose which account to record this under");
      return;
    }

    const payload: QuickAddTransactionInput = {
      amountCents: effectiveAmountCents!,
      type: effectiveType,
      accountId: effectiveAccount.id,
      categoryId: effectiveCategory?.id || null,
      merchant: effectiveMerchant.trim(),
      date: dateOnlyToLocalNoonISO(effectiveDate),
      currency: effectiveCurrency,
    };

    try {
      setIsSaving(true);
      const res = await quickSaveTransactions([payload]);

      const desc = isPrivacyMode
        ? `${effectiveAccount.name} • Amount hidden`
        : `${formatMoney(payload.amountCents, { currency: effectiveCurrency })} • ${effectiveAccount.name}`;

      showUndoToast(res.ids, `Saved ${payload.merchant}`, desc);

      setInput("");
      setOverrides({});
      setActiveChip(null);
      if (keepFocus) {
        setBatchSessionCount((c) => c + 1);
        requestAnimationFrame(() => inputRef.current?.focus());
      } else {
        setBatchSessionCount(0);
      }

      router.refresh();
      onSaved?.(res.ids, keepFocus);
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : "Could not save transaction");
    } finally {
      setIsSaving(false);
    }
  };

  const handlePaste = (e: React.ClipboardEvent<HTMLInputElement>) => {
    const pasted = e.clipboardData?.getData("text") || "";
    const lines = pasted
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean);
    if (lines.length < 2) return;

    e.preventDefault();
    const results = parseQuickAddBatch(pasted, {
      accounts: activeAccounts,
      categories,
      defaultCurrency,
      learnedMappings,
    });

    const fallbackAcc = activeAccounts[0] || { id: "", name: "No account" };
    setBatchRows(
      results.map((r, idx) => ({
        rowId: `batch-${idx}-${Date.now()}`,
        raw: r.raw,
        parsed: r,
        type: r.type.value,
        merchant: r.merchant.value,
        amountCents: r.amount.value,
        currency: r.currency,
        categoryId: r.category.value?.id ?? null,
        categoryName: r.category.value?.name ?? "Uncategorized",
        accountId: r.account.value?.id || fallbackAcc.id,
        accountName: r.account.value?.name || fallbackAcc.name,
        date: r.date.value,
      }))
    );
    setIsBatchOpen(true);
  };

  const handleAskAi = async () => {
    if (!input.trim() || isAiBusy) return;
    try {
      setIsAiBusy(true);
      const ai = await quickParseWithAi({
        text: input,
        referenceDate: addDaysYmd(0),
        defaultCurrency,
      });
      if (!ai.aiAvailable) {
        toast.info(ai.reasoning || "AI fallback is not configured on this server.");
        return;
      }
      setOverrides((prev) => ({
        ...prev,
        type: ai.type === "income" || ai.type === "expense" ? ai.type : prev.type,
        merchant: ai.merchant ?? prev.merchant,
        amountCents: ai.amountCents ?? prev.amountCents,
        currency: ai.currency || prev.currency,
        category: ai.categoryId
          ? { id: ai.categoryId, name: ai.categoryName || "Category" }
          : prev.category,
        account: ai.accountId
          ? { id: ai.accountId, name: ai.accountName || "Account" }
          : prev.account,
        date: ai.date || prev.date,
      }));
      toast.success("AI refined transaction fields", { description: ai.reasoning });
    } catch {
      toast.error("AI helper failed — check or tap fields manually");
    } finally {
      setIsAiBusy(false);
    }
  };

  const validBatchRows = useMemo(
    () => batchRows.filter((r) => r.merchant.trim() && r.amountCents && r.amountCents > 0 && r.accountId),
    [batchRows]
  );

  const handleSaveBatch = async () => {
    if (isSaving || validBatchRows.length === 0) return;
    try {
      setIsSaving(true);
      const payload: QuickAddTransactionInput[] = validBatchRows.map((row) => ({
        amountCents: row.amountCents!,
        type: row.type,
        accountId: row.accountId,
        categoryId: row.categoryId,
        merchant: row.merchant.trim(),
        date: dateOnlyToLocalNoonISO(row.date),
        currency: row.currency,
      }));
      const res = await quickSaveTransactions(payload);
      const totalCents = payload.reduce((acc, item) => acc + item.amountCents, 0);
      const desc = isPrivacyMode
        ? `${res.count} items • Amount hidden`
        : `Total ${formatMoney(totalCents, { currency: defaultCurrency })}`;

      showUndoToast(res.ids, `Saved ${res.count} transactions`, desc);
      setBatchRows([]);
      setIsBatchOpen(false);
      setInput("");
      setOverrides({});
      router.refresh();
      onSaved?.(res.ids, false);
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : "Could not save batch transactions");
    } finally {
      setIsSaving(false);
    }
  };

  const renderChipEditorBody = (chip: ChipKey) => {
    switch (chip) {
      case "type":
        return (
          <div className="space-y-2">
            <p className="text-xs font-semibold text-muted-foreground">Transaction Type</p>
            <div className="grid grid-cols-2 gap-2">
              {(["expense", "income"] as const).map((t) => (
                <Button
                  key={t}
                  type="button"
                  variant={effectiveType === t ? "default" : "outline"}
                  className="min-h-[44px] sm:min-h-[36px] capitalize cursor-pointer"
                  onClick={() => {
                    setOverrides((p) => ({ ...p, type: t }));
                    setActiveChip(null);
                  }}
                >
                  {effectiveType === t && <Check size={14} className="mr-1.5" />}
                  {t}
                </Button>
              ))}
            </div>
          </div>
        );

      case "merchant":
        return (
          <div className="space-y-2.5">
            <label htmlFor="qa-edit-merchant" className="block text-xs font-semibold text-muted-foreground">
              Merchant / Description
            </label>
            <Input
              id="qa-edit-merchant"
              value={draftMerchant}
              onChange={(e) => setDraftMerchant(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  setOverrides((p) => ({ ...p, merchant: draftMerchant.trim() }));
                  setActiveChip(null);
                }
              }}
              placeholder="e.g. Coffee, Internet..."
              autoFocus
              className="min-h-[44px] sm:min-h-[38px]"
            />
            <div className="flex justify-end gap-2">
              <Button type="button" variant="ghost" size="sm" onClick={() => setActiveChip(null)}>
                Cancel
              </Button>
              <Button
                type="button"
                size="sm"
                className="min-h-[44px] sm:min-h-[34px]"
                onClick={() => {
                  setOverrides((p) => ({ ...p, merchant: draftMerchant.trim() }));
                  setActiveChip(null);
                }}
              >
                Apply
              </Button>
            </div>
          </div>
        );

      case "amount":
        return (
          <div className="space-y-2.5">
            <label htmlFor="qa-edit-amount" className="block text-xs font-semibold text-muted-foreground">
              Amount ({effectiveCurrency})
            </label>
            {parsed.amount.alternatives.length > 0 && (
              <div className="space-y-1">
                <span className="text-[11px] text-muted-foreground">Detected candidates:</span>
                <div className="flex flex-wrap gap-1.5">
                  {Array.from(
                    new Set(
                      [parsed.amount.value, ...parsed.amount.alternatives].filter(
                        (v): v is number => typeof v === "number" && v > 0
                      )
                    )
                  ).map((centsOption) => (
                    <Button
                      key={centsOption}
                      type="button"
                      size="sm"
                      variant={effectiveAmountCents === centsOption ? "default" : "outline"}
                      className="min-h-[44px] sm:min-h-[32px] text-xs cursor-pointer"
                      onClick={() => {
                        setOverrides((p) => ({ ...p, amountCents: centsOption }));
                        setActiveChip(null);
                      }}
                    >
                      {formatMoney(centsOption, { currency: effectiveCurrency })}
                    </Button>
                  ))}
                </div>
              </div>
            )}
            <Input
              id="qa-edit-amount"
              type="number"
              inputMode="decimal"
              step="0.01"
              min="0.01"
              value={draftAmount}
              onChange={(e) => setDraftAmount(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  const num = Number(draftAmount);
                  if (Number.isFinite(num) && num > 0) {
                    setOverrides((p) => ({ ...p, amountCents: toMinorUnits(num) }));
                    setActiveChip(null);
                  }
                }
              }}
              placeholder="0.00"
              autoFocus
              className="min-h-[44px] sm:min-h-[38px]"
            />
            <div className="flex justify-end gap-2">
              <Button type="button" variant="ghost" size="sm" onClick={() => setActiveChip(null)}>
                Cancel
              </Button>
              <Button
                type="button"
                size="sm"
                className="min-h-[44px] sm:min-h-[34px]"
                onClick={() => {
                  const num = Number(draftAmount);
                  if (Number.isFinite(num) && num > 0) {
                    setOverrides((p) => ({ ...p, amountCents: toMinorUnits(num) }));
                    setActiveChip(null);
                  }
                }}
              >
                Apply
              </Button>
            </div>
          </div>
        );

      case "category":
        return (
          <div className="space-y-2">
            <p className="text-xs font-semibold text-muted-foreground">
              Choose Category {effectiveMerchant ? `for "${effectiveMerchant}"` : ""}
            </p>
            <div className="max-h-60 overflow-y-auto space-y-1 pr-0.5">
              {usableCategories.map((cat) => {
                const selected = effectiveCategory?.id === cat.id;
                return (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => handleSelectCategory({ id: cat.id, name: cat.name })}
                    className={cn(
                      "w-full flex items-center justify-between px-3 py-2 min-h-[44px] sm:min-h-[36px] rounded-lg text-sm text-left cursor-pointer transition-colors",
                      selected
                        ? "bg-primary/15 text-primary font-medium"
                        : "hover:bg-accent text-foreground"
                    )}
                  >
                    <span className="truncate">{cat.name}</span>
                    {selected && <Check size={14} />}
                  </button>
                );
              })}
              <button
                type="button"
                onClick={() => handleSelectCategory({ id: null, name: "Uncategorized" })}
                className={cn(
                  "w-full flex items-center justify-between px-3 py-2 min-h-[44px] sm:min-h-[36px] rounded-lg text-sm text-left cursor-pointer transition-colors",
                  effectiveCategory?.id === null
                    ? "bg-primary/15 text-primary font-medium"
                    : "hover:bg-accent text-muted-foreground"
                )}
              >
                <span>Uncategorized</span>
                {effectiveCategory?.id === null && <Check size={14} />}
              </button>
            </div>
          </div>
        );

      case "account":
        return (
          <div className="space-y-2">
            <p className="text-xs font-semibold text-muted-foreground">
              Choose Account {effectiveMerchant ? `for "${effectiveMerchant}"` : ""}
            </p>
            <div className="max-h-60 overflow-y-auto space-y-1 pr-0.5">
              {activeAccounts.length === 0 ? (
                <p className="text-xs text-muted-foreground py-2">
                  No accounts yet. Create one under Accounts first.
                </p>
              ) : (
                activeAccounts.map((acc) => {
                  const selected = effectiveAccount?.id === acc.id;
                  return (
                    <button
                      key={acc.id}
                      type="button"
                      onClick={() => handleSelectAccount({ id: acc.id, name: acc.name })}
                      className={cn(
                        "w-full flex items-center justify-between px-3 py-2 min-h-[44px] sm:min-h-[36px] rounded-lg text-sm text-left cursor-pointer transition-colors",
                        selected
                          ? "bg-primary/15 text-primary font-medium"
                          : "hover:bg-accent text-foreground"
                      )}
                    >
                      <span className="truncate">{acc.name}</span>
                      {selected && <Check size={14} />}
                    </button>
                  );
                })
              )}
            </div>
          </div>
        );

      case "date":
        return (
          <div className="space-y-2.5">
            <p className="text-xs font-semibold text-muted-foreground">Transaction Date</p>
            <div className="flex flex-wrap gap-1.5">
              {[
                { label: "Today", ymd: addDaysYmd(0) },
                { label: "Yesterday", ymd: addDaysYmd(-1) },
                ...parsed.date.alternatives.map((alt) => ({ label: alt, ymd: alt })),
              ].map((opt) => (
                <Button
                  key={`${opt.label}-${opt.ymd}`}
                  type="button"
                  size="sm"
                  variant={effectiveDate === opt.ymd ? "default" : "outline"}
                  className="min-h-[44px] sm:min-h-[32px] text-xs cursor-pointer"
                  onClick={() => {
                    setOverrides((p) => ({ ...p, date: opt.ymd }));
                    setActiveChip(null);
                  }}
                >
                  {opt.label}
                </Button>
              ))}
            </div>
            <Input
              aria-label="Custom transaction date"
              type="date"
              value={draftDate}
              onChange={(e) => {
                setDraftDate(e.target.value);
                if (e.target.value) {
                  setOverrides((p) => ({ ...p, date: e.target.value }));
                }
              }}
              className="min-h-[44px] sm:min-h-[38px] dark:[color-scheme:dark]"
            />
          </div>
        );
    }
  };

  const renderChip = (
    chipKey: ChipKey,
    content: React.ReactNode,
    opts: {
      isWarning?: boolean;
      icon: React.ReactNode;
      ariaLabel: string;
      title?: string;
    }
  ) => {
    const chipButton = (
      <button
        type="button"
        onClick={isMobile ? () => openChipEditor(chipKey) : undefined}
        aria-label={opts.ariaLabel}
        title={opts.title}
        data-low-confidence={opts.isWarning ? "true" : "false"}
        data-chip={chipKey}
        className={cn(
          "inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium cursor-pointer transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring max-w-full",
          variant === "sheet"
            ? "min-h-[44px] px-3 text-sm sm:text-xs sm:min-h-[36px]"
            : "min-h-[44px] sm:min-h-[34px]",
          opts.isWarning
            ? "border-amber-500/50 bg-amber-500/10 text-amber-600 dark:text-amber-400 hover:bg-amber-500/15"
            : "border-border bg-accent/50 text-foreground hover:bg-accent"
        )}
      >
        <span className="shrink-0 opacity-80">{opts.icon}</span>
        <span className="truncate">{content}</span>
        {opts.isWarning && <AlertTriangle size={12} className="shrink-0" aria-hidden="true" />}
      </button>
    );

    if (isMobile) {
      return <React.Fragment key={chipKey}>{chipButton}</React.Fragment>;
    }

    return (
      <Popover
        key={chipKey}
        open={activeChip === chipKey}
        onOpenChange={(open) => {
          if (open) {
            openChipEditor(chipKey);
          } else if (activeChip === chipKey) {
            setActiveChip(null);
          }
        }}
      >
        <PopoverTrigger asChild>{chipButton}</PopoverTrigger>
        <PopoverContent align="start" className="w-72 p-3">
          {renderChipEditorBody(chipKey)}
        </PopoverContent>
      </Popover>
    );
  };

  const hasText = input.trim().length > 0;
  const settingsPanel = (
    <div className="space-y-2.5">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-xs font-semibold text-foreground">AI Parsing Fallback</p>
          <p className="text-[11px] text-muted-foreground leading-relaxed">
            Off by default. Offline parser runs first; turn this on to show an optional &ldquo;Ask AI&rdquo; button on low-confidence lines.
          </p>
        </div>
        <button
          type="button"
          role="switch"
          aria-checked={aiFallbackEnabled}
          aria-label="Enable optional AI parsing fallback"
          onClick={() => toggleAiFallback(!aiFallbackEnabled)}
          className={cn(
            "relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
            aiFallbackEnabled ? "bg-primary" : "bg-muted"
          )}
        >
          <span
            className={cn(
              "pointer-events-none block h-5 w-5 rounded-full bg-background shadow-xs transition-transform",
              aiFallbackEnabled ? "translate-x-5" : "translate-x-0"
            )}
          />
        </button>
      </div>
    </div>
  );

  return (
    <div
      data-testid={variant === "sheet" ? "quick-add-sheet-bar" : "quick-add-bar"}
      className={cn(
        variant === "sheet"
          ? "rounded-xl border border-primary/30 bg-card/80 p-3 space-y-2.5"
          : "mb-6 rounded-xl border border-border bg-card p-3 sm:p-4 shadow-xs space-y-2.5",
        className
      )}
    >
      <div className="flex items-center gap-2">
        <div className="relative flex-1 min-w-0">
          <Zap
            size={15}
            className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-primary"
            aria-hidden="true"
          />
          <Input
            ref={inputRef}
            type="text"
            autoFocus={autoFocus}
            value={input}
            onChange={(e) => handleInputChange(e.target.value)}
            onFocus={() => setIsFocused(true)}
            onBlur={() => setIsFocused(false)}
            onPaste={handlePaste}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                e.stopPropagation();
                const keepFocus = e.metaKey || e.ctrlKey;
                void handleSingleSave(keepFocus);
              }
            }}
            aria-label="Quick add transaction"
            placeholder={ROTATING_EXAMPLES[placeholderIdx]}
            className="pl-9 pr-3 min-h-[44px] sm:min-h-[40px] text-base sm:text-sm bg-background border-border"
          />
        </div>

        {hasText && aiFallbackEnabled && parsed.needsReview && (
          <Button
            type="button"
            variant="outline"
            onClick={handleAskAi}
            disabled={isAiBusy || isSaving}
            aria-label="Ask AI to parse line"
            className="min-h-[44px] sm:min-h-[40px] shrink-0 gap-1.5 cursor-pointer"
          >
            {isAiBusy ? <Loader2 size={14} className="animate-spin" /> : <Sparkles size={14} />}
            <span className="hidden sm:inline text-xs">Ask AI</span>
          </Button>
        )}

        <Button
          type="button"
          onClick={() => void handleSingleSave(false)}
          disabled={!hasText || isSaving || activeAccounts.length === 0}
          aria-label="Save quick transaction"
          className="min-h-[44px] sm:min-h-[40px] px-3.5 shrink-0 bg-primary text-primary-foreground cursor-pointer gap-1.5"
        >
          {isSaving ? (
            <Loader2 size={15} className="animate-spin" />
          ) : (
            <CornerDownLeft size={15} />
          )}
          <span className="text-xs font-medium">{isSaving ? "Saving..." : "Add"}</span>
        </Button>

        {variant === "bar" && (
          <Popover open={isSettingsOpen} onOpenChange={setIsSettingsOpen}>
            <PopoverTrigger asChild>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                aria-label="Quick add settings"
                title="Quick add settings"
                className="min-h-[44px] min-w-[44px] sm:min-h-[40px] sm:min-w-[40px] shrink-0 text-muted-foreground hover:text-foreground cursor-pointer"
              >
                <SlidersHorizontal size={15} />
              </Button>
            </PopoverTrigger>
            <PopoverContent align="end" className="w-80 p-3.5">
              {settingsPanel}
            </PopoverContent>
          </Popover>
        )}
      </div>

      {/* Live Preview Chips */}
      {hasText ? (
        <div className="space-y-2">
          <div className="flex flex-wrap items-center gap-1.5 sm:gap-2" role="region" aria-label="Parsed transaction preview">
            {renderChip(
              "type",
              <span className={effectiveType === "income" ? "text-emerald-600 dark:text-emerald-400" : ""}>
                {effectiveType === "income" ? "Income" : "Expense"}
              </span>,
              {
                icon: <TypeIcon size={12} />,
                ariaLabel: `Edit type: ${effectiveType}`,
              }
            )}

            {renderChip(
              "merchant",
              effectiveMerchant || "Add merchant",
              {
                isWarning: isMerchantLow,
                icon: <FileText size={12} />,
                ariaLabel: `Edit merchant: ${effectiveMerchant || "missing"}`,
              }
            )}

            {renderChip(
              "amount",
              effectiveAmountCents !== null && effectiveAmountCents > 0 ? (
                <Money cents={effectiveAmountCents} currency={effectiveCurrency} disablePeek />
              ) : (
                "Confirm amount"
              ),
              {
                isWarning: isAmountMissingOrUncertain,
                icon: <Plus size={12} className={effectiveType === "expense" ? "rotate-45" : ""} />,
                ariaLabel: isPrivacyMode
                  ? "Edit amount: amount hidden"
                  : `Edit amount: ${effectiveAmountCents !== null ? `${effectiveCurrency} ${fromMinorUnits(effectiveAmountCents)}` : "missing"}`,
                title: parsed.amount.reason,
              }
            )}

            {renderChip(
              "category",
              effectiveCategory?.name || "Uncategorized",
              {
                isWarning: isCategoryLow,
                icon: <Tag size={12} />,
                ariaLabel: `Edit category: ${effectiveCategory?.name || "Uncategorized"}`,
                title: parsed.category.reason,
              }
            )}

            {renderChip(
              "account",
              effectiveAccount?.name || "Select account",
              {
                isWarning: isAccountMissingOrUncertain,
                icon: <Wallet size={12} />,
                ariaLabel: `Edit account: ${effectiveAccount?.name || "missing"}`,
                title: parsed.account.reason,
              }
            )}

            {renderChip(
              "date",
              formatDateChipLabel(effectiveDate),
              {
                isWarning: isDateLow,
                icon: <Calendar size={12} />,
                ariaLabel: `Edit date: ${effectiveDate}`,
                title: parsed.date.reason,
              }
            )}
          </div>

          {(parsed.warnings.length > 0 &&
            (isAmountMissingOrUncertain || isAccountMissingOrUncertain || isCategoryLow || isDateLow || isMerchantLow)) && (
            <p className="text-[11px] text-amber-600 dark:text-amber-400 flex items-center gap-1.5" role="status">
              <AlertTriangle size={12} className="shrink-0" />
              <span>{parsed.warnings[0]} — tap highlighted chip to confirm.</span>
            </p>
          )}
        </div>
      ) : (
        <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-muted-foreground">
          <span>
            <kbd className="rounded border border-border bg-muted px-1 py-0.5 text-[10px]">Enter</kbd> saves{" "}
            •{" "}
            <kbd className="rounded border border-border bg-muted px-1 py-0.5 text-[10px]">Cmd/Ctrl+Enter</kbd> batch entry{" "}
            • Paste multiple lines
          </span>
          {batchSessionCount > 0 && (
            <span className="text-primary font-medium">
              {batchSessionCount} saved this batch
            </span>
          )}
        </div>
      )}

      {/* Mobile Bottom Sheet for chip editing */}
      {isMobile && (
        <Sheet open={activeChip !== null} onOpenChange={(open) => !open && setActiveChip(null)}>
          <SheetContent variant="modal" className="bg-popover p-4">
            <SheetHeader className="p-0 pb-3">
              <SheetTitle className="text-sm capitalize">
                Edit {activeChip || "field"}
              </SheetTitle>
              <SheetDescription className="text-xs">
                Tap to update — category and account choices are remembered for next time.
              </SheetDescription>
            </SheetHeader>
            {activeChip && renderChipEditorBody(activeChip)}
          </SheetContent>
        </Sheet>
      )}

      {/* Multi-line Batch Review Dialog (centered on desktop, bottom sheet on mobile) */}
      <Dialog open={isBatchOpen} onOpenChange={setIsBatchOpen}>
        <DialogContent className="sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle>Review Pasted Transactions ({batchRows.length})</DialogTitle>
            <DialogDescription>
              Check parsed amounts, categories, and accounts before saving. Low-confidence rows are highlighted.
            </DialogDescription>
          </DialogHeader>

          <div className="max-h-[55dvh] overflow-y-auto space-y-2.5 pr-1">
            {batchRows.map((row) => {
              const rowLow =
                !row.merchant.trim() ||
                !row.amountCents ||
                row.amountCents <= 0 ||
                !row.accountId ||
                row.parsed.needsReview;
              return (
                <div
                  key={row.rowId}
                  className={cn(
                    "rounded-xl border p-3 space-y-2",
                    rowLow ? "border-amber-500/40 bg-amber-500/5" : "border-border bg-card"
                  )}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-mono text-muted-foreground truncate">
                      {row.raw}
                    </span>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon-sm"
                      aria-label={`Remove line ${row.raw}`}
                      onClick={() =>
                        setBatchRows((prev) => prev.filter((item) => item.rowId !== row.rowId))
                      }
                      className="text-muted-foreground hover:text-destructive shrink-0 cursor-pointer"
                    >
                      <Trash2 size={14} />
                    </Button>
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
                    <Input
                      aria-label="Row merchant"
                      value={row.merchant}
                      onChange={(e) =>
                        setBatchRows((prev) =>
                          prev.map((item) =>
                            item.rowId === row.rowId ? { ...item, merchant: e.target.value } : item
                          )
                        )
                      }
                      placeholder="Merchant"
                      className="col-span-2 sm:col-span-1 h-9 text-xs"
                    />
                    <Input
                      aria-label="Row amount"
                      type="number"
                      step="0.01"
                      min="0.01"
                      value={row.amountCents !== null ? String(fromMinorUnits(row.amountCents)) : ""}
                      onChange={(e) => {
                        const val = Number(e.target.value);
                        setBatchRows((prev) =>
                          prev.map((item) =>
                            item.rowId === row.rowId
                              ? { ...item, amountCents: Number.isFinite(val) && val > 0 ? toMinorUnits(val) : null }
                              : item
                          )
                        );
                      }}
                      placeholder="Amount"
                      className="h-9 text-xs"
                    />
                    <select
                      aria-label="Row category"
                      value={row.categoryId || ""}
                      onChange={(e) => {
                        const catId = e.target.value || null;
                        const cat = categories.find((c) => c.id === catId);
                        setBatchRows((prev) =>
                          prev.map((item) =>
                            item.rowId === row.rowId
                              ? { ...item, categoryId: catId, categoryName: cat?.name || "Uncategorized" }
                              : item
                          )
                        );
                      }}
                      className="h-9 rounded-lg border border-input bg-background px-2 text-xs text-foreground"
                    >
                      <option value="">Uncategorized</option>
                      {categories
                        .filter((c) => c.type !== "transfer")
                        .map((c) => (
                          <option key={c.id} value={c.id}>
                            {c.name}
                          </option>
                        ))}
                    </select>
                    <select
                      aria-label="Row account"
                      value={row.accountId}
                      onChange={(e) => {
                        const acc = activeAccounts.find((a) => a.id === e.target.value);
                        setBatchRows((prev) =>
                          prev.map((item) =>
                            item.rowId === row.rowId
                              ? { ...item, accountId: e.target.value, accountName: acc?.name || "" }
                              : item
                          )
                        );
                      }}
                      className="h-9 rounded-lg border border-input bg-background px-2 text-xs text-foreground"
                    >
                      {activeAccounts.map((a) => (
                        <option key={a.id} value={a.id}>
                          {a.name}
                        </option>
                      ))}
                    </select>
                    <Input
                      aria-label="Row date"
                      type="date"
                      value={row.date}
                      onChange={(e) =>
                        setBatchRows((prev) =>
                          prev.map((item) =>
                            item.rowId === row.rowId ? { ...item, date: e.target.value } : item
                          )
                        )
                      }
                      className="h-9 text-xs dark:[color-scheme:dark]"
                    />
                  </div>
                </div>
              );
            })}
          </div>

          <DialogFooter className="gap-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => setIsBatchOpen(false)}
              className="min-h-[44px] sm:min-h-[36px]"
            >
              Cancel
            </Button>
            <Button
              type="button"
              disabled={validBatchRows.length === 0 || isSaving}
              onClick={() => void handleSaveBatch()}
              className="min-h-[44px] sm:min-h-[36px] bg-primary text-primary-foreground"
            >
              {isSaving
                ? "Saving..."
                : `Save ${validBatchRows.length} Transaction${validBatchRows.length === 1 ? "" : "s"}`}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
