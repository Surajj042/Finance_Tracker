"use client";

import React, { useState, useEffect, useRef } from "react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { useTheme } from "next-themes";
import { Monitor, Moon, Sun, CheckCircle2, PanelLeft, PanelTop } from "lucide-react";
import { useRouter } from "next/navigation";
import { updateAppearance } from "@/app/(workspace)/profile/actions";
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
  initialData,
}: {
  initialData: {
    themePreference: string;
    accentColor: string;
    compactDensity: boolean;
    reducedMotion: boolean;
    navPlacement?: "side" | "top";
  };
}) {
  const router = useRouter();
  const { setTheme, theme } = useTheme();
  const { setNavPlacement, previewNavPlacement } = useNavPlacement();
  const { updateClientPreferences } = usePreferences();
  const [isLoading, setIsLoading] = useState(false);

  const initialNavPlacement = initialData.navPlacement || "side";
  const initialTheme = initialData.themePreference || "system";
  const initialAccent = initialData.accentColor || "#5B8CFF";

  const [accentColor, setAccentColor] = useState(initialAccent);
  const [customColorInput, setCustomColorInput] = useState(initialAccent);
  const [compactDensity, setCompactDensity] = useState(initialData.compactDensity || false);
  const [reducedMotion, setReducedMotion] = useState(initialData.reducedMotion || false);
  const [navPlacement, setLocalNavPlacement] = useState<"side" | "top">(initialNavPlacement);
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

  const setThemeRef = useRef(setTheme);
  useEffect(() => {
    setThemeRef.current = setTheme;
  }, [setTheme]);

  const previewNavPlacementRef = useRef(previewNavPlacement);
  useEffect(() => {
    previewNavPlacementRef.current = previewNavPlacement;
  }, [previewNavPlacement]);

  const [prevTheme, setPrevTheme] = useState(theme);
  if (theme !== prevTheme) {
    setPrevTheme(theme);
    if (theme === "light" || theme === "dark" || theme === "system") {
      setLocalThemePref(theme);
    }
  }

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

  const handleNavPlacementChange = (placement: "side" | "top") => {
    setLocalNavPlacement(placement);
    previewNavPlacement(placement);
  };

  const handleThemeSelect = (t: string) => {
    setLocalThemePref(t);
    setTheme(t);
  };

  const applyAccentPreview = (color: string) => {
    document.documentElement.style.setProperty("--primary", color, "important");
    document.documentElement.style.setProperty("--ring", color, "important");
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

  const handleToggleCompact = () => {
    const next = !compactDensity;
    setCompactDensity(next);
    if (next) document.documentElement.setAttribute("data-density", "compact");
    else document.documentElement.removeAttribute("data-density");
  };

  const handleToggleReducedMotion = () => {
    const next = !reducedMotion;
    setReducedMotion(next);
    if (next) document.documentElement.setAttribute("data-reduced-motion", "true");
    else document.documentElement.removeAttribute("data-reduced-motion");
  };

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
    if (init.compactDensity) document.documentElement.setAttribute("data-density", "compact");
    else document.documentElement.removeAttribute("data-density");

    setReducedMotion(init.reducedMotion);
    if (init.reducedMotion) document.documentElement.setAttribute("data-reduced-motion", "true");
    else document.documentElement.removeAttribute("data-reduced-motion");

    try {
      localStorage.setItem("theme", init.theme);
    } catch {}

    toast.info("Changes discarded");
  };

  useEffect(() => {
    const handleBeforeUnload = () => {
      if (!isSavedRef.current) {
        try {
          localStorage.setItem("theme", initialRef.current.theme);
        } catch {}
      }
    };
    window.addEventListener("beforeunload", handleBeforeUnload);

    return () => {
      window.removeEventListener("beforeunload", handleBeforeUnload);
      if (!isSavedRef.current) {
        const init = initialRef.current;
        previewNavPlacementRef.current(init.navPlacement);
        setThemeRef.current(init.theme);
        try {
          localStorage.setItem("theme", init.theme);
        } catch {}
        if (init.accent) {
          document.documentElement.style.setProperty("--primary", init.accent, "important");
          document.documentElement.style.setProperty("--ring", init.accent, "important");
        }
        if (init.compactDensity) document.documentElement.setAttribute("data-density", "compact");
        else document.documentElement.removeAttribute("data-density");
        if (init.reducedMotion) document.documentElement.setAttribute("data-reduced-motion", "true");
        else document.documentElement.removeAttribute("data-reduced-motion");
      }
    };
  }, []);

  async function handleSave() {
    try {
      setIsLoading(true);
      isSavedRef.current = true;

      await updateAppearance(localThemePref, accentColor, compactDensity, reducedMotion, navPlacement);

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

  const isPresetSelected = COLOR_PRESETS.some(
    (p) => p.hex.toLowerCase() === accentColor.toLowerCase()
  );

  const hasChanges =
    navPlacement !== initialNavPlacement ||
    localThemePref !== initialTheme ||
    accentColor.toLowerCase() !== initialAccent.toLowerCase() ||
    compactDensity !== Boolean(initialData.compactDensity) ||
    reducedMotion !== Boolean(initialData.reducedMotion);

  const themeOptions = [
    { id: "light", label: "Light Mode", description: "Warm editorial daylight surface", icon: Sun },
    { id: "dark", label: "Dark Mode", description: "Low-glare dark workspace", icon: Moon },
    { id: "system", label: "System Sync", description: "Follows your device theme", icon: Monitor },
  ];

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-stretch">
        {/* Theme Preferences */}
        <Card className="h-full">
          <CardHeader className="pb-3">
            <CardTitle className="text-base">Theme</CardTitle>
            <CardDescription className="text-xs">
              Select your lighting mode or match your operating system.
            </CardDescription>
          </CardHeader>
          <CardContent className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            {themeOptions.map((opt) => {
              const Icon = opt.icon;
              const active = localThemePref === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => handleThemeSelect(opt.id)}
                  className={`flex flex-col justify-between gap-3 p-3.5 rounded-xl border text-left transition-colors cursor-pointer ${
                    active
                      ? "border-primary bg-primary/5 ring-1 ring-primary/25"
                      : "border-border bg-background/50 hover:bg-accent/40"
                  }`}
                >
                  <div className="flex items-center justify-between w-full">
                    <div className="size-8 rounded-lg bg-accent/70 text-foreground flex items-center justify-center">
                      <Icon size={15} className={active ? "text-primary" : "text-muted-foreground"} />
                    </div>
                    {active && <CheckCircle2 size={15} className="text-primary shrink-0" />}
                  </div>
                  <div>
                    <p className="font-medium text-sm text-foreground">{opt.label}</p>
                    <p className="text-xs text-muted-foreground mt-0.5">{opt.description}</p>
                  </div>
                </button>
              );
            })}
          </CardContent>
        </Card>

        {/* Desktop Navigation Placement */}
        <Card className="hidden lg:flex h-full">
          <CardHeader className="pb-3">
            <CardTitle className="text-base">Navigation Bar</CardTitle>
            <CardDescription className="text-xs">
              Choose between the left sidebar or horizontal top bar on desktop screens.
            </CardDescription>
          </CardHeader>
          <CardContent className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {[
              {
                id: "side" as const,
                label: "Sidebar (Left)",
                description: "Persistent vertical menu with quick actions",
                icon: PanelLeft,
              },
              {
                id: "top" as const,
                label: "Top Navbar",
                description: "Full-width header across the top of the workspace",
                icon: PanelTop,
              },
            ].map((opt) => {
              const Icon = opt.icon;
              const active = navPlacement === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => handleNavPlacementChange(opt.id)}
                  className={`flex flex-col justify-between gap-3 p-3.5 rounded-xl border text-left transition-colors cursor-pointer ${
                    active
                      ? "border-primary bg-primary/5 ring-1 ring-primary/25"
                      : "border-border bg-background/50 hover:bg-accent/40"
                  }`}
                >
                  <div className="flex items-center justify-between w-full">
                    <div className="size-8 rounded-lg bg-accent/70 text-foreground flex items-center justify-center">
                      <Icon size={15} className={active ? "text-primary" : "text-muted-foreground"} />
                    </div>
                    {active && <CheckCircle2 size={15} className="text-primary shrink-0" />}
                  </div>
                  <div>
                    <p className="font-medium text-sm text-foreground">{opt.label}</p>
                    <p className="text-xs text-muted-foreground mt-0.5">{opt.description}</p>
                  </div>
                </button>
              );
            })}
          </CardContent>
        </Card>
      </div>

      {/* Accent Color Selection */}
      <Card>
        <CardHeader className="pb-3">
          <div className="flex items-center justify-between gap-2">
            <div>
              <CardTitle className="text-base">Accent Color</CardTitle>
              <CardDescription className="text-xs mt-0.5">
                Choose a curated accent color or enter a custom hex code.
              </CardDescription>
            </div>
            <Badge variant="outline" className="font-mono text-xs shrink-0">
              {accentColor.toUpperCase()}
            </Badge>
          </div>
        </CardHeader>
        <CardContent className="space-y-5">
          <div className="grid grid-cols-1 min-[380px]:grid-cols-2 sm:grid-cols-5 gap-2.5">
            {COLOR_PRESETS.map((preset) => {
              const isSelected = accentColor.toLowerCase() === preset.hex.toLowerCase();
              return (
                <button
                  key={preset.hex}
                  type="button"
                  onClick={() => handleAccentSelect(preset.hex)}
                  className={`flex items-center gap-2.5 p-2.5 rounded-xl border text-left transition-colors cursor-pointer ${
                    isSelected
                      ? "border-primary bg-primary/5 ring-1 ring-primary/30"
                      : "border-border bg-background/50 hover:bg-accent/40"
                  }`}
                >
                  <div
                    className="size-6 rounded-full shrink-0 flex items-center justify-center shadow-2xs"
                    style={{ backgroundColor: preset.hex }}
                  >
                    {isSelected && <CheckCircle2 size={13} className="text-white" />}
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="text-xs font-medium leading-tight truncate">{preset.name}</p>
                    <p className="text-[10px] text-muted-foreground font-mono">{preset.hex}</p>
                  </div>
                </button>
              );
            })}
          </div>

          <div className="pt-4 border-t border-border/60 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <p className="text-sm font-medium text-foreground">Custom Hex Color</p>
              <p className="text-xs text-muted-foreground">Pick any brand or personal accent shade.</p>
            </div>
            <div className="flex items-center gap-2.5 w-full sm:w-64">
              <input
                type="color"
                value={accentColor.startsWith("#") && accentColor.length === 7 ? accentColor : "#5B8CFF"}
                onChange={(e) => handleAccentSelect(e.target.value)}
                className="size-10 rounded-lg cursor-pointer border border-border p-0.5 bg-background shrink-0"
                aria-label="Pick custom color"
              />
              <input
                type="text"
                value={customColorInput}
                onChange={(e) => handleCustomColorChange(e.target.value)}
                placeholder="#5B8CFF"
                maxLength={7}
                className="flex-1 min-w-0 px-3 py-2 text-base lg:text-sm font-mono uppercase bg-background border border-border rounded-lg focus:outline-hidden focus:ring-2 focus:ring-primary"
              />
              {!isPresetSelected && (
                <Badge variant="secondary" className="text-xs shrink-0">
                  Custom
                </Badge>
              )}
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Density & Motion */}
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-base">Density &amp; Motion</CardTitle>
          <CardDescription className="text-xs">
            Adjust spacing across tables and cards, or minimize animations.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex items-center justify-between gap-4 py-1">
            <div className="space-y-0.5 min-w-0 flex-1">
              <p className="text-sm font-medium text-foreground">Compact Density</p>
              <p className="text-xs text-muted-foreground">
                Reduce vertical padding in tables, lists, and widget cards.
              </p>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={compactDensity}
              onClick={handleToggleCompact}
              className={`w-10 h-5 rounded-full p-0.5 cursor-pointer transition-colors shrink-0 ${
                compactDensity ? "bg-primary" : "bg-muted border border-border"
              }`}
              aria-label="Toggle compact density"
            >
              <div
                className={`w-4 h-4 rounded-full bg-white shadow-xs transition-transform ${
                  compactDensity ? "translate-x-5" : "translate-x-0"
                }`}
              />
            </button>
          </div>

          <div className="h-px bg-border/60" />

          <div className="flex items-center justify-between gap-4 py-1">
            <div className="space-y-0.5 min-w-0 flex-1">
              <p className="text-sm font-medium text-foreground">Reduced Motion</p>
              <p className="text-xs text-muted-foreground">
                Minimize decorative animations and chart transitions.
              </p>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={reducedMotion}
              onClick={handleToggleReducedMotion}
              className={`w-10 h-5 rounded-full p-0.5 cursor-pointer transition-colors shrink-0 ${
                reducedMotion ? "bg-primary" : "bg-muted border border-border"
              }`}
              aria-label="Toggle reduced motion"
            >
              <div
                className={`w-4 h-4 rounded-full bg-white shadow-xs transition-transform ${
                  reducedMotion ? "translate-x-5" : "translate-x-0"
                }`}
              />
            </button>
          </div>

          <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 pt-4 border-t border-border/60">
            <p className="text-xs text-muted-foreground">
              {hasChanges
                ? "Previewing unsaved changes. Save to apply across sessions or discard to revert."
                : "Preferences are saved to your account and persist across devices."}
            </p>
            <div className="flex items-center gap-2 self-end sm:self-auto shrink-0">
              {hasChanges && (
                <Button type="button" variant="outline" onClick={handleDiscard} disabled={isLoading}>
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
