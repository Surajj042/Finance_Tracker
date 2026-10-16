"use client";

import React, { useState, useEffect, useRef } from "react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { useTheme } from "next-themes";
import { Monitor, Moon, Sun, CheckCircle2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { updateAppearance } from "../actions";
import { useNavPlacement } from "@/components/layout/nav-shell";
import { usePreferences } from "@/components/providers/preferences-provider";
import { toast } from "sonner";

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
  const { setTheme } = useTheme();
  const { setNavPlacement, previewNavPlacement } = useNavPlacement();
  const { updateClientPreferences } = usePreferences();
  const [isLoading, setIsLoading] = useState(false);

  const initialNavPlacement = initialData.navPlacement || 'side';
  const initialTheme = initialData.themePreference || 'system';
  const initialAccent = initialData.accentColor || '#2563eb';

  const [accentColor, setAccentColor] = useState(initialAccent);
  const [compactDensity, setCompactDensity] = useState(initialData.compactDensity || false);
  const [reducedMotion, setReducedMotion] = useState(initialData.reducedMotion || false);
  const [navPlacement, setLocalNavPlacement] = useState<'side' | 'top'>(initialNavPlacement);
  const [localThemePref, setLocalThemePref] = useState(initialTheme);

  const isSavedRef = useRef(false);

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
  const handleAccentSelect = (color: string) => {
    setAccentColor(color);
    document.documentElement.style.setProperty('--primary', color);
  };

  // Cleanup: if the user navigates away without saving, revert all previewed states back to initial!
  useEffect(() => {
    return () => {
      if (!isSavedRef.current) {
        previewNavPlacement(initialNavPlacement);
        setTheme(initialTheme);
        if (initialAccent) {
          document.documentElement.style.setProperty('--primary', initialAccent);
        }
      }
    };
  }, [initialNavPlacement, initialTheme, initialAccent, previewNavPlacement, setTheme]);

  async function handleSave() {
    try {
      setIsLoading(true);
      isSavedRef.current = true;

      // Save all preferences together to database and set cookie
      await updateAppearance(localThemePref, accentColor, compactDensity, reducedMotion, navPlacement);

      // Persist client state, cookie, and theme permanently
      setNavPlacement(navPlacement, true);
      setTheme(localThemePref);
      document.documentElement.style.setProperty('--primary', accentColor);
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

  return (
    <div className="space-y-6">
      {/* Navigation Placement Option */}
      <Card>
        <CardHeader>
          <CardTitle>Navigation Placement</CardTitle>
          <CardDescription>Choose between a classic sidebar on the left or a top horizontal navbar.</CardDescription>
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

      <Card>
        <CardHeader>
          <CardTitle>Theme Preferences</CardTitle>
          <CardDescription>Select your preferred color theme.</CardDescription>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <button 
              onClick={() => handleThemeSelect('light')}
              className={`flex flex-col items-center justify-center p-6 border-2 rounded-xl transition-all ${localThemePref === 'light' ? 'border-primary bg-primary/5' : 'border-border hover:border-primary/50'}`}
            >
              <div className="w-12 h-12 rounded-full bg-slate-100 flex items-center justify-center mb-4">
                <Sun size={24} className="text-amber-500" />
              </div>
              <span className="font-medium">Light</span>
              {localThemePref === 'light' && <CheckCircle2 size={16} className="text-primary mt-2" />}
            </button>
            <button 
              onClick={() => handleThemeSelect('dark')}
              className={`flex flex-col items-center justify-center p-6 border-2 rounded-xl transition-all ${localThemePref === 'dark' ? 'border-primary bg-primary/5' : 'border-border hover:border-primary/50'}`}
            >
              <div className="w-12 h-12 rounded-full bg-slate-800 flex items-center justify-center mb-4">
                <Moon size={24} className="text-indigo-400" />
              </div>
              <span className="font-medium">Dark</span>
              {localThemePref === 'dark' && <CheckCircle2 size={16} className="text-primary mt-2" />}
            </button>
            <button 
              onClick={() => handleThemeSelect('system')}
              className={`flex flex-col items-center justify-center p-6 border-2 rounded-xl transition-all ${localThemePref === 'system' ? 'border-primary bg-primary/5' : 'border-border hover:border-primary/50'}`}
            >
              <div className="w-12 h-12 rounded-full bg-slate-200 dark:bg-slate-700 flex items-center justify-center mb-4">
                <Monitor size={24} className="text-slate-600 dark:text-slate-300" />
              </div>
              <span className="font-medium">System Default</span>
              {localThemePref === 'system' && <CheckCircle2 size={16} className="text-primary mt-2" />}
            </button>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Accent Color</CardTitle>
          <CardDescription>Choose your primary application color.</CardDescription>
        </CardHeader>
        <CardContent>
          <div className="flex flex-wrap gap-4">
            {['#2563eb', '#4f46e5', '#0284c7', '#0891b2', '#475569'].map((color) => (
              <button 
                key={color}
                onClick={() => handleAccentSelect(color)}
                className={`w-12 h-12 rounded-full transition-transform hover:scale-110 flex items-center justify-center ${accentColor === color ? 'ring-2 ring-offset-2 ring-primary' : ''}`}
                style={{ backgroundColor: color }}
              >
                {accentColor === color && <CheckCircle2 size={18} className="text-white" />}
              </button>
            ))}
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Interface Settings</CardTitle>
          <CardDescription>Adjust layout and animation density.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-6">
          <div className="flex items-center justify-between">
            <div className="space-y-0.5">
              <label className="text-sm font-medium">Compact Density</label>
              <p className="text-xs text-muted-foreground">Reduce padding and spacing in lists and tables.</p>
            </div>
            <button 
              onClick={() => setCompactDensity(!compactDensity)}
              className={`w-11 h-6 rounded-full p-1 cursor-pointer transition-colors ${compactDensity ? 'bg-primary' : 'bg-accent'}`}
            >
              <div className={`w-4 h-4 rounded-full bg-white transition-transform ${compactDensity ? 'translate-x-5' : ''}`} />
            </button>
          </div>
          <div className="flex items-center justify-between">
            <div className="space-y-0.5">
              <label className="text-sm font-medium">Reduced Motion</label>
              <p className="text-xs text-muted-foreground">Minimize decorative animations and transitions.</p>
            </div>
            <button 
              onClick={() => setReducedMotion(!reducedMotion)}
              className={`w-11 h-6 rounded-full p-1 cursor-pointer transition-colors ${reducedMotion ? 'bg-primary' : 'bg-accent'}`}
            >
              <div className={`w-4 h-4 rounded-full bg-white transition-transform ${reducedMotion ? 'translate-x-5' : ''}`} />
            </button>
          </div>
          
          <div className="flex justify-end pt-4 border-t border-border/50">
            <Button onClick={handleSave} disabled={isLoading}>
              {isLoading ? "Saving..." : "Save Preferences"}
            </Button>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
