"use client";

import React, { createContext, useContext, useState, useMemo, useEffect } from "react";
import { MotionConfig } from "framer-motion";
import { formatMoney, getCurrencySymbol, FormatMoneyOptions } from "@/lib/currency";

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
  privacy?: {
    privacyMask?: boolean;
    telemetry?: boolean;
    autoLockMinutes?: number;
  };
  notifications?: {
    toggles?: Record<string, { email: boolean; push: boolean }>;
    timeZone?: string;
    quietHours?: string;
  };
}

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
  notifications: {
    toggles: DEFAULT_NOTIFICATION_TOGGLES,
    timeZone: 'local',
    quietHours: 'night',
  }
};

interface PreferencesContextType {
  preferences: UserPreferences;
  currency: string;
  currencySymbol: string;
  formatCurrency: (cents: number, options?: FormatMoneyOptions) => string;
  updateClientPreferences: (partial: Partial<UserPreferences>) => void;
}

const PreferencesContext = createContext<PreferencesContextType>({
  preferences: DEFAULT_PREFERENCES,
  currency: 'USD',
  currencySymbol: '$',
  formatCurrency: (cents, options) => formatMoney(cents, options),
  updateClientPreferences: () => {},
});

export function PreferencesProvider({
  children,
  initialPreferences
}: {
  children: React.ReactNode;
  initialPreferences?: Partial<UserPreferences>;
}) {
  const [preferences, setPreferences] = useState<UserPreferences>(() => ({
    ...DEFAULT_PREFERENCES,
    ...initialPreferences,
  }));

  // Synchronize CSS variables and data attributes on the document element
  useEffect(() => {
    const root = document.documentElement;

    // Accent Color
    if (preferences.accentColor) {
      root.style.setProperty('--primary', preferences.accentColor, 'important');
      root.style.setProperty('--ring', preferences.accentColor, 'important');
    }

    // Compact Density
    if (preferences.compactDensity) {
      root.setAttribute('data-density', 'compact');
    } else {
      root.removeAttribute('data-density');
    }

    // Reduced Motion
    if (preferences.reducedMotion) {
      root.setAttribute('data-reduced-motion', 'true');
    } else {
      root.removeAttribute('data-reduced-motion');
    }
  }, [preferences.accentColor, preferences.compactDensity, preferences.reducedMotion]);

  const currencySymbol = useMemo(() => {
    return getCurrencySymbol(preferences.currency);
  }, [preferences.currency]);

  const formatCurrency = useMemo(() => {
    return (cents: number, options?: FormatMoneyOptions) => {
      return formatMoney(cents, {
        currency: preferences.currency,
        numberFormatting: preferences.numberFormatting,
        decimalPrecision: preferences.decimalPrecision,
        ...options,
      });
    };
  }, [preferences.currency, preferences.numberFormatting, preferences.decimalPrecision]);

  const updateClientPreferences = (partial: Partial<UserPreferences>) => {
    setPreferences(prev => ({
      ...prev,
      ...partial,
    }));
  };

  const contextValue = useMemo(() => ({
    preferences,
    currency: preferences.currency,
    currencySymbol,
    formatCurrency,
    updateClientPreferences,
  }), [preferences, currencySymbol, formatCurrency]);

  return (
    <PreferencesContext.Provider value={contextValue}>
      <MotionConfig reducedMotion={preferences.reducedMotion ? "always" : "user"}>
        {children}
      </MotionConfig>
    </PreferencesContext.Provider>
  );
}

export function usePreferences() {
  return useContext(PreferencesContext);
}
