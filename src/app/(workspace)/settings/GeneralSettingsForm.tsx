"use client";

import React, { useState, useTransition } from "react";
import Link from "next/link";
import { useTheme } from "next-themes";
import { toast } from "sonner";
import {
  Monitor,
  Moon,
  Sun,
  PanelLeft,
  PanelTop,
  EyeOff,
  Coins,
  CalendarClock,
  ArrowUpRight,
  User as UserIcon,
  Download,
  Database,
  LogOut,
  Shield,
  RotateCcw,
} from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useNavPlacement } from "@/components/layout/nav-shell";
import { usePreferences } from "@/components/providers/preferences-provider";
import { usePrivacy } from "@/hooks/use-privacy";
import { getCurrentCycle, normalizeBudgetCycleConfig } from "@/lib/budget-cycle";
import {
  setNavPlacementAction,
  signOutOtherSessions,
  updateAppearance,
  updateFinancialPreferences,
  updatePreferences,
} from "@/app/(workspace)/profile/actions";

const CURRENCIES = [
  { code: "USD", label: "USD ($) — US Dollar" },
  { code: "NPR", label: "NPR (Rs) — Nepalese Rupee" },
  { code: "INR", label: "INR (₹) — Indian Rupee" },
  { code: "EUR", label: "EUR (€) — Euro" },
  { code: "GBP", label: "GBP (£) — British Pound" },
  { code: "JPY", label: "JPY (¥) — Japanese Yen" },
  { code: "CAD", label: "CAD ($) — Canadian Dollar" },
  { code: "AUD", label: "AUD ($) — Australian Dollar" },
];

const NUMBER_FORMATS = [
  { id: "comma", label: "Standard (1,234,567.89)" },
  { id: "indian", label: "South Asian (12,34,567.89)" },
  { id: "period", label: "European (1.234.567,89)" },
  { id: "space", label: "International (1 234 567.89)" },
];

const LANDING_PAGES = [
  { id: "overview", label: "Overview (Dashboard)" },
  { id: "transactions", label: "Transactions Ledger" },
  { id: "budgets", label: "Planning & Budgets" },
  { id: "investments", label: "Investments & NEPSE" },
];

const WARNING_THRESHOLDS = [70, 75, 80, 85, 90];

const TIMEZONES = [
  "UTC",
  "Asia/Kathmandu",
  "Asia/Kolkata",
  "Asia/Tokyo",
  "Europe/London",
  "Europe/Berlin",
  "America/New_York",
  "America/Chicago",
  "America/Los_Angeles",
  "Australia/Sydney",
];

export interface GeneralSettingsInitialData {
  fullName: string;
  email: string;
  avatarUrl: string;
  themePreference: string;
  accentColor: string;
  compactDensity: boolean;
  reducedMotion: boolean;
  navPlacement: "side" | "top";
  defaultLandingPage: string;
  currency: string;
  numberFormatting: string;
  decimalPrecision: string;
  fiscalYearStart: string;
  defaultReportingPeriod: string;
  budgetWarningThreshold: number;
  timezone?: string;
  budgetCycle: {
    cycleStartDay: number;
    shiftWeekendToFriday: boolean;
  };
}

function getInitials(email?: string, name?: string) {
  if (name) {
    return name
      .split(" ")
      .map((n) => n[0])
      .join("")
      .toUpperCase()
      .slice(0, 2);
  }
  return email ? email[0].toUpperCase() : "U";
}

function ToggleSwitch({
  checked,
  onToggle,
  ariaLabel,
}: {
  checked: boolean;
  onToggle: () => void;
  ariaLabel: string;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      onClick={onToggle}
      aria-label={ariaLabel}
      className={`w-10 h-5 rounded-full p-0.5 cursor-pointer transition-colors shrink-0 ${
        checked ? "bg-primary" : "bg-muted border border-border"
      }`}
    >
      <div
        className={`w-4 h-4 rounded-full bg-white shadow-xs transition-transform ${
          checked ? "translate-x-5" : "translate-x-0"
        }`}
      />
    </button>
  );
}

export function GeneralSettingsForm({
  initialData,
}: {
  initialData: GeneralSettingsInitialData;
}) {
  const { theme, setTheme } = useTheme();
  const { navPlacement, setNavPlacement } = useNavPlacement();
  const { updateClientPreferences } = usePreferences();
  const { isPrivacyMode, settings: privacySettings, setPrivacyMode, updatePrivacySettings } =
    usePrivacy();

  const [selectedTheme, setSelectedTheme] = useState(
    theme || initialData.themePreference || "system"
  );
  const [compactDensity, setCompactDensity] = useState(initialData.compactDensity);
  const [reducedMotion, setReducedMotion] = useState(initialData.reducedMotion);
  const [landingPage, setLandingPage] = useState(initialData.defaultLandingPage || "overview");
  const [currency, setCurrency] = useState(initialData.currency || "NPR");
  const [numberFormatting, setNumberFormatting] = useState(initialData.numberFormatting || "comma");
  const [timezone, setTimezone] = useState(initialData.timezone || "UTC");
  const [warningThreshold, setWarningThreshold] = useState(
    initialData.budgetWarningThreshold || 80
  );
  const [isSigningOutOthers, setIsSigningOutOthers] = useState(false);
  const [, startTransition] = useTransition();

  const cycleConfig = normalizeBudgetCycleConfig(initialData.budgetCycle);
  const activeCycle = getCurrentCycle(cycleConfig);

  const persistAppearance = (next: {
    theme?: string;
    compact?: boolean;
    reduced?: boolean;
    nav?: "side" | "top";
    successMessage: string;
  }) => {
    const nextTheme = next.theme ?? selectedTheme;
    const nextCompact = next.compact ?? compactDensity;
    const nextReduced = next.reduced ?? reducedMotion;
    const nextNav = next.nav ?? navPlacement;

    startTransition(async () => {
      try {
        await updateAppearance(
          nextTheme,
          initialData.accentColor,
          nextCompact,
          nextReduced,
          nextNav
        );
        toast.success(next.successMessage);
      } catch {
        toast.error("Failed to save appearance preference");
      }
    });
  };

  const handleThemeChange = (nextTheme: string) => {
    setSelectedTheme(nextTheme);
    setTheme(nextTheme);
    persistAppearance({ theme: nextTheme, successMessage: `Theme set to ${nextTheme}` });
  };

  const handleCompactToggle = () => {
    const next = !compactDensity;
    setCompactDensity(next);
    updateClientPreferences({ compactDensity: next });
    if (next) document.documentElement.setAttribute("data-density", "compact");
    else document.documentElement.removeAttribute("data-density");
    persistAppearance({
      compact: next,
      successMessage: next ? "Compact density enabled" : "Standard density restored",
    });
  };

  const handleReducedMotionToggle = () => {
    const next = !reducedMotion;
    setReducedMotion(next);
    updateClientPreferences({ reducedMotion: next });
    if (next) document.documentElement.setAttribute("data-reduced-motion", "true");
    else document.documentElement.removeAttribute("data-reduced-motion");
    persistAppearance({
      reduced: next,
      successMessage: next ? "Reduced motion enabled" : "Standard animations restored",
    });
  };

  const handleNavChange = (nextPlacement: "side" | "top") => {
    if (nextPlacement === navPlacement) return;
    setNavPlacement(nextPlacement, true);
    startTransition(async () => {
      try {
        await setNavPlacementAction(nextPlacement);
        toast.success(`Navigation switched to ${nextPlacement === "side" ? "Sidebar" : "Top Bar"}`);
      } catch {
        toast.error("Failed to save navigation preference");
      }
    });
  };

  const handleLandingPageChange = (nextPage: string) => {
    if (!nextPage || nextPage === landingPage) return;
    const prev = landingPage;
    setLandingPage(nextPage);
    updateClientPreferences({ defaultLandingPage: nextPage });
    startTransition(async () => {
      try {
        await updatePreferences({ defaultLandingPage: nextPage });
        toast.success("Default landing tab updated");
      } catch {
        setLandingPage(prev);
        updateClientPreferences({ defaultLandingPage: prev });
        toast.error("Failed to update landing tab");
      }
    });
  };

  const saveFinancialPatch = (patch: {
    currency?: string;
    numberFormatting?: string;
    budgetWarningThreshold?: number;
    successMessage: string;
  }) => {
    const nextCurrency = patch.currency ?? currency;
    const nextFormat = patch.numberFormatting ?? numberFormatting;
    const nextThreshold = patch.budgetWarningThreshold ?? warningThreshold;

    const prevCurrency = currency;
    const prevFormat = numberFormatting;
    const prevThreshold = warningThreshold;

    setCurrency(nextCurrency);
    setNumberFormatting(nextFormat);
    setWarningThreshold(nextThreshold);
    updateClientPreferences({
      currency: nextCurrency,
      numberFormatting: nextFormat,
      budgetWarningThreshold: nextThreshold,
    });

    startTransition(async () => {
      try {
        await updateFinancialPreferences(
          nextCurrency,
          nextFormat,
          initialData.decimalPrecision,
          initialData.fiscalYearStart,
          initialData.defaultReportingPeriod,
          nextThreshold,
          cycleConfig
        );
        toast.success(patch.successMessage);
      } catch {
        setCurrency(prevCurrency);
        setNumberFormatting(prevFormat);
        setWarningThreshold(prevThreshold);
        updateClientPreferences({
          currency: prevCurrency,
          numberFormatting: prevFormat,
          budgetWarningThreshold: prevThreshold,
        });
        toast.error("Failed to save financial preference");
      }
    });
  };

  const handleSignOutOthers = async () => {
    try {
      setIsSigningOutOthers(true);
      const res = await signOutOtherSessions();
      toast.success(res.message || "Signed out of other sessions");
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : "Failed to sign out other sessions");
    } finally {
      setIsSigningOutOthers(false);
    }
  };

  return (
    <div className="space-y-6 w-full">
      {/* Profile Identity */}
      <Card>
        <CardHeader className="py-4">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-3.5 min-w-0">
              <Avatar className="size-12 border border-border shrink-0">
                <AvatarImage src={initialData.avatarUrl || undefined} alt={initialData.fullName} />
                <AvatarFallback className="bg-primary/10 text-primary font-semibold text-sm">
                  {getInitials(initialData.email, initialData.fullName)}
                </AvatarFallback>
              </Avatar>
              <div className="min-w-0">
                <CardTitle className="text-base font-semibold truncate">
                  {initialData.fullName || initialData.email.split("@")[0] || "User"}
                </CardTitle>
                <CardDescription className="text-xs truncate">
                  {initialData.email}
                </CardDescription>
              </div>
            </div>
            <Link href="/profile/personal-information">
              <Button type="button" variant="outline" size="sm" className="gap-1.5 cursor-pointer">
                <UserIcon size={14} />
                Edit Profile
              </Button>
            </Link>
          </div>
        </CardHeader>
      </Card>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-stretch">
        {/* Interface & Workspace */}
        <Card className="h-full">
          <CardHeader className="pb-3">
            <CardTitle className="text-base">Interface &amp; Workspace</CardTitle>
            <CardDescription className="text-xs">
              Visual theme, start tab, and accessibility controls.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="min-w-0 flex-1">
                <p className="text-sm font-medium text-foreground">Theme</p>
                <p className="text-xs text-muted-foreground">
                  Match your OS or lock light/dark mode.
                </p>
              </div>
              <div
                role="group"
                aria-label="Theme preference"
                className="inline-flex flex-wrap max-w-full rounded-xl border border-border bg-muted/40 p-1 gap-1 self-start sm:self-auto shrink-0"
              >
                {[
                  { id: "system", label: "System", icon: Monitor },
                  { id: "light", label: "Light", icon: Sun },
                  { id: "dark", label: "Dark", icon: Moon },
                ].map((opt) => {
                  const Icon = opt.icon;
                  const active = selectedTheme === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      aria-pressed={active}
                      onClick={() => handleThemeChange(opt.id)}
                      className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
                        active
                          ? "bg-background text-foreground shadow-xs border border-border/70"
                          : "text-muted-foreground hover:text-foreground"
                      }`}
                    >
                      <Icon size={13} />
                      <span>{opt.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="hidden md:block h-px bg-border/60" />

            <div className="hidden md:flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="min-w-0 flex-1">
                <p className="text-sm font-medium text-foreground">Navigation Bar</p>
                <p className="text-xs text-muted-foreground">
                  Switch between the left sidebar and compact top bar.
                </p>
              </div>
              <div
                role="group"
                aria-label="Navigation layout"
                className="inline-flex flex-wrap max-w-full rounded-xl border border-border bg-muted/40 p-1 gap-1 self-start sm:self-auto shrink-0"
              >
                {[
                  { id: "side" as const, label: "Sidebar", icon: PanelLeft },
                  { id: "top" as const, label: "Top Bar", icon: PanelTop },
                ].map((opt) => {
                  const Icon = opt.icon;
                  const active = navPlacement === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      aria-pressed={active}
                      onClick={() => handleNavChange(opt.id)}
                      className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
                        active
                          ? "bg-background text-foreground shadow-xs border border-border/70"
                          : "text-muted-foreground hover:text-foreground"
                      }`}
                    >
                      <Icon size={13} />
                      <span>{opt.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="hidden md:block h-px bg-border/60" />

            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="min-w-0 flex-1">
                <p className="text-sm font-medium text-foreground">Default Landing Tab</p>
                <p className="text-xs text-muted-foreground">
                  Screen opened first after signing in.
                </p>
              </div>
              <div className="w-full sm:w-52 shrink-0">
                <Select
                  value={landingPage}
                  onValueChange={(val) => {
                    if (val) handleLandingPageChange(val);
                  }}
                >
                  <SelectTrigger className="w-full h-9 text-base lg:text-xs" aria-label="Default Landing Tab">
                    <SelectValue placeholder="Overview">
                      {(val: any) =>
                        LANDING_PAGES.find((p) => p.id === val)?.label || "Overview (Dashboard)"
                      }
                    </SelectValue>
                  </SelectTrigger>
                  <SelectContent>
                    {LANDING_PAGES.map((p) => (
                      <SelectItem key={p.id} value={p.id} label={p.label} className="text-xs">
                        {p.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="hidden md:block h-px bg-border/60" />

            <div className="flex items-center justify-between gap-4">
              <div className="min-w-0 flex-1">
                <p className="text-sm font-medium text-foreground">Compact Density</p>
                <p className="text-xs text-muted-foreground">
                  Tighter spacing in tables and widget cards.
                </p>
              </div>
              <ToggleSwitch
                checked={compactDensity}
                onToggle={handleCompactToggle}
                ariaLabel="Compact Density"
              />
            </div>

            <div className="flex items-center justify-between gap-4">
              <div className="min-w-0 flex-1">
                <p className="text-sm font-medium text-foreground">Reduced Motion</p>
                <p className="text-xs text-muted-foreground">
                  Minimize decorative animations and transitions.
                </p>
              </div>
              <ToggleSwitch
                checked={reducedMotion}
                onToggle={handleReducedMotionToggle}
                ariaLabel="Reduced Motion"
              />
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border/60 pt-3">
              <div>
                <p className="text-sm font-medium text-foreground">First-run setup</p>
                <p className="text-xs text-muted-foreground">
                  Pre-filled with your current values. Nothing is deleted.
                </p>
              </div>
              <Link href="/onboarding/welcome?replay=1">
                <Button type="button" variant="outline" size="sm" className="gap-1.5 cursor-pointer text-xs">
                  <RotateCcw size={13} />
                  Replay onboarding
                </Button>
              </Link>
            </div>

            <div className="pt-1">
              <Link
                href="/settings/appearance"
                className="inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline"
              >
                Accent colors &amp; visual preview
                <ArrowUpRight size={13} />
              </Link>
            </div>
          </CardContent>
        </Card>

        {/* Privacy & Security */}
        <Card className="h-full">
          <CardHeader className="pb-3">
            <CardTitle className="text-base flex items-center gap-2">
              <EyeOff size={16} className="text-primary" />
              Privacy &amp; Sessions
            </CardTitle>
            <CardDescription className="text-xs">
              Mask balances across the app
              <span className="hidden md:inline"> (shortcut: Shift+P)</span> and manage active logins.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="flex items-center justify-between gap-4">
              <div className="min-w-0 flex-1">
                <p className="text-sm font-medium text-foreground">Hide amounts right now</p>
                <p className="text-xs text-muted-foreground">
                  Replaces all displayed amounts with •••• in this session.
                </p>
              </div>
              <ToggleSwitch
                checked={isPrivacyMode}
                onToggle={() => setPrivacyMode(!isPrivacyMode, { persistDb: true })}
                ariaLabel="Hide amounts right now"
              />
            </div>

            <div className="h-px bg-border/60" />

            <div className="flex items-center justify-between gap-4">
              <div className="min-w-0 flex-1">
                <p className="text-sm font-medium text-foreground">
                  Start every session in privacy mode
                </p>
                <p className="text-xs text-muted-foreground">
                  Automatically mask balances on a new tab or device.
                </p>
              </div>
              <ToggleSwitch
                checked={privacySettings.startInPrivacyMode}
                onToggle={() =>
                  updatePrivacySettings(
                    { startInPrivacyMode: !privacySettings.startInPrivacyMode },
                    { persistDb: true }
                  )
                }
                ariaLabel="Start every session in privacy mode"
              />
            </div>

            <div className="h-px bg-border/60" />

            <div className="flex items-center justify-between gap-4">
              <div className="min-w-0 flex-1">
                <p className="text-sm font-medium text-foreground">Tap or Hover to Peek (3s)</p>
                <p className="text-xs text-muted-foreground">
                  Briefly reveal a single masked value on hold or hover.
                </p>
              </div>
              <ToggleSwitch
                checked={privacySettings.peekOnHold}
                onToggle={() =>
                  updatePrivacySettings(
                    { peekOnHold: !privacySettings.peekOnHold },
                    { persistDb: true }
                  )
                }
                ariaLabel="Tap or Hover to Peek"
              />
            </div>

            <div className="h-px bg-border/60" />

            <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={isSigningOutOthers}
                onClick={handleSignOutOthers}
                className="gap-1.5 cursor-pointer text-xs"
              >
                <LogOut size={13} />
                {isSigningOutOthers ? "Signing out..." : "Sign out other devices"}
              </Button>
              <Link
                href="/settings/privacy-security"
                className="inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline"
              >
                <Shield size={13} />
                Password &amp; security
                <ArrowUpRight size={13} />
              </Link>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Currency, Number Formatting & Budget Cycle */}
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-base flex items-center gap-2">
            <Coins size={16} className="text-primary" />
            Currency, Formatting &amp; Budget Cycle
          </CardTitle>
          <CardDescription className="text-xs">
            How money, budget warnings, and monthly cycles behave across your ledger.
          </CardDescription>
        </CardHeader>
        <CardContent className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="min-w-0 flex-1">
              <p className="text-sm font-medium text-foreground">Base Currency</p>
              <p className="text-xs text-muted-foreground">Primary symbol and currency label.</p>
            </div>
            <div className="w-full sm:w-56 shrink-0">
              <Select
                value={currency}
                onValueChange={(val) => {
                  if (val && val !== currency) {
                    saveFinancialPatch({
                      currency: val,
                      successMessage: `Base currency updated to ${val}`,
                    });
                  }
                }}
              >
                <SelectTrigger className="w-full h-9 text-base lg:text-xs" aria-label="Base Currency">
                  <SelectValue placeholder="Select currency">
                    {(val: any) =>
                      CURRENCIES.find((c) => c.code === val)?.label || val || "Select currency"
                    }
                  </SelectValue>
                </SelectTrigger>
                <SelectContent>
                  {CURRENCIES.map((c) => (
                    <SelectItem key={c.code} value={c.code} label={c.label} className="text-xs">
                      {c.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>

          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="min-w-0 flex-1">
              <p className="text-sm font-medium text-foreground">Number Grouping</p>
              <p className="text-xs text-muted-foreground">Comma placement for large figures.</p>
            </div>
            <div className="w-full sm:w-56 shrink-0">
              <Select
                value={numberFormatting}
                onValueChange={(val) => {
                  if (val && val !== numberFormatting) {
                    saveFinancialPatch({
                      numberFormatting: val,
                      successMessage: "Number formatting updated",
                    });
                  }
                }}
              >
                <SelectTrigger className="w-full h-9 text-base lg:text-xs" aria-label="Number Grouping">
                  <SelectValue placeholder="Select format">
                    {(val: any) =>
                      NUMBER_FORMATS.find((f) => f.id === val)?.label || "Standard (1,234,567.89)"
                    }
                  </SelectValue>
                </SelectTrigger>
                <SelectContent>
                  {NUMBER_FORMATS.map((f) => (
                    <SelectItem key={f.id} value={f.id} label={f.label} className="text-xs">
                      {f.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>

          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-2 border-t border-border/60">
            <div className="min-w-0 flex-1">
              <p className="text-sm font-medium text-foreground">Budget Warning Threshold</p>
              <p className="text-xs text-muted-foreground">
                Highlight category bars in red once spent reaches this %.
              </p>
            </div>
            <div className="inline-flex flex-wrap max-w-full rounded-xl border border-border bg-muted/40 p-1 gap-1 self-start sm:self-auto shrink-0">
              {WARNING_THRESHOLDS.map((pct) => {
                const active = warningThreshold === pct;
                return (
                  <button
                    key={pct}
                    type="button"
                    aria-pressed={active}
                    onClick={() => {
                      if (pct !== warningThreshold) {
                        saveFinancialPatch({
                          budgetWarningThreshold: pct,
                          successMessage: `Budget warning set to ${pct}%`,
                        });
                      }
                    }}
                    className={`rounded-lg px-2.5 py-1 text-xs font-medium font-numbers transition-colors cursor-pointer ${
                      active
                        ? "bg-background text-foreground shadow-xs border border-border/70"
                        : "text-muted-foreground hover:text-foreground"
                    }`}
                  >
                    {pct}%
                  </button>
                );
              })}
            </div>
          </div>

          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-2 border-t border-border/60">
            <div className="flex items-start gap-2.5 min-w-0 flex-1">
              <CalendarClock size={16} className="text-muted-foreground mt-0.5 shrink-0" />
              <div className="min-w-0">
                <p className="text-sm font-medium text-foreground">
                  {cycleConfig.cycleStartDay === 1 && !cycleConfig.shiftWeekendToFriday
                    ? "Calendar Month (Starts Day 1)"
                    : `Custom Payday Cycle (Starts Day ${cycleConfig.cycleStartDay}${
                        cycleConfig.shiftWeekendToFriday ? ", shifts weekends" : ""
                      })`}
                </p>
                <p className="text-xs text-muted-foreground">
                  Active cycle: {activeCycle.rangeLabel}
                </p>
              </div>
            </div>
            <Link href="/settings/financial-preferences">
              <Button type="button" variant="outline" size="sm" className="gap-1 cursor-pointer">
                Configure
                <ArrowUpRight size={13} />
              </Button>
            </Link>
          </div>

          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-2 border-t border-border/60 lg:col-span-2">
            <div className="min-w-0 flex-1">
              <p className="text-sm font-medium text-foreground">Ledger Timezone</p>
              <p className="text-xs text-muted-foreground">
                Determines daily boundaries and budget cycle rollover dates.
              </p>
            </div>
            <div className="w-full sm:w-56 shrink-0">
              <Select
                value={timezone}
                onValueChange={(val) => {
                  if (!val || val === timezone) return;
                  const prev = timezone;
                  setTimezone(val);
                  startTransition(async () => {
                    try {
                      await updatePreferences({ timezone: val });
                      toast.success(`Timezone updated to ${val}`);
                    } catch {
                      setTimezone(prev);
                      toast.error("Failed to update timezone");
                    }
                  });
                }}
              >
                <SelectTrigger className="w-full h-9 text-base lg:text-xs" aria-label="Ledger Timezone">
                  <SelectValue placeholder="Select timezone" />
                </SelectTrigger>
                <SelectContent>
                  {(TIMEZONES.includes(timezone) ? TIMEZONES : [timezone, ...TIMEZONES]).map((tz) => (
                    <SelectItem key={tz} value={tz} label={tz} className="text-xs">
                      {tz}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Data Backups & Shortcuts */}
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-base">Data Backups &amp; Quick Links</CardTitle>
          <CardDescription className="text-xs">
            Export your ledger anytime or jump straight to categories and linked accounts.
          </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2.5">
            <form action="/api/export/transactions" method="POST">
              <Button type="submit" variant="outline" size="sm" className="gap-1.5 cursor-pointer">
                <Download size={14} />
                Export CSV
              </Button>
            </form>
            <form action="/api/export/archive" method="POST">
              <Button type="submit" variant="outline" size="sm" className="gap-1.5 cursor-pointer">
                <Database size={14} />
                JSON Archive
              </Button>
            </form>
          </div>
          <div className="flex flex-wrap items-center gap-4 text-xs font-medium text-primary">
            <Link href="/settings/categories" className="inline-flex items-center gap-1 hover:underline">
              Categories
              <ArrowUpRight size={13} />
            </Link>
            <Link href="/settings/connected-accounts" className="inline-flex items-center gap-1 hover:underline">
              Connected Accounts
              <ArrowUpRight size={13} />
            </Link>
            <Link href="/settings/notifications" className="inline-flex items-center gap-1 hover:underline">
              Notifications
              <ArrowUpRight size={13} />
            </Link>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
