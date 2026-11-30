"use client";

import React, { createContext, useContext, useState, useMemo, useEffect, useCallback, useRef } from "react";
import { MotionConfig } from "framer-motion";
import { toast } from "sonner";
import { formatMoney, getCurrencySymbol, redactMonetaryText, FormatMoneyOptions } from "@/lib/currency";
import { PartialPrivacySettingsSchema } from "@/lib/schemas";
import { persistPrivacyPreferences } from "@/app/profile/actions";
import {
  BudgetCycleConfig,
  DEFAULT_BUDGET_CYCLE,
  normalizeBudgetCycleConfig,
} from "@/lib/budget-cycle";

export interface PrivacySettingsState {
  privacyMask: boolean;
  startInPrivacyMode: boolean;
  inactivityMinutes: number;
  peekOnHold: boolean;
  blurCharts: boolean;
  telemetry?: boolean;
  autoLockMinutes?: number;
}

export interface UserPreferences {
  currency: string;
  numberFormatting: 'comma' | 'period' | 'space' | 'indian' | string;
  decimalPrecision: string | number;
  accentColor: string;
  compactDensity: boolean;
  reducedMotion: boolean;
  budgetWarningThreshold: number;
  defaultReportingPeriod: string;
  reportingPeriod?: string;
  fiscalYearStart?: string;
  defaultLandingPage: string;
  defaultDateRange: string;
  defaultAccountFilter: string;
  privacyMask?: boolean;
  privacy?: Partial<PrivacySettingsState>;
  budgetCycle?: Partial<BudgetCycleConfig>;
  notifications?: {
    toggles?: Record<string, { email: boolean; push: boolean }>;
    timeZone?: string;
    quietHours?: string;
  };
}

export const PRIVACY_STORAGE_KEY = "finspace_privacy_prefs";
const PRIVACY_SESSION_KEY = "finspace_privacy_session_init";
const UI_PREFS_COOKIE_NAME = "finspace_ui_prefs";

export const DEFAULT_PRIVACY_SETTINGS: PrivacySettingsState = {
  privacyMask: false,
  startInPrivacyMode: false,
  inactivityMinutes: 0,
  peekOnHold: true,
  blurCharts: false,
  telemetry: true,
  autoLockMinutes: 0,
};

export const DEFAULT_NOTIFICATION_TOGGLES = {
  budgetLimits: { email: true, push: true },
  largeSpending: { email: false, push: true },
  upcomingBills: { email: true, push: true },
  savingsGoals: { email: false, push: true },
  newSignins: { email: true, push: true },
  monthlySummaries: { email: true, push: false },
  productAnnouncements: { email: false, push: false },
};

export const DEFAULT_PREFERENCES: UserPreferences = {
  currency: 'USD',
  numberFormatting: 'comma',
  decimalPrecision: '2',
  accentColor: '#5B8CFF',
  compactDensity: false,
  reducedMotion: false,
  budgetWarningThreshold: 80,
  defaultReportingPeriod: 'month',
  fiscalYearStart: 'january',
  defaultLandingPage: 'overview',
  defaultDateRange: 'this-month',
  defaultAccountFilter: 'all',
  privacyMask: false,
  privacy: DEFAULT_PRIVACY_SETTINGS,
  budgetCycle: DEFAULT_BUDGET_CYCLE,
  notifications: {
    toggles: DEFAULT_NOTIFICATION_TOGGLES,
    timeZone: 'local',
    quietHours: 'night',
  }
};

export type FormatCurrencyOptions = FormatMoneyOptions & { bypassPrivacy?: boolean };

interface PreferencesContextType {
  preferences: UserPreferences;
  currency: string;
  currencySymbol: string;
  budgetCycle: BudgetCycleConfig;
  isPrivacyMode: boolean;
  privacySettings: PrivacySettingsState;
  setPrivacyMode: (enabled: boolean, options?: { persistDb?: boolean }) => void;
  togglePrivacyMode: () => void;
  updatePrivacySettings: (partial: Partial<PrivacySettingsState>, options?: { persistDb?: boolean }) => void;
  formatCurrency: (cents: number, options?: FormatCurrencyOptions) => string;
  updateClientPreferences: (partial: Partial<UserPreferences>) => void;
}

const PreferencesContext = createContext<PreferencesContextType>({
  preferences: DEFAULT_PREFERENCES,
  currency: 'USD',
  currencySymbol: '$',
  budgetCycle: DEFAULT_BUDGET_CYCLE,
  isPrivacyMode: false,
  privacySettings: DEFAULT_PRIVACY_SETTINGS,
  setPrivacyMode: () => {},
  togglePrivacyMode: () => {},
  updatePrivacySettings: () => {},
  formatCurrency: (cents, options) => formatMoney(cents, options),
  updateClientPreferences: () => {},
});

function writePrivacyToClientStorageAndCookie(nextPrivacy: PrivacySettingsState) {
  if (typeof window !== "undefined") {
    try {
      localStorage.setItem(PRIVACY_STORAGE_KEY, JSON.stringify({
        privacyMask: nextPrivacy.privacyMask,
        startInPrivacyMode: nextPrivacy.startInPrivacyMode,
        inactivityMinutes: nextPrivacy.inactivityMinutes,
        peekOnHold: nextPrivacy.peekOnHold,
        blurCharts: nextPrivacy.blurCharts,
      }));
    } catch {}
  }

  if (typeof document !== "undefined") {
    try {
      const match = document.cookie.match(/(?:^|; )finspace_ui_prefs=([^;]*)/);
      let currentPrefs: Record<string, unknown> = {};
      if (match && match[1]) {
        try { currentPrefs = JSON.parse(decodeURIComponent(match[1])); } catch {}
      }
      const existingPrivacy =
        currentPrefs.privacy && typeof currentPrefs.privacy === "object"
          ? (currentPrefs.privacy as Record<string, unknown>)
          : {};
      const updated = {
        ...currentPrefs,
        privacy: {
          ...existingPrivacy,
          ...nextPrivacy,
        },
      };
      document.cookie = `${UI_PREFS_COOKIE_NAME}=${encodeURIComponent(JSON.stringify(updated))}; path=/; max-age=31536000; SameSite=Lax`;
    } catch {}
  }
}

function normalizePrivacy(
  privacy?: Partial<PrivacySettingsState>,
  privacyMaskFallback?: boolean
): PrivacySettingsState {
  return {
    privacyMask: Boolean(privacy?.privacyMask ?? privacyMaskFallback ?? false),
    startInPrivacyMode: Boolean(privacy?.startInPrivacyMode ?? false),
    inactivityMinutes: Number.isFinite(privacy?.inactivityMinutes) ? Math.max(0, Number(privacy?.inactivityMinutes)) : 0,
    peekOnHold: privacy?.peekOnHold !== false,
    blurCharts: Boolean(privacy?.blurCharts ?? false),
    telemetry: privacy?.telemetry !== false,
    autoLockMinutes: Number.isFinite(privacy?.autoLockMinutes) ? Math.max(0, Number(privacy?.autoLockMinutes)) : 0,
  };
}

export function PreferencesProvider({
  children,
  initialPreferences
}: {
  children: React.ReactNode;
  initialPreferences?: Partial<UserPreferences>;
}) {
  const [preferences, setPreferences] = useState<UserPreferences>(() => {
    const mergedPrivacy = normalizePrivacy(initialPreferences?.privacy, initialPreferences?.privacyMask);
    const mergedBudgetCycle = normalizeBudgetCycleConfig(initialPreferences?.budgetCycle);
    return {
      ...DEFAULT_PREFERENCES,
      ...initialPreferences,
      privacyMask: mergedPrivacy.privacyMask,
      privacy: mergedPrivacy,
      budgetCycle: mergedBudgetCycle,
    };
  });

  const [announcement, setAnnouncement] = useState("");
  const originalTitleRef = useRef<string | null>(null);
  const privacySettings = useMemo(
    () => normalizePrivacy(preferences.privacy, preferences.privacyMask),
    [preferences.privacy, preferences.privacyMask]
  );
  const budgetCycle = useMemo(
    () => normalizeBudgetCycleConfig(preferences.budgetCycle),
    [preferences.budgetCycle]
  );
  const privacyRef = useRef<PrivacySettingsState>(privacySettings);
  useEffect(() => {
    privacyRef.current = privacySettings;
  }, [privacySettings]);
  const isPrivacyMode = privacySettings.privacyMask;

  // Hydrate localStorage privacy state & handle "Start in privacy mode" per browser session
  useEffect(() => {
    let active = true;
    let next = normalizePrivacy(privacyRef.current, privacyRef.current.privacyMask);
    let hasLocal = false;
    try {
      const raw = localStorage.getItem(PRIVACY_STORAGE_KEY);
      if (raw) {
        const parsed = PartialPrivacySettingsSchema.safeParse(JSON.parse(raw));
        if (parsed.success) {
          hasLocal = true;
          next = normalizePrivacy({ ...next, ...parsed.data }, parsed.data.privacyMask ?? next.privacyMask);
        }
      }
    } catch {}

    let sessionChanged = false;
    try {
      const sessionInit = sessionStorage.getItem(PRIVACY_SESSION_KEY);
      if (!sessionInit) {
        sessionStorage.setItem(PRIVACY_SESSION_KEY, "1");
        if (next.startInPrivacyMode && !next.privacyMask) {
          next = { ...next, privacyMask: true };
          sessionChanged = true;
        }
      }
    } catch {}

    if (hasLocal || sessionChanged) {
      privacyRef.current = next;
      writePrivacyToClientStorageAndCookie(next);
      queueMicrotask(() => {
        if (!active) return;
        setPreferences(prev => ({
          ...prev,
          privacyMask: next.privacyMask,
          privacy: next,
        }));
      });
    }
    return () => {
      active = false;
    };
  }, []);

  // Sync cross-tab storage changes for privacy mode
  useEffect(() => {
    const onStorage = (e: StorageEvent) => {
      if (e.key !== PRIVACY_STORAGE_KEY || !e.newValue) return;
      try {
        const parsed = PartialPrivacySettingsSchema.safeParse(JSON.parse(e.newValue));
        if (!parsed.success) return;
        setPreferences(prev => {
          const next = normalizePrivacy({ ...prev.privacy, ...parsed.data }, parsed.data.privacyMask ?? prev.privacyMask);
          return { ...prev, privacyMask: next.privacyMask, privacy: next };
        });
      } catch {}
    };
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, []);

  // Synchronize CSS variables and data attributes on the document element
  useEffect(() => {
    const root = document.documentElement;

    if (preferences.accentColor) {
      root.style.setProperty('--primary', preferences.accentColor, 'important');
      root.style.setProperty('--ring', preferences.accentColor, 'important');
    }

    if (preferences.compactDensity) {
      root.setAttribute('data-density', 'compact');
    } else {
      root.removeAttribute('data-density');
    }

    if (preferences.reducedMotion) {
      root.setAttribute('data-reduced-motion', 'true');
    } else {
      root.removeAttribute('data-reduced-motion');
    }

    root.setAttribute('data-privacy-mode', isPrivacyMode ? 'true' : 'false');
  }, [preferences.accentColor, preferences.compactDensity, preferences.reducedMotion, isPrivacyMode]);

  // Guard document.title if any route sets monetary figures inside the page title
  useEffect(() => {
    if (typeof document === "undefined") return;
    const scrubTitle = () => {
      if (!isPrivacyMode) {
        if (originalTitleRef.current !== null && document.title !== originalTitleRef.current) {
          document.title = originalTitleRef.current;
        }
        originalTitleRef.current = null;
        return;
      }
      const redacted = redactMonetaryText(document.title);
      if (redacted !== document.title) {
        originalTitleRef.current = document.title;
        document.title = redacted;
      }
    };

    scrubTitle();
    if (!isPrivacyMode) return;

    const titleEl = document.querySelector("title");
    if (!titleEl) return;
    const observer = new MutationObserver(scrubTitle);
    observer.observe(titleEl, { childList: true, characterData: true, subtree: true });
    return () => observer.disconnect();
  }, [isPrivacyMode]);

  const updatePrivacySettings = useCallback((
    partial: Partial<PrivacySettingsState>,
    options: { persistDb?: boolean } = {}
  ) => {
    const { persistDb = true } = options;
    const current = privacyRef.current;
    const next = normalizePrivacy({ ...current, ...partial }, partial.privacyMask ?? current.privacyMask);
    privacyRef.current = next;
    writePrivacyToClientStorageAndCookie(next);

    setPreferences(prev => ({
      ...prev,
      privacyMask: next.privacyMask,
      privacy: next,
    }));

    if (persistDb) {
      const payload = PartialPrivacySettingsSchema.safeParse(next);
      if (payload.success) {
        persistPrivacyPreferences(payload.data).catch(() => {});
      }
    }
  }, []);

  const setPrivacyMode = useCallback((enabled: boolean, options?: { persistDb?: boolean }) => {
    updatePrivacySettings({ privacyMask: enabled }, options);
    setAnnouncement(enabled ? "Privacy mode enabled. Monetary amounts hidden." : "Privacy mode disabled. Monetary amounts visible.");
  }, [updatePrivacySettings]);

  const togglePrivacyMode = useCallback(() => {
    const next = !isPrivacyMode;
    setPrivacyMode(next);
  }, [isPrivacyMode, setPrivacyMode]);

  // Global keyboard shortcut: Shift+P (ignored inside inputs/textareas/selects/contentEditable)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.defaultPrevented) return;
      if (e.ctrlKey || e.metaKey || e.altKey || !e.shiftKey) return;
      if (e.key.toLowerCase() !== "p") return;

      const target = e.target as HTMLElement | null;
      if (target) {
        const tag = target.tagName;
        if (
          tag === "INPUT" ||
          tag === "TEXTAREA" ||
          tag === "SELECT" ||
          target.isContentEditable ||
          Boolean(target.closest?.('[contenteditable="true"]'))
        ) {
          return;
        }
      }

      e.preventDefault();
      togglePrivacyMode();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [togglePrivacyMode]);

  // Auto-enable Privacy Mode after N minutes of inactivity
  useEffect(() => {
    const minutes = privacySettings.inactivityMinutes;
    if (!minutes || minutes <= 0 || isPrivacyMode) return;

    const timeoutMs = minutes * 60_000;
    let timerId: ReturnType<typeof setTimeout> | null = null;
    let lastReset = 0;

    const armTimer = () => {
      if (timerId) clearTimeout(timerId);
      timerId = setTimeout(() => {
        setPrivacyMode(true);
        toast.info("Privacy mode enabled after inactivity");
      }, timeoutMs);
    };

    const onActivity = () => {
      const now = Date.now();
      if (now - lastReset < 1000) return;
      lastReset = now;
      armTimer();
    };

    armTimer();
    const events: (keyof WindowEventMap)[] = ["mousemove", "mousedown", "keydown", "touchstart", "scroll"];
    events.forEach(evt => window.addEventListener(evt, onActivity, { passive: true }));
    return () => {
      if (timerId) clearTimeout(timerId);
      events.forEach(evt => window.removeEventListener(evt, onActivity));
    };
  }, [privacySettings.inactivityMinutes, isPrivacyMode, setPrivacyMode]);

  const currencySymbol = useMemo(() => {
    return getCurrencySymbol(preferences.currency);
  }, [preferences.currency]);

  const formatCurrency = useMemo(() => {
    return (cents: number, options?: FormatCurrencyOptions) => {
      const { bypassPrivacy, ...rest } = options || {};
      return formatMoney(cents, {
        currency: preferences.currency,
        numberFormatting: preferences.numberFormatting,
        decimalPrecision: preferences.decimalPrecision,
        privacy: isPrivacyMode && !bypassPrivacy,
        ...rest,
      });
    };
  }, [preferences.currency, preferences.numberFormatting, preferences.decimalPrecision, isPrivacyMode]);

  const updateClientPreferences = useCallback((partial: Partial<UserPreferences>) => {
    setPreferences(prev => {
      const mergedPrivacy = partial.privacy || partial.privacyMask !== undefined
        ? normalizePrivacy(
            { ...(prev.privacy || {}), ...(partial.privacy || {}) },
            partial.privacyMask ?? partial.privacy?.privacyMask ?? prev.privacyMask
          )
        : normalizePrivacy(prev.privacy, prev.privacyMask);
      if (partial.privacy || partial.privacyMask !== undefined) {
        writePrivacyToClientStorageAndCookie(mergedPrivacy);
      }
      const mergedBudgetCycle = partial.budgetCycle
        ? normalizeBudgetCycleConfig({ ...(prev.budgetCycle || {}), ...partial.budgetCycle })
        : normalizeBudgetCycleConfig(prev.budgetCycle);
      return {
        ...prev,
        ...partial,
        privacyMask: mergedPrivacy.privacyMask,
        privacy: mergedPrivacy,
        budgetCycle: mergedBudgetCycle,
      };
    });
  }, []);

  const contextValue = useMemo(() => ({
    preferences,
    currency: preferences.currency,
    currencySymbol,
    budgetCycle,
    isPrivacyMode,
    privacySettings,
    setPrivacyMode,
    togglePrivacyMode,
    updatePrivacySettings,
    formatCurrency,
    updateClientPreferences,
  }), [
    preferences,
    currencySymbol,
    budgetCycle,
    isPrivacyMode,
    privacySettings,
    setPrivacyMode,
    togglePrivacyMode,
    updatePrivacySettings,
    formatCurrency,
    updateClientPreferences,
  ]);

  return (
    <PreferencesContext.Provider value={contextValue}>
      <MotionConfig reducedMotion={preferences.reducedMotion ? "always" : "user"}>
        {children}
        <span className="sr-only" role="status" aria-live="polite">
          {announcement}
        </span>
      </MotionConfig>
    </PreferencesContext.Provider>
  );
}

export function usePreferences() {
  return useContext(PreferencesContext);
}

export function usePrivacy() {
  const ctx = useContext(PreferencesContext);
  const isPrivacyMode = Boolean(ctx?.isPrivacyMode ?? ctx?.preferences?.privacyMask ?? ctx?.preferences?.privacy?.privacyMask);
  const settings: PrivacySettingsState = {
    ...DEFAULT_PRIVACY_SETTINGS,
    ...(ctx?.privacySettings || {}),
    ...(ctx?.preferences?.privacy || {}),
    privacyMask: isPrivacyMode,
  };
  return {
    isPrivacyMode,
    settings,
    setPrivacyMode: ctx?.setPrivacyMode ?? (() => {}),
    togglePrivacyMode: ctx?.togglePrivacyMode ?? (() => {}),
    updatePrivacySettings: ctx?.updatePrivacySettings ?? (() => {}),
  };
}
