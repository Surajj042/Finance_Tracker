"use client";

import React, { useState, useEffect } from "react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { useTheme } from "next-themes";
import { Monitor, Moon, Sun, CheckCircle2 } from "lucide-react";
import { updateAppearance } from "../actions";
import { toast } from "sonner";

export function AppearanceForm({ 
  initialData 
}: { 
  initialData: {
    themePreference: string;
    accentColor: string;
    compactDensity: boolean;
    reducedMotion: boolean;
  } 
}) {
  const { theme, setTheme } = useTheme();
  const [isLoading, setIsLoading] = useState(false);
  const [accentColor, setAccentColor] = useState(initialData.accentColor || '#2563eb');
  const [compactDensity, setCompactDensity] = useState(initialData.compactDensity || false);
  const [reducedMotion, setReducedMotion] = useState(initialData.reducedMotion || false);
  
  // Update local theme state to match DB if needed, but next-themes handles client
  // However, we want to show the currently SAVED theme preference from DB.
  const [localThemePref, setLocalThemePref] = useState(initialData.themePreference || 'system');

  async function handleSave() {
    try {
      setIsLoading(true);
      await updateAppearance(localThemePref, accentColor, compactDensity, reducedMotion);
      setTheme(localThemePref);
      
      // Also inject accent color css variables if we want to actually change the UI
      document.documentElement.style.setProperty('--primary', accentColor); // Simple implementation
      
      toast.success("Appearance updated successfully");
    } catch (error) {
      toast.error("Failed to update appearance");
    } finally {
      setIsLoading(false);
    }
  }

  const handleThemeSelect = (t: string) => {
    setLocalThemePref(t);
  };

  return (
    <div className="space-y-6">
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
            {['#2563eb', '#4f46e5', '#0284c7', '#0891b2', '#475569'].map((color, i) => (
              <button 
                key={color}
                onClick={() => setAccentColor(color)}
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
