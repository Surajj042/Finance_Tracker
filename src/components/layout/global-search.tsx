"use client";

import React, { useState, useEffect, useMemo, useCallback, useRef } from "react";
import { useRouter } from "next/navigation";
import { Search, Zap } from "lucide-react";
import { toast } from "sonner";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { useTheme } from "next-themes";
import { useNavPlacement, useQuickActions } from "@/components/layout/nav-shell";
import { usePrivacy } from "@/hooks/use-privacy";
import { usePreferences } from "@/components/providers/preferences-provider";
import { useNavPresets } from "@/components/presets/presets-context";
import { formatMoney } from "@/lib/currency";
import { dateOnlyToLocalNoonISO } from "@/lib/financial";
import { parseQuickAdd } from "@/lib/quick-add/parser";
import { loadLearnedMappings } from "@/lib/quick-add/learning";
import { quickSaveTransactions, deleteTransactions } from "@/app/(workspace)/dashboard/actions";
import { cn } from "@/lib/utils";
import { SearchItem, buildSearchItems } from "./global-search-registry";

interface GlobalSearchProps {
  variant?: "top" | "sidebar" | "icon";
  className?: string;
}

export function GlobalSearch({ variant = "top", className }: GlobalSearchProps = {}) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [selectedIndex, setSelectedIndex] = useState(0);
  const router = useRouter();
  const { theme, setTheme } = useTheme();
  const { navPlacement, setNavPlacement } = useNavPlacement();
  const { openAddTransaction, openAddGoal, accounts = [], categories = [] } = useQuickActions();
  const { isPrivacyMode, togglePrivacyMode } = usePrivacy();
  const { preferences } = usePreferences();
  const { presets, triggerLogPreset } = useNavPresets();
  const isQuickSavingRef = useRef(false);
  const defaultCurrency = preferences?.currency || "NPR";

  const handleOpen = useCallback(() => {
    setQuery("");
    setSelectedIndex(0);
    setOpen(true);
  }, []);

  const handleClose = useCallback(() => {
    setOpen(false);
    setQuery("");
  }, []);

  // Listen for keyboard shortcut (Cmd+K / Ctrl+K)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key === "k") {
        e.preventDefault();
        setOpen((prev) => !prev);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  const searchItems: SearchItem[] = useMemo(() => {
    return buildSearchItems({
      theme,
      setTheme,
      navPlacement,
      setNavPlacement,
      isPrivacyMode,
      togglePrivacyMode,
      openAddTransaction,
      openAddGoal,
      presets,
      onLogPreset: (preset) => void triggerLogPreset(preset),
      handleClose,
      router,
    });
  }, [theme, setTheme, navPlacement, setNavPlacement, isPrivacyMode, togglePrivacyMode, openAddTransaction, openAddGoal, presets, triggerLogPreset, handleClose, router]);

  const saveParsedQuickAdd = useCallback(
    async (payload: {
      amountCents: number;
      type: "expense" | "income";
      accountId: string;
      accountName: string;
      categoryId: string | null;
      merchant: string;
      date: string;
      currency: string;
    }) => {
      if (isQuickSavingRef.current) return;
      isQuickSavingRef.current = true;
      try {
        const res = await quickSaveTransactions([
          {
            amountCents: payload.amountCents,
            type: payload.type,
            accountId: payload.accountId,
            categoryId: payload.categoryId,
            merchant: payload.merchant,
            date: dateOnlyToLocalNoonISO(payload.date),
            currency: payload.currency,
          },
        ]);
        const desc = isPrivacyMode
          ? `${payload.accountName} • Amount hidden`
          : `${formatMoney(payload.amountCents, { currency: payload.currency })} • ${payload.accountName}`;
        toast.success(`Saved ${payload.merchant}`, {
          description: desc,
          action: res.ids.length
            ? {
                label: "Undo",
                onClick: () => {
                  void deleteTransactions(res.ids).then(() => {
                    toast.info(`Undid ${payload.merchant}`);
                    router.refresh();
                  });
                },
              }
            : undefined,
        });
        router.refresh();
      } catch (err: unknown) {
        toast.error(err instanceof Error ? err.message : "Could not save transaction");
      } finally {
        isQuickSavingRef.current = false;
      }
    },
    [isPrivacyMode, router]
  );

  const quickAddEntry = useMemo(() => {
    const trimmed = query.trim();
    if (!open || !trimmed || accounts.length === 0) return null;

    const activeAccounts = accounts.filter((a: any) => !a.isArchived);
    const pool = activeAccounts.length > 0 ? activeAccounts : accounts;
    const learned = typeof window !== "undefined" ? loadLearnedMappings() : {};
    const parsed = parseQuickAdd(trimmed, {
      accounts: pool,
      categories,
      defaultCurrency,
      learnedMappings: learned,
    });

    const amountCents = parsed.amount.value;
    const merchant = parsed.merchant.value.trim();
    if (!amountCents || amountCents <= 0 || !merchant) return null;

    const resolvedAccount = parsed.account.value
      ? pool.find((a: any) => a.id === parsed.account.value?.id) || pool[0]
      : pool[0];
    if (!resolvedAccount) return null;

    const amountDisplay = isPrivacyMode
      ? "Amount hidden"
      : formatMoney(amountCents, { currency: parsed.currency });
    const catName = parsed.category.value?.name;

    const item: SearchItem = {
      id: "quick-add-cmdk",
      title: `⚡ Quick add: ${merchant} • ${amountDisplay}`,
      description: `${parsed.type.value === "income" ? "Income" : "Expense"} • ${resolvedAccount.name}${catName ? ` • ${catName}` : ""} • ${parsed.date.value}`,
      category: "Actions",
      icon: Zap,
    };

    return {
      item,
      payload: {
        amountCents,
        type: parsed.type.value,
        accountId: resolvedAccount.id,
        accountName: resolvedAccount.name,
        categoryId: parsed.category.value?.id || null,
        merchant,
        date: parsed.date.value,
        currency: parsed.currency,
      },
    };
  }, [open, query, accounts, categories, defaultCurrency, isPrivacyMode]);

  const filteredItems = useMemo(() => {
    const base = !query.trim()
      ? searchItems
      : searchItems.filter((item) => {
          const q = query.toLowerCase().trim();
          const inTitle = item.title.toLowerCase().includes(q);
          const inDesc = item.description.toLowerCase().includes(q);
          const inKeywords = item.keywords?.some((k) => k.toLowerCase().includes(q));
          return inTitle || inDesc || inKeywords;
        });
    return quickAddEntry ? [quickAddEntry.item, ...base] : base;
  }, [searchItems, query, quickAddEntry]);

  const handleSelect = (item: SearchItem) => {
    handleClose();
    if (item.id === "quick-add-cmdk" && quickAddEntry) {
      void saveParsedQuickAdd(quickAddEntry.payload);
    } else if (item.action) {
      item.action();
    } else if (item.href) {
      router.push(item.href);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setSelectedIndex((prev) => (prev + 1) % Math.max(1, filteredItems.length));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setSelectedIndex((prev) => (prev - 1 + filteredItems.length) % Math.max(1, filteredItems.length));
    } else if (e.key === "Enter" && filteredItems[selectedIndex]) {
      e.preventDefault();
      handleSelect(filteredItems[selectedIndex]);
    }
  };

  return (
    <>
      {/* Sidebar Variant Trigger (Full Width) */}
      {variant === "sidebar" && (
        <button
          type="button"
          onClick={handleOpen}
          className={cn(
            "w-full flex items-center justify-between px-3 py-2 text-xs text-muted-foreground bg-accent/30 hover:bg-accent/60 hover:text-foreground border border-border/70 rounded-lg transition-all cursor-pointer group focus-visible:ring-2 focus-visible:ring-primary focus-visible:outline-none select-none",
            className
          )}
        >
          <div className="flex items-center gap-2">
            <Search size={14} className="text-muted-foreground group-hover:text-foreground transition-colors" aria-hidden="true" />
            <span className="font-normal text-muted-foreground/90">
              <span className="sr-only">Search navigation and actions </span>Search...
            </span>
          </div>
          <kbd className="inline-flex items-center gap-0.5 text-[10px] font-mono bg-background/80 border border-border/80 px-1.5 py-0.5 rounded text-muted-foreground shadow-xs">
            <span className="text-[11px]">⌘</span>K
          </kbd>
        </button>
      )}

      {/* Icon-Only Variant Trigger */}
      {variant === "icon" && (
        <button
          type="button"
          onClick={handleOpen}
          data-touch-icon="true"
          aria-label="Search navigation and actions"
          className={cn(
            "flex items-center justify-center w-9 h-9 min-h-[44px] min-w-[44px] lg:min-h-0 lg:min-w-0 rounded-full text-muted-foreground hover:text-foreground hover:bg-accent/60 transition-colors cursor-pointer focus-visible:ring-2 focus-visible:ring-primary focus-visible:outline-none select-none shrink-0",
            className
          )}
        >
          <Search size={16} />
        </button>
      )}

      {/* Default Top-Nav Trigger (Desktop pill + Mobile icon) */}
      {variant === "top" && (
        <>
          <button
            type="button"
            onClick={handleOpen}
            className={cn(
              "hidden lg:flex items-center gap-2.5 px-3 py-1.5 text-xs text-muted-foreground bg-accent/40 hover:bg-accent/70 hover:text-foreground border border-border/80 rounded-lg transition-all cursor-pointer group focus-visible:ring-2 focus-visible:ring-primary focus-visible:outline-none select-none",
              className
            )}
          >
            <Search size={14} className="text-muted-foreground group-hover:text-foreground transition-colors" aria-hidden="true" />
            <span className="font-normal text-muted-foreground/90">
              <span className="sr-only">Search navigation and actions </span>Search...
            </span>
            <kbd className="inline-flex items-center gap-0.5 text-[10px] font-mono bg-background/80 border border-border/80 px-1.5 py-0.5 rounded text-muted-foreground shadow-xs">
              <span className="text-[11px]">⌘</span>K
            </kbd>
          </button>

          <button
            type="button"
            onClick={handleOpen}
            data-touch-icon="true"
            aria-label="Search navigation and actions"
            className="lg:hidden flex items-center justify-center w-9 h-9 min-h-[44px] min-w-[44px] rounded-full text-muted-foreground hover:text-foreground hover:bg-accent/50 transition-colors cursor-pointer focus-visible:ring-2 focus-visible:ring-primary focus-visible:outline-none select-none shrink-0"
          >
            <Search size={17} />
          </button>
        </>
      )}

      {/* Search Modal */}
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent 
          showCloseButton={false}
          className="p-0 overflow-hidden max-w-xl border-border bg-card shadow-2xl rounded-2xl top-[20%] translate-y-0"
        >
          <DialogTitle className="sr-only">Quick Search</DialogTitle>
          <div className="flex items-center gap-3 px-4 py-3.5 border-b border-border/70 bg-muted/20">
            <Search size={18} className="text-muted-foreground shrink-0" />
            <input
              type="text"
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                setSelectedIndex(0);
              }}
              onKeyDown={handleKeyDown}
              placeholder='Search sections, actions, or type "coffee 120" to add...'
              className="w-full bg-transparent text-base lg:text-sm text-foreground placeholder:text-muted-foreground/70 outline-none border-none ring-0"
              autoFocus
            />
            <button
              type="button"
              onClick={handleClose}
              className="cursor-pointer focus:outline-none"
              title="Close search (Esc)"
              aria-label="Close search"
            >
              <kbd className="text-[10px] font-mono bg-background hover:bg-accent border border-border/80 px-1.5 py-0.5 rounded text-muted-foreground hover:text-foreground shadow-xs shrink-0 transition-colors">
                ESC
              </kbd>
            </button>
          </div>

          <div className="max-h-[380px] overflow-y-auto p-2 space-y-1">
            {filteredItems.length === 0 ? (
              <div className="py-12 text-center text-sm text-muted-foreground">
                <Search size={28} className="mx-auto mb-2 opacity-30" />
                <p>No results found for &ldquo;{query}&rdquo;</p>
                <p className="text-xs text-muted-foreground/80 mt-1">Try searching for overview, transactions, or theme</p>
              </div>
            ) : (
              filteredItems.map((item, index) => {
                const Icon = item.icon;
                const isSelected = index === selectedIndex;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => handleSelect(item)}
                    onMouseEnter={() => setSelectedIndex(index)}
                    className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-left transition-colors cursor-pointer ${
                      isSelected
                        ? "bg-primary text-primary-foreground shadow-xs"
                        : "hover:bg-accent/60 text-foreground"
                    }`}
                  >
                    <div className={`p-2 rounded-lg shrink-0 ${
                      isSelected 
                        ? "bg-primary-foreground/15 text-primary-foreground" 
                        : "bg-accent/80 text-muted-foreground"
                    }`}>
                      <Icon size={16} />
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="text-sm font-medium truncate">{item.title}</span>
                        <span className={`text-[10px] px-1.5 py-0.2 rounded font-medium ${
                          isSelected
                            ? "bg-primary-foreground/20 text-primary-foreground"
                            : "bg-muted text-muted-foreground"
                        }`}>
                          {item.category}
                        </span>
                      </div>
                      <p className={`text-xs truncate mt-0.5 ${
                        isSelected ? "text-primary-foreground/80" : "text-muted-foreground"
                      }`}>
                        {item.description}
                      </p>
                    </div>
                  </button>
                );
              })
            )}
          </div>

          <div className="px-4 py-2.5 border-t border-border/60 bg-muted/15 flex items-center justify-between text-[11px] text-muted-foreground">
            <div className="flex items-center gap-3">
              <span><kbd className="font-mono bg-background border px-1 rounded text-[10px]">↑</kbd> <kbd className="font-mono bg-background border px-1 rounded text-[10px]">↓</kbd> Navigate</span>
              <span><kbd className="font-mono bg-background border px-1 rounded text-[10px]">↵</kbd> Select</span>
            </div>
            <span>{filteredItems.length} results</span>
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}
