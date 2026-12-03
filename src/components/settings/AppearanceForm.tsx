"use client";

import React, { useState, useEffect, useRef } from "react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { useTheme } from "next-themes";
import { Monitor, Moon, Sun, CheckCircle2, Sparkles } from "lucide-react";
import { useRouter } from "next/navigation";
import { updateAppearance } from "@/app/profile/actions";
import { useNavPlacement } from "@/components/layout/nav-shell";
import { usePreferences } from "@/components/providers/preferences-provider";
import { toast } from "sonner";

export const COLOR_PRESETS = [
  { name: "FinSpace Indigo", hex: "#5B8CFF" },
  { name: "Sapphire Blue", hex: "#2563eb" },
  { name: "Royal Indigo", hex: "#4f46e5" },
  { name: "Sky Cerulean", hex: "#0284c7" },
  { name: "Ocean Teal", hex: "#0891b2" },
  { name: "Emerald Green", hex: "#10b981" },
  { name: "Violet Purple", hex: "#8b5cf6" },
  { name: "Amber Gold", hex: "#f59e0b" },
  { name: "Rose Pink", hex: "#ec4899" },
  { name: "Slate Minimal", hex: "#475569" },
];

export function AppearanceForm({ 
  initialData 
}: { 
  initialData: {
    themePreference: string;
    accentColor: string;
    compactDensity: boolean;
    reducedMotion: boolean;
    navPlacement?: 'side' | 'top';
  } 
}) {
  const router = useRouter();
  const { setTheme, theme } = useTheme();
  const { setNavPlacement, previewNavPlacement } = useNavPlacement();
  const { updateClientPreferences } = usePreferences();
  const [isLoading, setIsLoading] = useState(false);

  const initialNavPlacement = initialData.navPlacement || 'side';
  const initialTheme = initialData.themePreference || 'system';
  const initialAccent = initialData.accentColor || '#5B8CFF';

  const [accentColor, setAccentColor] = useState(initialAccent);
  const [customColorInput, setCustomColorInput] = useState(initialAccent);
  const [compactDensity, setCompactDensity] = useState(initialData.compactDensity || false);
  const [reducedMotion, setReducedMotion] = useState(initialData.reducedMotion || false);
  const [navPlacement, setLocalNavPlacement] = useState<'side' | 'top'>(initialNavPlacement);
  const [localThemePref, setLocalThemePref] = useState(initialTheme);

  const isSavedRef = useRef(false);

  const initialRef = useRef({
    navPlacement: initialNavPlacement,
    theme: initialTheme,
    accent: initialAccent,
    compactDensity: Boolean(initialData.compactDensity),
    reducedMotion: Boolean(initialData.reducedMotion),
  });

  useEffect(() => {
    initialRef.current = {
      navPlacement: initialNavPlacement,
      theme: initialTheme,
      accent: initialAccent,
      compactDensity: Boolean(initialData.compactDensity),
      reducedMotion: Boolean(initialData.reducedMotion),
    };
  }, [initialNavPlacement, initialTheme, initialAccent, initialData.compactDensity, initialData.reducedMotion]);

  // Keep references stable for unmount cleanup so unstable context callbacks never trigger premature revert
  const setThemeRef = useRef(setTheme);
  useEffect(() => {
    setThemeRef.current = setTheme;
  }, [setTheme]);

  const previewNavPlacementRef = useRef(previewNavPlacement);
  useEffect(() => {
    previewNavPlacementRef.current = previewNavPlacement;
  }, [previewNavPlacement]);

  // Sync localThemePref when theme changes externally (e.g. from header ThemeToggle)
  const [prevTheme, setPrevTheme] = useState(theme);
  if (theme !== prevTheme) {
    setPrevTheme(theme);
    if (theme === 'light' || theme === 'dark' || theme === 'system') {
      setLocalThemePref(theme);
    }
  }

  // Sync state if server initialData updates
  const [prevProps, setPrevProps] = useState({ initialNavPlacement, initialTheme, initialAccent });
  if (
    prevProps.initialNavPlacement !== initialNavPlacement ||
    prevProps.initialTheme !== initialTheme ||
    prevProps.initialAccent !== initialAccent
  ) {
    setPrevProps({ initialNavPlacement, initialTheme, initialAccent });
    setLocalNavPlacement(initialNavPlacement);
    setLocalThemePref(initialTheme);
    setAccentColor(initialAccent);
    setCustomColorInput(initialAccent);
  }

  // Live preview layout change in-memory without saving to database or cookies
  const handleNavPlacementChange = (placement: 'side' | 'top') => {
    setLocalNavPlacement(placement);
    previewNavPlacement(placement);
  };

  // Live preview theme change on this page without saving to database
  const handleThemeSelect = (t: string) => {
    setLocalThemePref(t);
    setTheme(t);
  };

  // Live preview accent color on this page without saving to database
  const applyAccentPreview = (color: string) => {
    document.documentElement.style.setProperty('--primary', color, 'important');
    document.documentElement.style.setProperty('--ring', color, 'important');
  };

  const handleAccentSelect = (color: string) => {
    setAccentColor(color);
    setCustomColorInput(color);
    applyAccentPreview(color);
  };

  const handleCustomColorChange = (hex: string) => {
    setCustomColorInput(hex);
    if (/^#[0-9A-F]{6}$/i.test(hex)) {
      setAccentColor(hex);
      applyAccentPreview(hex);
    }
  };

  // Live preview compact density toggle
  const handleToggleCompact = () => {
    const next = !compactDensity;
    setCompactDensity(next);
    if (next) {
      document.documentElement.setAttribute('data-density', 'compact');
    } else {
      document.documentElement.removeAttribute('data-density');
    }
  };

  // Live preview reduced motion toggle
  const handleToggleReducedMotion = () => {
    const next = !reducedMotion;
    setReducedMotion(next);
    if (next) {
      document.documentElement.setAttribute('data-reduced-motion', 'true');
    } else {
      document.documentElement.removeAttribute('data-reduced-motion');
    }
  };

  // Revert preview back to saved initial preferences
  const handleDiscard = () => {
    const init = initialRef.current;
    setLocalNavPlacement(init.navPlacement);
    previewNavPlacementRef.current(init.navPlacement);

    setLocalThemePref(init.theme);
    setThemeRef.current(init.theme);

    setAccentColor(init.accent);
    setCustomColorInput(init.accent);
    applyAccentPreview(init.accent);

    setCompactDensity(init.compactDensity);
    if (init.compactDensity) {
      document.documentElement.setAttribute('data-density', 'compact');
    } else {
      document.documentElement.removeAttribute('data-density');
    }

    setReducedMotion(init.reducedMotion);
    if (init.reducedMotion) {
      document.documentElement.setAttribute('data-reduced-motion', 'true');
    } else {
      document.documentElement.removeAttribute('data-reduced-motion');
    }

    try {
      localStorage.setItem('theme', init.theme);
    } catch {}

    toast.info("Changes discarded");
  };

  // Cleanup: if user navigates away or reloads without saving, revert previewed states back to initial!
  // Empty dependency array ensures this cleanup ONLY runs on actual unmount, never on render or theme change.
  useEffect(() => {
    const handleBeforeUnload = () => {
      if (!isSavedRef.current) {
        try {
          localStorage.setItem('theme', initialRef.current.theme);
        } catch {}
      }
    };
    window.addEventListener('beforeunload', handleBeforeUnload);

    return () => {
      window.removeEventListener('beforeunload', handleBeforeUnload);
      if (!isSavedRef.current) {
        const init = initialRef.current;
        previewNavPlacementRef.current(init.navPlacement);
        setThemeRef.current(init.theme);
        try {
          localStorage.setItem('theme', init.theme);
        } catch {}
        if (init.accent) {
          document.documentElement.style.setProperty('--primary', init.accent, 'important');
          document.documentElement.style.setProperty('--ring', init.accent, 'important');
        }
        if (init.compactDensity) {
          document.documentElement.setAttribute('data-density', 'compact');
        } else {
          document.documentElement.removeAttribute('data-density');
        }
        if (init.reducedMotion) {
          document.documentElement.setAttribute('data-reduced-motion', 'true');
        } else {
          document.documentElement.removeAttribute('data-reduced-motion');
        }
      }
    };
  }, []);

  async function handleSave() {
    try {
      setIsLoading(true);
      isSavedRef.current = true;

      // Save all preferences together to database and set cookie
      await updateAppearance(localThemePref, accentColor, compactDensity, reducedMotion, navPlacement);

      // Persist client state, cookie, and theme permanently
      setNavPlacement(navPlacement, true);
      setTheme(localThemePref);
      applyAccentPreview(accentColor);
      updateClientPreferences({
        accentColor,
        compactDensity,
        reducedMotion,
      });

      router.refresh();
      toast.success("Appearance preferences saved successfully");
    } catch {
      isSavedRef.current = false;
      toast.error("Failed to update appearance");
    } finally {
      setIsLoading(false);
    }
  }

  const isPresetSelected = COLOR_PRESETS.some(p => p.hex.toLowerCase() === accentColor.toLowerCase());

  const hasChanges =
    navPlacement !== initialNavPlacement ||
    localThemePref !== initialTheme ||
    accentColor.toLowerCase() !== initialAccent.toLowerCase() ||
    compactDensity !== Boolean(initialData.compactDensity) ||
    reducedMotion !== Boolean(initialData.reducedMotion);

  return (
    <div className="space-y-6">
      {/* Live Interactive Preview Card */}
      <Card className="border-primary/30 bg-primary/5 transition-all">
        <CardHeader className="pb-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Sparkles className="w-5 h-5 text-primary" />
              <CardTitle className="text-base font-semibold">Live Interface Preview</CardTitle>
            </div>
            <Badge variant="outline" className="border-primary/40 text-primary font-mono text-xs">
              {accentColor.toUpperCase()}
            </Badge>
          </div>
          <CardDescription>
            Changes to accent color, density, and theme are rendered in real-time below.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="p-4 rounded-xl bg-card border border-border shadow-xs flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <div 
                className="w-10 h-10 rounded-xl flex items-center justify-center text-white shadow-sm font-semibold text-sm transition-transform"
                style={{ backgroundColor: accentColor }}
              >
                FS
              </div>
              <div>
                <p className="text-sm font-medium">FinSpace Elements</p>
                <p className="text-xs text-muted-foreground">
                  Density: <span className="font-semibold text-foreground">{compactDensity ? "Compact" : "Standard"}</span> • Motion: <span className="font-semibold text-foreground">{reducedMotion ? "Reduced" : "Standard"}</span>
                </p>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2.5">
              <Button size="sm" style={{ backgroundColor: accentColor, color: '#ffffff' }}>
                Primary Action
              </Button>
              <Button size="sm" variant="outline" className="border-primary/50 text-foreground">
                Secondary
              </Button>
              <Badge className="bg-primary/15 text-primary border-primary/30 hover:bg-primary/20 whitespace-nowrap">
                Active State
              </Badge>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Desktop-only: phones and tablets always keep their own bottom navigation. */}
      <Card className="hidden lg:block">
        <CardHeader>
          <CardTitle>Desktop Navigation Placement</CardTitle>
          <CardDescription>
            Choose between a classic sidebar on the left or a top horizontal navbar. This applies to
            desktop screens only — phones and tablets always use the bottom navigation bar.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <button 
              type="button"
              onClick={() => handleNavPlacementChange('side')}
              className={`flex flex-col items-start p-5 border-2 rounded-xl transition-all text-left cursor-pointer ${
                navPlacement === 'side' ? 'border-primary bg-primary/5' : 'border-border hover:border-primary/50'
              }`}
            >
              <div className="w-full h-24 rounded-lg bg-card border border-border/80 mb-3 p-2 flex gap-2">
                <div className="w-8 h-full rounded bg-primary/20 border border-primary/30 flex flex-col gap-1.5 p-1">
                  <div className="w-full h-1.5 bg-primary/80 rounded-xs" />
                  <div className="w-full h-1 bg-primary/50 rounded-xs" />
                  <div className="w-full h-1 bg-primary/50 rounded-xs" />
                  <div className="w-full h-1 bg-primary/50 rounded-xs" />
                </div>
                <div className="flex-1 h-full rounded bg-muted/40 p-1.5 flex flex-col gap-1.5">
                  <div className="w-16 h-2 bg-muted-foreground/30 rounded" />
                  <div className="w-full flex-1 bg-background/60 rounded border border-border/40" />
                </div>
              </div>
              <div className="flex items-center justify-between w-full">
                <div>
                  <span className="font-medium text-sm">Sidebar (Left)</span>
                  <p className="text-xs text-muted-foreground">Classic dashboard with vertical left menu</p>
                </div>
                {navPlacement === 'side' && <CheckCircle2 size={18} className="text-primary shrink-0 ml-2" />}
              </div>
            </button>

            <button 
              type="button"
              onClick={() => handleNavPlacementChange('top')}
              className={`flex flex-col items-start p-5 border-2 rounded-xl transition-all text-left cursor-pointer ${
                navPlacement === 'top' ? 'border-primary bg-primary/5' : 'border-border hover:border-primary/50'
              }`}
            >
              <div className="w-full h-24 rounded-lg bg-card border border-border/80 mb-3 p-2 flex flex-col gap-2">
                <div className="w-full h-6 rounded bg-primary/20 border border-primary/30 flex items-center justify-between px-2">
                  <div className="flex items-center gap-1.5">
                    <div className="w-2.5 h-2.5 rounded-full bg-primary" />
                    <div className="w-8 h-1 bg-primary/80 rounded" />
                  </div>
                  <div className="flex items-center gap-1">
                    <div className="w-4 h-1 bg-primary/50 rounded" />
                    <div className="w-4 h-1 bg-primary/50 rounded" />
                    <div className="w-4 h-1 bg-primary/50 rounded" />
                  </div>
                </div>
                <div className="flex-1 w-full rounded bg-muted/40 p-1.5 flex flex-col gap-1.5">
                  <div className="w-20 h-2 bg-muted-foreground/30 rounded" />
                  <div className="w-full flex-1 bg-background/60 rounded border border-border/40" />
                </div>
              </div>
              <div className="flex items-center justify-between w-full">
                <div>
                  <span className="font-medium text-sm">Top Navbar</span>
                  <p className="text-xs text-muted-foreground">Modern horizontal header across the top of the screen</p>
                </div>
                {navPlacement === 'top' && <CheckCircle2 size={18} className="text-primary shrink-0 ml-2" />}
              </div>
            </button>
          </div>
        </CardContent>
      </Card>

      {/* Theme Preferences */}
      <Card>
        <CardHeader>
          <CardTitle>Theme & Atmosphere</CardTitle>
          <CardDescription>Select your preferred lighting mode or match your operating system.</CardDescription>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            {/* Light Mode Card */}
            <button 
              type="button"
              onClick={() => handleThemeSelect('light')}
              className={`flex flex-col items-start p-4 border-2 rounded-2xl transition-all cursor-pointer text-left ${
                localThemePref === 'light' 
                  ? 'border-primary bg-primary/5 shadow-xs ring-1 ring-primary/30' 
                  : 'border-border hover:border-primary/50 bg-card/40'
              }`}
            >
              {/* Light UI Mockup Window */}
              <div className="w-full h-24 rounded-xl bg-slate-100 border border-slate-300 p-2 flex flex-col gap-1.5 mb-3 shadow-2xs">
                <div className="flex items-center gap-1 pb-1 border-b border-slate-200">
                  <div className="w-1.5 h-1.5 rounded-full bg-rose-400" />
                  <div className="w-1.5 h-1.5 rounded-full bg-amber-400" />
                  <div className="w-1.5 h-1.5 rounded-full bg-emerald-400" />
                </div>
                <div className="flex gap-2 flex-1 items-center">
                  <div className="w-6 h-full rounded-md bg-slate-200 flex flex-col gap-1 p-1">
                    <div className="w-full h-1 bg-slate-400 rounded-xs" />
                    <div className="w-full h-1 bg-slate-300 rounded-xs" />
                  </div>
                  <div className="flex-1 h-full rounded-md bg-white border border-slate-200 p-1.5 flex flex-col justify-between">
                    <div className="w-12 h-1.5 bg-primary/80 rounded-xs" />
                    <div className="w-full h-1 bg-slate-300 rounded-xs" />
                  </div>
                </div>
              </div>
              <div className="flex items-center justify-between w-full">
                <div>
                  <p className="font-semibold text-sm text-foreground flex items-center gap-1.5">
                    <Sun size={14} className="text-amber-500" />
                    <span>Light Mode</span>
                  </p>
                  <p className="text-[11px] text-muted-foreground mt-0.5">High-contrast daytime view</p>
                </div>
                {localThemePref === 'light' && <CheckCircle2 size={16} className="text-primary shrink-0 ml-1" />}
              </div>
            </button>

            {/* Dark Mode Card */}
            <button 
              type="button"
              onClick={() => handleThemeSelect('dark')}
              className={`flex flex-col items-start p-4 border-2 rounded-2xl transition-all cursor-pointer text-left ${
                localThemePref === 'dark' 
                  ? 'border-primary bg-primary/5 shadow-xs ring-1 ring-primary/30' 
                  : 'border-border hover:border-primary/50 bg-card/40'
              }`}
            >
              {/* Dark UI Mockup Window */}
              <div className="w-full h-24 rounded-xl bg-slate-900 border border-slate-700/80 p-2 flex flex-col gap-1.5 mb-3 shadow-2xs">
                <div className="flex items-center gap-1 pb-1 border-b border-slate-800">
                  <div className="w-1.5 h-1.5 rounded-full bg-rose-500/70" />
                  <div className="w-1.5 h-1.5 rounded-full bg-amber-500/70" />
                  <div className="w-1.5 h-1.5 rounded-full bg-emerald-500/70" />
                </div>
                <div className="flex gap-2 flex-1 items-center">
                  <div className="w-6 h-full rounded-md bg-slate-800 flex flex-col gap-1 p-1">
                    <div className="w-full h-1 bg-primary/80 rounded-xs" />
                    <div className="w-full h-1 bg-slate-700 rounded-xs" />
                  </div>
                  <div className="flex-1 h-full rounded-md bg-slate-950 border border-slate-800 p-1.5 flex flex-col justify-between">
                    <div className="w-12 h-1.5 bg-primary rounded-xs" />
                    <div className="w-full h-1 bg-slate-700 rounded-xs" />
                  </div>
                </div>
              </div>
              <div className="flex items-center justify-between w-full">
                <div>
                  <p className="font-semibold text-sm text-foreground flex items-center gap-1.5">
                    <Moon size={14} className="text-indigo-400" />
                    <span>Dark Mode</span>
                  </p>
                  <p className="text-[11px] text-muted-foreground mt-0.5">Cinematic luxury night view</p>
                </div>
                {localThemePref === 'dark' && <CheckCircle2 size={16} className="text-primary shrink-0 ml-1" />}
              </div>
            </button>

            {/* System Default Card */}
            <button 
              type="button"
              onClick={() => handleThemeSelect('system')}
              className={`flex flex-col items-start p-4 border-2 rounded-2xl transition-all cursor-pointer text-left ${
                localThemePref === 'system' 
                  ? 'border-primary bg-primary/5 shadow-xs ring-1 ring-primary/30' 
                  : 'border-border hover:border-primary/50 bg-card/40'
              }`}
            >
              {/* Split UI Mockup Window */}
              <div className="w-full h-24 rounded-xl border border-border p-2 flex flex-col gap-1.5 mb-3 shadow-2xs overflow-hidden relative bg-gradient-to-r from-slate-100 via-slate-200 to-slate-900">
                <div className="flex items-center gap-1 pb-1 border-b border-border/40">
                  <div className="w-1.5 h-1.5 rounded-full bg-slate-400" />
                  <div className="w-1.5 h-1.5 rounded-full bg-slate-400" />
                  <div className="w-1.5 h-1.5 rounded-full bg-slate-400" />
                </div>
                <div className="flex gap-2 flex-1 items-center">
                  <div className="w-6 h-full rounded-md bg-white/60 dark:bg-black/40 flex flex-col gap-1 p-1">
                    <div className="w-full h-1 bg-primary/70 rounded-xs" />
                  </div>
                  <div className="flex-1 h-full rounded-md bg-white/80 dark:bg-black/60 p-1.5 flex flex-col justify-between">
                    <div className="w-12 h-1.5 bg-primary/80 rounded-xs" />
                    <div className="w-full h-1 bg-slate-400/50 rounded-xs" />
                  </div>
                </div>
              </div>
              <div className="flex items-center justify-between w-full">
                <div>
                  <p className="font-semibold text-sm text-foreground flex items-center gap-1.5">
                    <Monitor size={14} className="text-muted-foreground" />
                    <span>System Sync</span>
                  </p>
                  <p className="text-[11px] text-muted-foreground mt-0.5">Auto-matches device OS</p>
                </div>
                {localThemePref === 'system' && <CheckCircle2 size={16} className="text-primary shrink-0 ml-1" />}
              </div>
            </button>
          </div>
        </CardContent>
      </Card>

      {/* Accent Color Selection */}
      <Card>
        <CardHeader>
          <CardTitle>Accent Color</CardTitle>
          <CardDescription>Choose from curated signature colors or enter your own custom hex.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-6">
          <div>
            <label className="text-xs font-semibold text-muted-foreground uppercase tracking-wider block mb-3">
              Curated Color Palettes
            </label>
            <div className="grid grid-cols-1 min-[380px]:grid-cols-2 sm:grid-cols-5 gap-3">
              {COLOR_PRESETS.map((preset) => {
                const isSelected = accentColor.toLowerCase() === preset.hex.toLowerCase();
                return (
                  <button 
                    key={preset.hex}
                    type="button"
                    onClick={() => handleAccentSelect(preset.hex)}
                    className={`flex items-center gap-2.5 p-2.5 rounded-xl border text-left transition-all cursor-pointer hover:border-primary/60 ${
                      isSelected ? 'border-primary bg-primary/10 ring-1 ring-primary' : 'border-border bg-card'
                    }`}
                  >
                    <div 
                      className="w-7 h-7 rounded-full shrink-0 flex items-center justify-center shadow-xs"
                      style={{ backgroundColor: preset.hex }}
                    >
                      {isSelected && <CheckCircle2 size={14} className="text-white" />}
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="text-xs font-medium leading-tight">{preset.name}</p>
                      <p className="text-[10px] text-muted-foreground font-mono">{preset.hex}</p>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="pt-4 border-t border-border/60">
            <label className="text-xs font-semibold text-muted-foreground uppercase tracking-wider block mb-3">
              Custom Accent Color
            </label>
            <div className="flex items-center gap-3 max-w-sm">
              <div className="relative flex items-center">
                <input 
                  type="color"
                  value={accentColor.startsWith('#') && accentColor.length === 7 ? accentColor : '#5B8CFF'}
                  onChange={(e) => handleAccentSelect(e.target.value)}
                  className="w-10 h-10 rounded-lg cursor-pointer border border-border p-0.5 bg-background overflow-hidden"
                  aria-label="Pick custom color"
                />
              </div>
              <div className="relative flex-1">
                <input 
                  type="text"
                  value={customColorInput}
                  onChange={(e) => handleCustomColorChange(e.target.value)}
                  placeholder="#5B8CFF"
                  maxLength={7}
                  className="w-full px-3 py-2 text-sm font-mono uppercase bg-background border border-border rounded-lg focus:outline-hidden focus:ring-2 focus:ring-primary"
                />
              </div>
              {!isPresetSelected && (
                <Badge variant="outline" className="border-primary/50 text-primary shrink-0">
                  Custom
                </Badge>
              )}
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Interface Settings */}
      <Card>
        <CardHeader>
          <CardTitle>Interface Settings</CardTitle>
          <CardDescription>Adjust layout spacing, table densities, and animation behavior.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-6">
          <div className="flex items-center justify-between gap-4">
            <div className="space-y-0.5 min-w-0 flex-1">
              <label className="text-sm font-medium">Compact Density</label>
              <p className="text-xs text-muted-foreground">Reduce vertical padding in tables, lists, and widget cards for denser data.</p>
            </div>
            <button 
              type="button"
              role="switch"
              aria-checked={compactDensity}
              onClick={handleToggleCompact}
              className={`w-11 h-6 rounded-full p-1 cursor-pointer transition-colors shrink-0 ${compactDensity ? 'bg-primary' : 'bg-muted border border-border'}`}
              aria-label="Toggle compact density"
            >
              <div className={`w-4 h-4 rounded-full bg-white shadow-xs transition-transform ${compactDensity ? 'translate-x-5' : 'translate-x-0'}`} />
            </button>
          </div>

          <div className="flex items-center justify-between gap-4">
            <div className="space-y-0.5 min-w-0 flex-1">
              <label className="text-sm font-medium">Reduced Motion</label>
              <p className="text-xs text-muted-foreground">Minimize decorative animations, chart transitions, and floating effects.</p>
            </div>
            <button 
              type="button"
              role="switch"
              aria-checked={reducedMotion}
              onClick={handleToggleReducedMotion}
              className={`w-11 h-6 rounded-full p-1 cursor-pointer transition-colors shrink-0 ${reducedMotion ? 'bg-primary' : 'bg-muted border border-border'}`}
              aria-label="Toggle reduced motion"
            >
              <div className={`w-4 h-4 rounded-full bg-white shadow-xs transition-transform ${reducedMotion ? 'translate-x-5' : 'translate-x-0'}`} />
            </button>
          </div>
          
          <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 pt-4 border-t border-border/50">
            <p className="text-xs text-muted-foreground">
              {hasChanges
                ? "Previewing unsaved changes. Click Save Preferences to apply or Discard Changes to revert."
                : "Preferences are saved to your account and persist across sessions."}
            </p>
            <div className="flex items-center gap-2 self-end sm:self-auto">
              {hasChanges && (
                <Button 
                  type="button" 
                  variant="outline" 
                  onClick={handleDiscard} 
                  disabled={isLoading}
                >
                  Discard Changes
                </Button>
              )}
              <Button onClick={handleSave} disabled={isLoading}>
                {isLoading ? "Saving..." : "Save Preferences"}
              </Button>
            </div>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
