"use client";

import React, { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { WidgetConfig } from "@/components/dashboard/types";

interface WidgetConfigDialogProps {
  widget: WidgetConfig | null;
  goals: any[];
  onClose: () => void;
  onSave: (id: string, updates: Partial<WidgetConfig>) => void;
}

export function WidgetConfigDialog({
  widget,
  goals,
  onClose,
  onSave
}: WidgetConfigDialogProps) {
  const [prevWidget, setPrevWidget] = useState<WidgetConfig | null>(widget);
  const [localConfig, setLocalConfig] = useState<WidgetConfig | null>(widget);

  if (widget !== prevWidget) {
    setPrevWidget(widget);
    setLocalConfig(widget);
  }

  if (!localConfig) return null;

  return (
    <Dialog open={!!widget} onOpenChange={(open) => { if (!open) onClose(); }}>
      <DialogContent className="sm:max-w-sm">
        <DialogHeader>
          <DialogTitle>Configure Widget</DialogTitle>
        </DialogHeader>

        <div className="space-y-4 mt-4">
          <div className="space-y-2">
            <label className="text-sm font-medium text-muted-foreground">Widget Title</label>
            <Input 
              value={localConfig.title} 
              onChange={(e) => setLocalConfig({ ...localConfig, title: e.target.value })} 
            />
          </div>

          {localConfig.type === 'divider' && (
            <>
              <div className="space-y-2">
                <label className="text-sm font-medium text-muted-foreground">Line Style</label>
                <Select 
                  value={localConfig.settings?.dividerStyle || 'gradient'} 
                  onValueChange={(val: any) => setLocalConfig({
                    ...localConfig, 
                    settings: { ...localConfig.settings, dividerStyle: val }
                  })}
                >
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="gradient">Luxurious Gradient (Accent)</SelectItem>
                    <SelectItem value="solid">Solid Line</SelectItem>
                    <SelectItem value="dashed">Dashed Line</SelectItem>
                    <SelectItem value="dots">Dotted Line</SelectItem>
                    <SelectItem value="glow">Neon Glow (Cyan)</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-2">
                <label className="text-sm font-medium text-muted-foreground">Center Label (Optional)</label>
                <Input 
                  placeholder="e.g. Monthly Analytics, Savings Goals..." 
                  value={localConfig.settings?.dividerLabel ?? ""} 
                  onChange={(e) => setLocalConfig({
                    ...localConfig,
                    settings: { ...localConfig.settings, dividerLabel: e.target.value }
                  })} 
                />
                <p className="text-[11px] text-muted-foreground">Leave empty for a clean dividing line.</p>
              </div>
            </>
          )}

          {localConfig.type === 'section-header' && (
            <div className="space-y-2">
              <label className="text-sm font-medium text-muted-foreground">Subtitle (Optional)</label>
              <Input 
                placeholder="e.g. Real-time metrics and financial intelligence" 
                value={localConfig.settings?.subtitle ?? ""} 
                onChange={(e) => setLocalConfig({
                  ...localConfig,
                  settings: { ...localConfig.settings, subtitle: e.target.value }
                })} 
              />
            </div>
          )}

          {localConfig.type === 'milestone-countdown' && (
            <div className="space-y-2">
              <label className="text-sm font-medium text-muted-foreground">Target Date</label>
              <Input 
                type="date" 
                value={localConfig.settings?.targetDate ?? ""} 
                onChange={(e) => setLocalConfig({
                  ...localConfig,
                  settings: { ...localConfig.settings, targetDate: e.target.value }
                })} 
              />
              <p className="text-[11px] text-muted-foreground">Defaults to end of current month if empty.</p>
            </div>
          )}

          {localConfig.type === 'goal-card' && (
            <div className="space-y-2">
              <label className="text-sm font-medium text-muted-foreground">Select Goal to Track</label>
              {goals && goals.length > 0 ? (
                <Select 
                  value={localConfig.settings?.goalId || goals[0]?.id || ""} 
                  onValueChange={(val: string) => {
                    const selGoal = goals.find((g: any) => g.id === val);
                    setLocalConfig({
                      ...localConfig, 
                      title: selGoal ? selGoal.name : localConfig.title,
                      settings: { ...localConfig.settings, goalId: val }
                    });
                  }}
                >
                  <SelectTrigger><SelectValue placeholder="Choose a goal" /></SelectTrigger>
                  <SelectContent>
                    {goals.map((g: any) => (
                      <SelectItem key={g.id} value={g.id}>{g.name}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              ) : (
                <p className="text-xs text-muted-foreground">No goals found. Create goals in the Goals section.</p>
              )}
            </div>
          )}

          {localConfig.type === 'text' && (
            <div className="space-y-2">
              <label className="text-sm font-medium text-muted-foreground flex items-center justify-between">
                <span>Note / Text Content</span>
                <span className="text-xs text-muted-foreground/60 font-normal">Optional</span>
              </label>
              <Textarea 
                rows={5}
                placeholder="Type your notes, reminders, or goals (optional)..." 
                value={localConfig.settings?.content ?? ""} 
                onChange={(e) => setLocalConfig({
                  ...localConfig,
                  settings: { ...localConfig.settings, content: e.target.value }
                })} 
              />
            </div>
          )}
          
          <div className="space-y-2">
            <label className="text-sm font-medium text-muted-foreground">Widget Size</label>
            <Select 
              value={localConfig.size} 
              onValueChange={(val: any) => setLocalConfig({ ...localConfig, size: val })}
            >
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="small">Small (1/3 Width)</SelectItem>
                <SelectItem value="medium">Medium (1/2 Width)</SelectItem>
                <SelectItem value="large">Large (2/3 Width)</SelectItem>
                <SelectItem value="full">Full Width</SelectItem>
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <label className="text-sm font-medium text-muted-foreground">Widget Height (px)</label>
              {localConfig.height && (
                <button
                  type="button"
                  onClick={() => setLocalConfig({ ...localConfig, height: undefined })}
                  className="text-xs text-primary hover:underline cursor-pointer"
                >
                  Reset to Default
                </button>
              )}
            </div>
            <Input 
              type="number"
              placeholder="Auto"
              value={localConfig.height || ""} 
              onChange={(e) => {
                const val = e.target.value ? parseInt(e.target.value, 10) : undefined;
                setLocalConfig({ ...localConfig, height: val });
              }} 
            />
          </div>

          {(localConfig.type === 'cash-flow' || localConfig.type === 'category-spending') && (
            <div className="space-y-2">
              <label className="text-sm font-medium text-muted-foreground">Date Range (Cosmetic for demo)</label>
              <Select 
                value={localConfig.settings?.dateRange || '1M'} 
                onValueChange={(val: any) => setLocalConfig({
                  ...localConfig, 
                  settings: { ...localConfig.settings, dateRange: val }
                })}
              >
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="7D">Last 7 Days</SelectItem>
                  <SelectItem value="1M">Last Month</SelectItem>
                  <SelectItem value="3M">Last 3 Months</SelectItem>
                  <SelectItem value="ALL">All Time</SelectItem>
                </SelectContent>
              </Select>
            </div>
          )}

          {localConfig.type === 'recent-transactions' && (
            <div className="space-y-2">
              <label className="text-sm font-medium text-muted-foreground">Transactions to Display</label>
              <Select 
                value={String(localConfig.settings?.maxItems || 4)} 
                onValueChange={(val: any) => setLocalConfig({
                  ...localConfig, 
                  settings: { ...localConfig.settings, maxItems: parseInt(val, 10) }
                })}
              >
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="3">3 Transactions</SelectItem>
                  <SelectItem value="4">4 Transactions (Default)</SelectItem>
                  <SelectItem value="5">5 Transactions</SelectItem>
                  <SelectItem value="6">6 Transactions</SelectItem>
                  <SelectItem value="8">8 Transactions</SelectItem>
                </SelectContent>
              </Select>
            </div>
          )}

          <Button 
            className="w-full mt-4 cursor-pointer" 
            onClick={() => {
              onSave(localConfig.id, localConfig);
              onClose();
            }}
          >
            Save Settings
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
