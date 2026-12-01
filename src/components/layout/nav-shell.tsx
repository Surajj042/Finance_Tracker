"use client";

import React, { createContext, useContext, useState, useEffect, useCallback, useMemo, useRef } from "react";
import { cn } from "cn";
import { Sidebar } from "./sidebar";
import { TopNav } from "./top-nav";
import { MobileNav } from "./mobile-nav";
import { TransactionFormSheet } from "@/components/transactions/transaction-form-sheet";
import { AddGoalSheet } from "@/components/modals/add-goal-sheet";
import { FloatingAiAssistant } from "@/components/ai/floating-ai-assistant";
import { PresetsProvider } from "@/components/presets/presets-context";
import type { PresetItem } from "@/lib/presets";
import { usePreferences, PRIVACY_STORAGE_KEY, type PrivacySettingsState, type UserPreferences } from "@/components/providers/preferences-provider";
import { mergeClientUiPrefsCookie } from "@/lib/profile-preferences";
import { useIsDesktopViewport } from "@/hooks/use-viewport";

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
  initialPreferences?: Partial<UserPreferences> | null;
  user?: any;
  accounts?: any[];
  categories?: any[];
  presets?: PresetItem[];
  children: React.ReactNode;
}

export function NavShell({ 
  initialPlacement = "side",
  initialPrivacy = null,
  initialPreferences = null,
  user, 
  accounts = [], 
  categories = [], 
  presets = [],
  children 
}: NavShellProps) {
  const { updateClientPreferences } = usePreferences();
  const isDesktop = useIsDesktopViewport();
  const [overridePlacement, setOverridePlacement] = useState<NavPlacement | null>(null);
  const [prevInitial, setPrevInitial] = useState(initialPlacement);
  const [isAddTxOpen, setIsAddTxOpen] = useState(false);
  const [isAddGoalOpen, setIsAddGoalOpen] = useState(false);

  // Sync authoritative DB financial & UI preferences into context and repair the
  // client cookie when a new browser, cleared cookie, or updated profile renders.
  const syncedDbKeyRef = useRef<string | null>(null);
  const dbSyncKey = initialPreferences ? JSON.stringify(initialPreferences) : null;
  useEffect(() => {
    if (!initialPreferences || !dbSyncKey || syncedDbKeyRef.current === dbSyncKey) return;
    syncedDbKeyRef.current = dbSyncKey;
    updateClientPreferences(initialPreferences);
    mergeClientUiPrefsCookie({
      ...(initialPreferences.currency ? { currency: initialPreferences.currency } : {}),
      ...(initialPreferences.numberFormatting ? { numberFormatting: initialPreferences.numberFormatting } : {}),
      ...(initialPreferences.decimalPrecision !== undefined
        ? { decimalPrecision: String(initialPreferences.decimalPrecision) }
        : {}),
      ...(initialPreferences.accentColor ? { accent: initialPreferences.accentColor } : {}),
      ...(initialPreferences.compactDensity !== undefined
        ? { compact: initialPreferences.compactDensity }
        : {}),
      ...(initialPreferences.reducedMotion !== undefined
        ? { reducedMotion: initialPreferences.reducedMotion }
        : {}),
      ...(initialPreferences.budgetWarningThreshold !== undefined
        ? { budgetWarningThreshold: initialPreferences.budgetWarningThreshold }
        : {}),
      ...(initialPreferences.defaultReportingPeriod
        ? { defaultReportingPeriod: initialPreferences.defaultReportingPeriod }
        : {}),
      ...(initialPreferences.defaultLandingPage
        ? { defaultLandingPage: initialPreferences.defaultLandingPage }
        : {}),
      ...(initialPreferences.budgetCycle ? { budgetCycle: initialPreferences.budgetCycle } : {}),
    });
  }, [dbSyncKey, initialPreferences, updateClientPreferences]);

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
      mergeClientUiPrefsCookie({ nav: placement });
      try {
        document.cookie = `nav_placement=; path=/; max-age=0`;
      } catch {}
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
          <div
            className={cn(
              "flex h-dvh bg-background text-foreground overflow-hidden selection:bg-primary/30 selection:text-primary-foreground",
              navPlacement === "top" && "flex-col"
            )}
          >
            {navPlacement === "top" ? isDesktop && <TopNav user={user} /> : <Sidebar user={user} />}
            <div className="flex-1 flex flex-col min-w-0 relative overflow-hidden">
              {children}
            </div>
            <MobileNav />
          </div>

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
