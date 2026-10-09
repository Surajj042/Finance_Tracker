"use client";

import React from "react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { useTheme } from "next-themes";
import { Monitor, Moon, Sun, CheckCircle2 } from "lucide-react";


export default function AppearancePage() {
  const { theme, setTheme } = useTheme();

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-2xl font-bold tracking-tight">Appearance & Interface</h2>
        <p className="text-muted-foreground">Customize how FinSpace looks on your device.</p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Theme Preferences</CardTitle>
          <CardDescription>Select your preferred color theme.</CardDescription>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <button 
              onClick={() => setTheme('light')}
              className={`flex flex-col items-center justify-center p-6 border-2 rounded-xl transition-all ${theme === 'light' ? 'border-primary bg-primary/5' : 'border-border hover:border-primary/50'}`}
            >
              <div className="w-12 h-12 rounded-full bg-slate-100 flex items-center justify-center mb-4">
                <Sun size={24} className="text-amber-500" />
              </div>
              <span className="font-medium">Light</span>
              {theme === 'light' && <CheckCircle2 size={16} className="text-primary mt-2" />}
            </button>
            <button 
              onClick={() => setTheme('dark')}
              className={`flex flex-col items-center justify-center p-6 border-2 rounded-xl transition-all ${theme === 'dark' ? 'border-primary bg-primary/5' : 'border-border hover:border-primary/50'}`}
            >
              <div className="w-12 h-12 rounded-full bg-slate-800 flex items-center justify-center mb-4">
                <Moon size={24} className="text-indigo-400" />
              </div>
              <span className="font-medium">Dark</span>
              {theme === 'dark' && <CheckCircle2 size={16} className="text-primary mt-2" />}
            </button>
            <button 
              onClick={() => setTheme('system')}
              className={`flex flex-col items-center justify-center p-6 border-2 rounded-xl transition-all ${theme === 'system' ? 'border-primary bg-primary/5' : 'border-border hover:border-primary/50'}`}
            >
              <div className="w-12 h-12 rounded-full bg-slate-200 dark:bg-slate-700 flex items-center justify-center mb-4">
                <Monitor size={24} className="text-slate-600 dark:text-slate-300" />
              </div>
              <span className="font-medium">System Default</span>
              {theme === 'system' && <CheckCircle2 size={16} className="text-primary mt-2" />}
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
            {/* Hardcoding some visual colors for UI */}
            {['#2563eb', '#4f46e5', '#0284c7', '#0891b2', '#475569'].map((color, i) => (
              <button 
                key={color}
                className={`w-12 h-12 rounded-full transition-transform hover:scale-110 flex items-center justify-center ${i === 0 ? 'ring-2 ring-offset-2 ring-primary' : ''}`}
                style={{ backgroundColor: color }}
              >
                {i === 0 && <CheckCircle2 size={18} className="text-white" />}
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
            <div className="w-11 h-6 rounded-full bg-accent p-1 cursor-pointer">
              <div className="w-4 h-4 rounded-full bg-white" />
            </div>
          </div>
          <div className="flex items-center justify-between">
            <div className="space-y-0.5">
              <label className="text-sm font-medium">Reduced Motion</label>
              <p className="text-xs text-muted-foreground">Minimize decorative animations and transitions.</p>
            </div>
            <div className="w-11 h-6 rounded-full bg-accent p-1 cursor-pointer">
              <div className="w-4 h-4 rounded-full bg-white" />
            </div>
          </div>
          
          <div className="flex justify-end pt-4 border-t border-border/50">
            <Button>Save Preferences</Button>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
