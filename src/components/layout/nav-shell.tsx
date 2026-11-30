"use client";

import React, { createContext, useContext, useState, useEffect, useCallback, useMemo } from "react";
import { Sidebar } from "./sidebar";
import { TopNav } from "./top-nav";
import { MobileNav } from "./mobile-nav";
import { TransactionFormSheet } from "@/components/transactions/transaction-form-sheet";
import { AddGoalSheet } from "@/components/modals/add-goal-sheet";
import { FloatingAiAssistant } from "@/components/ai/floating-ai-assistant";
import { PrivacyMobilePillBar } from "@/components/layout/privacy-toggle";
import { PresetsProvider } from "@/components/presets/presets-context";
import type { PresetItem } from "@/lib/presets";
import { usePreferences, PRIVACY_STORAGE_KEY, type PrivacySettingsState } from "@/components/providers/preferences-provider";

type NavPlacement = "side" | "top";

interface NavContextType {
  navPlacement: NavPlacement;
  setNavPlacement: (placement: NavPlacement, persist?: boolean) => void;
  previewNavPlacement: (placement: NavPlacement) => void;
}

const NavContext = createContext<NavContextType>({
  navPlacement: "side",
  setNavPlacement: () => {},
  previewNavPlacement: () => {},
});

export const useNavPlacement = () => useContext(NavContext);

interface QuickActionsContextType {
  openAddTransaction: () => void;
  openAddGoal: () => void;
  accounts?: any[];
  categories?: any[];
}

const QuickActionsContext = createContext<QuickActionsContextType>({
  openAddTransaction: () => {},
  openAddGoal: () => {},
  accounts: [],
  categories: [],
});

export const useQuickActions = () => useContext(QuickActionsContext);

const NavUserContext = createContext<any>(null);

export const useNavUser = () => useContext(NavUserContext);

interface NavShellProps {
  initialPlacement?: NavPlacement;
  initialPrivacy?: Partial<PrivacySettingsState> | null;
  user?: any;
  accounts?: any[];
  categories?: any[];
  presets?: PresetItem[];
  children: React.ReactNode;
}

export function NavShell({ 
  initialPlacement = "side",
  initialPrivacy = null,
  user, 
  accounts = [], 
  categories = [], 
  presets = [],
  children 
}: NavShellProps) {
  const { updateClientPreferences } = usePreferences();
  const [overridePlacement, setOverridePlacement] = useState<NavPlacement | null>(null);
  const [prevInitial, setPrevInitial] = useState(initialPlacement);
  const [isAddTxOpen, setIsAddTxOpen] = useState(false);
  const [isAddGoalOpen, setIsAddGoalOpen] = useState(false);

  // Hydrate DB privacy preferences on first browser visit when localStorage has no local override yet.
  useEffect(() => {
    if (!initialPrivacy) return;
    try {
      const existing = localStorage.getItem(PRIVACY_STORAGE_KEY);
      if (!existing) {
        updateClientPreferences({
          privacyMask: Boolean(initialPrivacy.privacyMask),
          privacy: initialPrivacy,
        });
      }
    } catch {}
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  if (initialPlacement !== prevInitial) {
    setPrevInitial(initialPlacement);
    setOverridePlacement(null);
  }

  const navPlacement = overridePlacement ?? initialPlacement;

  // Clean up any stale localStorage and sync across components in the same window
  useEffect(() => {
    try {
      localStorage.removeItem("finspace_nav_placement");
    } catch {}

    const handlePlacementEvent = (e: Event) => {
      const customEvent = e as CustomEvent<NavPlacement>;
      if (customEvent.detail === "side" || customEvent.detail === "top") {
        setOverridePlacement(customEvent.detail);
      }
    };

    window.addEventListener("finspace_nav_placement" as any, handlePlacementEvent);
    return () => {
      window.removeEventListener("finspace_nav_placement" as any, handlePlacementEvent);
    };
  }, []);

  const previewNavPlacement = useCallback((placement: NavPlacement) => {
    setOverridePlacement(placement);
  }, []);

  const setNavPlacement = useCallback((placement: NavPlacement, persist = true) => {
    setOverridePlacement(placement);
    if (persist && typeof document !== "undefined") {
      try {
        const match = document.cookie.match(/(?:^|; )finspace_ui_prefs=([^;]*)/);
        let currentPrefs = {};
        if (match && match[1]) {
          try { currentPrefs = JSON.parse(decodeURIComponent(match[1])); } catch {}
        }
        const updated = { ...currentPrefs, nav: placement };
        document.cookie = `finspace_ui_prefs=${encodeURIComponent(JSON.stringify(updated))}; path=/; max-age=31536000; SameSite=Lax`;
        document.cookie = `nav_placement=; path=/; max-age=0`;
      } catch {
        document.cookie = `finspace_ui_prefs=${encodeURIComponent(JSON.stringify({ nav: placement }))}; path=/; max-age=31536000; SameSite=Lax`;
      }
      window.dispatchEvent(new CustomEvent("finspace_nav_placement", { detail: placement }));
    }
  }, []);

  const openAddTransaction = useCallback(() => setIsAddTxOpen(true), []);
  const openAddGoal = useCallback(() => setIsAddGoalOpen(true), []);

  const navContextValue = useMemo(() => ({
    navPlacement,
    setNavPlacement,
    previewNavPlacement
  }), [navPlacement, setNavPlacement, previewNavPlacement]);

  const quickActionsContextValue = useMemo(() => ({
    openAddTransaction,
    openAddGoal,
    accounts,
    categories,
  }), [openAddTransaction, openAddGoal, accounts, categories]);

  return (
    <NavUserContext.Provider value={user ?? null}>
    <NavContext.Provider value={navContextValue}>
      <QuickActionsContext.Provider value={quickActionsContextValue}>
        <PresetsProvider initialPresets={presets}>
        {navPlacement === "top" ? (
          <div className="flex flex-col h-dvh bg-background text-foreground overflow-hidden selection:bg-primary/30 selection:text-primary-foreground">
            <TopNav user={user} />
            <PrivacyMobilePillBar />
            <div className="flex-1 flex flex-col min-w-0 relative overflow-hidden">
              {children}
            </div>
            <MobileNav />
          </div>
        ) : (
          <div className="flex h-dvh bg-background text-foreground overflow-hidden selection:bg-primary/30 selection:text-primary-foreground">
            <Sidebar user={user} />
            <div className="flex-1 flex flex-col min-w-0 relative overflow-hidden">
              <PrivacyMobilePillBar />
              {children}
            </div>
            <MobileNav />
          </div>
        )}

        <TransactionFormSheet
          open={isAddTxOpen}
          onClose={() => setIsAddTxOpen(false)}
          accounts={accounts}
          categories={categories}
        />

        <AddGoalSheet
          open={isAddGoalOpen}
          onOpenChange={setIsAddGoalOpen}
          categories={categories}
        />

        <FloatingAiAssistant />
        </PresetsProvider>
      </QuickActionsContext.Provider>
    </NavContext.Provider>
    </NavUserContext.Provider>
  );
}
