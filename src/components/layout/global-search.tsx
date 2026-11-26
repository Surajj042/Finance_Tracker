"use client";

import React, { useState, useEffect, useMemo, useCallback } from "react";
import { useRouter } from "next/navigation";
import { Search } from "lucide-react";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { useTheme } from "next-themes";
import { useNavPlacement, useQuickActions } from "@/components/layout/nav-shell";
import { usePrivacy } from "@/hooks/use-privacy";
import { useNavPresets } from "@/components/presets/presets-context";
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
  const { openAddTransaction, openAddGoal } = useQuickActions();
  const { isPrivacyMode, togglePrivacyMode } = usePrivacy();
  const { presets, triggerLogPreset } = useNavPresets();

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

  const filteredItems = useMemo(() => {
    if (!query.trim()) return searchItems;
    const q = query.toLowerCase().trim();
    return searchItems.filter((item) => {
      const inTitle = item.title.toLowerCase().includes(q);
      const inDesc = item.description.toLowerCase().includes(q);
      const inKeywords = item.keywords?.some((k) => k.toLowerCase().includes(q));
      return inTitle || inDesc || inKeywords;
    });
  }, [searchItems, query]);

  const handleSelect = (item: SearchItem) => {
    handleClose();
    if (item.action) {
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
          aria-label="Search navigation and actions"
          className={cn(
            "w-full flex items-center justify-between px-3 py-2 text-xs text-muted-foreground bg-accent/30 hover:bg-accent/60 hover:text-foreground border border-border/70 rounded-lg transition-all cursor-pointer group focus-visible:ring-2 focus-visible:ring-primary focus-visible:outline-none select-none",
            className
          )}
        >
          <div className="flex items-center gap-2">
            <Search size={14} className="text-muted-foreground group-hover:text-foreground transition-colors" />
            <span className="font-normal text-muted-foreground/90">Search...</span>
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
          aria-label="Search navigation and actions"
          className={cn(
            "flex items-center justify-center w-9 h-9 rounded-full text-muted-foreground hover:text-foreground hover:bg-accent/60 transition-colors cursor-pointer focus-visible:ring-2 focus-visible:ring-primary focus-visible:outline-none select-none",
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
            aria-label="Search navigation and actions"
            className={cn(
              "hidden lg:flex items-center gap-2.5 px-3 py-1.5 text-xs text-muted-foreground bg-accent/40 hover:bg-accent/70 hover:text-foreground border border-border/80 rounded-lg transition-all cursor-pointer group focus-visible:ring-2 focus-visible:ring-primary focus-visible:outline-none select-none",
              className
            )}
          >
            <Search size={14} className="text-muted-foreground group-hover:text-foreground transition-colors" />
            <span className="font-normal text-muted-foreground/90">Search...</span>
            <kbd className="inline-flex items-center gap-0.5 text-[10px] font-mono bg-background/80 border border-border/80 px-1.5 py-0.5 rounded text-muted-foreground shadow-xs">
              <span className="text-[11px]">⌘</span>K
            </kbd>
          </button>

          <button
            type="button"
            onClick={handleOpen}
            aria-label="Search navigation and actions"
            className="lg:hidden flex items-center justify-center w-9 h-9 rounded-full text-muted-foreground hover:text-foreground hover:bg-accent/50 transition-colors cursor-pointer focus-visible:ring-2 focus-visible:ring-primary focus-visible:outline-none select-none"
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
              placeholder="Search sections, actions, settings..."
              className="w-full bg-transparent text-sm text-foreground placeholder:text-muted-foreground/70 outline-none border-none ring-0"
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
