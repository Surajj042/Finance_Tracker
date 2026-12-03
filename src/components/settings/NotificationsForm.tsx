"use client";

import React, { useState, useMemo } from "react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { toast } from "sonner";
import { updatePreferences } from "@/app/profile/actions";
import { usePreferences, DEFAULT_NOTIFICATION_TOGGLES } from "@/components/providers/preferences-provider";
import { 
  Mail, Smartphone, AlertTriangle, CreditCard, Calendar, Target, ShieldCheck, FileText, Moon, Clock, Sparkles
} from "lucide-react";

interface ToggleRowProps {
  id: string;
  title: string;
  description: string;
  email: boolean;
  push: boolean;
  icon: React.ComponentType<{ size?: number; className?: string }>;
  iconColor: string;
  iconBg: string;
  onToggle: (id: string, type: 'email' | 'push') => void;
}

function ToggleRow({ id, title, description, email, push, icon: Icon, iconColor, iconBg, onToggle }: ToggleRowProps) {
  return (
    <div className="flex flex-col sm:flex-row sm:items-center justify-between py-4 border-b border-border/60 last:border-0 gap-4 hover:bg-accent/20 px-3 rounded-xl transition-colors">
      <div className="flex items-start gap-3 min-w-0 flex-1">
        <div className={`p-2 rounded-xl shrink-0 mt-0.5 border ${iconBg} ${iconColor}`}>
          <Icon size={16} />
        </div>
        <div className="space-y-0.5 min-w-0">
          <h4 className="text-sm font-semibold text-foreground flex items-center gap-2">
            <span>{title}</span>
            {push && (
              <span className="w-1.5 h-1.5 rounded-full bg-primary shrink-0" title="In-App Active" />
            )}
          </h4>
          <p className="text-xs text-muted-foreground leading-relaxed">{description}</p>
        </div>
      </div>

      <div className="flex items-center gap-6 shrink-0 sm:pl-4">
        {/* Email Switch */}
        <div className="flex flex-col items-center gap-1.5">
          <span className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground flex items-center gap-1">
            <Mail size={11} />
            <span>Email</span>
          </span>
          <button 
            type="button"
            role="switch"
            aria-checked={email}
            onClick={() => onToggle(id, 'email')}
            className={`w-10 h-5 rounded-full p-0.5 cursor-pointer transition-colors shrink-0 ${email ? 'bg-primary' : 'bg-muted border border-border'}`}
            aria-label={`Toggle email for ${title}`}
          >
            <div className={`w-4 h-4 rounded-full bg-white shadow-xs transition-transform ${email ? 'translate-x-5' : 'translate-x-0'}`} />
          </button>
        </div>

        {/* In-App / Push Switch */}
        <div className="flex flex-col items-center gap-1.5">
          <span className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground flex items-center gap-1">
            <Smartphone size={11} />
            <span>In-App</span>
          </span>
          <button 
            type="button"
            role="switch"
            aria-checked={push}
            onClick={() => onToggle(id, 'push')}
            className={`w-10 h-5 rounded-full p-0.5 cursor-pointer transition-colors shrink-0 ${push ? 'bg-primary' : 'bg-muted border border-border'}`}
            aria-label={`Toggle in-app push for ${title}`}
          >
            <div className={`w-4 h-4 rounded-full bg-white shadow-xs transition-transform ${push ? 'translate-x-5' : 'translate-x-0'}`} />
          </button>
        </div>
      </div>
    </div>
  );
}

export function NotificationsForm({ initialData = {} }: { initialData?: any }) {
  const { updateClientPreferences, formatCurrency } = usePreferences();
  const [isLoading, setIsLoading] = useState(false);
  const prefs = initialData.toggles ? initialData : (initialData.notifications || {});
  
  const [toggles, setToggles] = useState<Record<string, { email: boolean, push: boolean }>>(
    prefs.toggles || DEFAULT_NOTIFICATION_TOGGLES
  );

  const [timeZone, setTimeZone] = useState(prefs.timeZone || "local");
  const [quietHours, setQuietHours] = useState(prefs.quietHours || "night");

  const activePushCount = useMemo(() => {
    return Object.values(toggles).filter(t => t.push).length;
  }, [toggles]);

  const activeEmailCount = useMemo(() => {
    return Object.values(toggles).filter(t => t.email).length;
  }, [toggles]);

  const handleToggle = (id: string, type: 'email' | 'push') => {
    setToggles(prev => ({
      ...prev,
      [id]: {
        ...prev[id],
        [type]: !prev[id]?.[type]
      }
    }));
  };

  const handleEnableAll = () => {
    const next: Record<string, { email: boolean; push: boolean }> = {};
    Object.keys(toggles).forEach(k => {
      next[k] = { email: true, push: true };
    });
    setToggles(next);
    toast.info("Enabled all notification channels");
  };

  const handleCriticalOnly = () => {
    const next: Record<string, { email: boolean; push: boolean }> = {};
    Object.keys(toggles).forEach(k => {
      const isCritical = k === 'budgetLimits' || k === 'newSignins';
      next[k] = { email: isCritical, push: isCritical };
    });
    setToggles(next);
    toast.info("Configured critical alerts only");
  };

  async function handleSave() {
    try {
      setIsLoading(true);
      const notificationConfig = {
        toggles,
        timeZone,
        quietHours
      };
      await updatePreferences({
        notifications: notificationConfig
      });
      updateClientPreferences({
        notifications: notificationConfig
      });
      toast.success("Notification preferences saved successfully");
    } catch (error) {
      console.error("Failed to update notifications:", error);
      toast.error("Failed to update notifications");
    } finally {
      setIsLoading(false);
    }
  }

  return (
    <div className="space-y-6">
      {/* Alert Rule Channels Summary */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div className="p-3.5 rounded-xl border border-border/70 bg-card/50 flex flex-col justify-between">
          <p className="text-[11px] font-medium text-muted-foreground uppercase tracking-wider">Active In-App Rules</p>
          <div className="flex items-center justify-between mt-1">
            <span className="text-xl sm:text-2xl font-bold font-numbers text-primary">{activePushCount}</span>
            <Badge variant="outline" className="text-[10px] uppercase font-semibold border-primary/30 text-primary">Live Bell</Badge>
          </div>
        </div>

        <div className="p-3.5 rounded-xl border border-border/70 bg-card/50 flex flex-col justify-between">
          <p className="text-[11px] font-medium text-muted-foreground uppercase tracking-wider">Email Digest Rules</p>
          <div className="flex items-center justify-between mt-1">
            <span className="text-xl sm:text-2xl font-bold font-numbers text-foreground">{activeEmailCount}</span>
            <Badge variant="outline" className="text-[10px] uppercase font-semibold border-border">Inbox</Badge>
          </div>
        </div>

        <div className="p-3.5 rounded-xl border border-border/70 bg-card/50 flex flex-col justify-between">
          <p className="text-[11px] font-medium text-muted-foreground uppercase tracking-wider">Quick Presets</p>
          <div className="flex items-center gap-2 mt-1">
            <button
              type="button"
              onClick={handleEnableAll}
              className="text-xs font-semibold px-2.5 py-1 rounded-lg bg-primary/10 text-primary hover:bg-primary/20 transition-colors cursor-pointer"
            >
              Enable All
            </button>
            <button
              type="button"
              onClick={handleCriticalOnly}
              className="text-xs font-semibold px-2.5 py-1 rounded-lg bg-muted text-muted-foreground hover:text-foreground transition-colors cursor-pointer"
            >
              Critical Only
            </button>
          </div>
        </div>
      </div>

      {/* Financial & Spending Alerts */}
      <Card>
        <CardHeader className="pb-3">
          <div className="flex items-center gap-2">
            <AlertTriangle className="w-5 h-5 text-amber-500" />
            <CardTitle className="text-base">Financial & Spending Alerts</CardTitle>
          </div>
          <CardDescription>
            Real-time threshold notifications triggered by your budget calculations and account activity.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-1 pt-1">
          <ToggleRow 
            id="budgetLimits"
            title="Budget Limit Warnings" 
            description="Triggered when monthly category spending hits your warning threshold (e.g. 80% or 100%)."
            email={toggles.budgetLimits?.email ?? false}
            push={toggles.budgetLimits?.push ?? false}
            icon={AlertTriangle}
            iconColor="text-amber-500"
            iconBg="bg-amber-500/10 border-amber-500/20"
            onToggle={handleToggle}
          />
          <ToggleRow 
            id="largeSpending"
            title="Large Expense Alerts" 
            description={`Instant notification when any single transaction exceeds ${formatCurrency(50000)}.`}
            email={toggles.largeSpending?.email ?? false}
            push={toggles.largeSpending?.push ?? false}
            icon={CreditCard}
            iconColor="text-rose-500"
            iconBg="bg-rose-500/10 border-rose-500/20"
            onToggle={handleToggle}
          />
          <ToggleRow 
            id="upcomingBills"
            title="Upcoming Bill Reminders" 
            description="Advance warning before scheduled recurring bills and subscriptions come due."
            email={toggles.upcomingBills?.email ?? false}
            push={toggles.upcomingBills?.push ?? false}
            icon={Calendar}
            iconColor="text-blue-500"
            iconBg="bg-blue-500/10 border-blue-500/20"
            onToggle={handleToggle}
          />
          <ToggleRow 
            id="savingsGoals"
            title="Savings Goal Milestones" 
            description="Celebration alerts when you reach 25%, 50%, 75%, and 100% of your targets."
            email={toggles.savingsGoals?.email ?? false}
            push={toggles.savingsGoals?.push ?? false}
            icon={Target}
            iconColor="text-emerald-500"
            iconBg="bg-emerald-500/10 border-emerald-500/20"
            onToggle={handleToggle}
          />
        </CardContent>
      </Card>

      {/* Account Security & Summaries */}
      <Card>
        <CardHeader className="pb-3">
          <div className="flex items-center gap-2">
            <ShieldCheck className="w-5 h-5 text-indigo-500" />
            <CardTitle className="text-base">Security & Monthly Intelligence</CardTitle>
          </div>
          <CardDescription>
            Account integrity alerts and comprehensive financial trajectory summaries.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-1 pt-1">
          <ToggleRow 
            id="newSignins"
            title="New Device Sign-ins" 
            description="Instant security alert when your account is accessed from a new IP address or device."
            email={toggles.newSignins?.email ?? false}
            push={toggles.newSignins?.push ?? false}
            icon={ShieldCheck}
            iconColor="text-indigo-500"
            iconBg="bg-indigo-500/10 border-indigo-500/20"
            onToggle={handleToggle}
          />
          <ToggleRow 
            id="monthlySummaries"
            title="Monthly Financial Digest" 
            description="A comprehensive monthly intelligence report summarizing savings rate, cash flow, and net worth."
            email={toggles.monthlySummaries?.email ?? false}
            push={toggles.monthlySummaries?.push ?? false}
            icon={FileText}
            iconColor="text-purple-500"
            iconBg="bg-purple-500/10 border-purple-500/20"
            onToggle={handleToggle}
          />
          <ToggleRow 
            id="productAnnouncements"
            title="Product & Feature Updates" 
            description="Occasional updates about new features, improvements, and system enhancements."
            email={toggles.productAnnouncements?.email ?? false}
            push={toggles.productAnnouncements?.push ?? false}
            icon={Sparkles}
            iconColor="text-teal-500"
            iconBg="bg-teal-500/10 border-teal-500/20"
            onToggle={handleToggle}
          />
        </CardContent>
      </Card>

      {/* Delivery Schedule & Quiet Hours */}
      <Card>
        <CardHeader className="pb-3">
          <div className="flex items-center gap-2">
            <Moon className="w-5 h-5 text-primary" />
            <CardTitle className="text-base">Delivery Schedule & Quiet Hours</CardTitle>
          </div>
          <CardDescription>
            Control notification timing so you are never disturbed during resting hours.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-6">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            <div className="space-y-2">
              <label className="text-sm font-medium flex items-center gap-1.5">
                <Clock size={14} className="text-primary" />
                <span>Time Zone Synchronization</span>
              </label>
              <Select value={timeZone} onValueChange={(val) => { if (val) setTimeZone(val); }}>
                <SelectTrigger aria-label="Time Zone Synchronization" className="bg-background border-border">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="local">Local Device Time (Automatic)</SelectItem>
                  <SelectItem value="utc">UTC (Coordinated Universal Time)</SelectItem>
                  <SelectItem value="npt">Nepal Time (NPT, UTC+5:45)</SelectItem>
                  <SelectItem value="ist">India Time (IST, UTC+5:30)</SelectItem>
                  <SelectItem value="est">Eastern Time (EST, UTC-5:00)</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-2">
              <label className="text-sm font-medium flex items-center gap-1.5">
                <Moon size={14} className="text-primary" />
                <span>Quiet Hours Mode</span>
              </label>
              <Select value={quietHours} onValueChange={(val) => { if (val) setQuietHours(val); }}>
                <SelectTrigger aria-label="Quiet Hours Mode" className="bg-background border-border">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">None (Instant Delivery 24/7)</SelectItem>
                  <SelectItem value="night">Night Mode (10:00 PM – 8:00 AM)</SelectItem>
                  <SelectItem value="weekend">Weekends Only</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>

          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-4 border-t border-border/50">
            <p className="text-xs text-muted-foreground">
              Notification settings are mirrored instantly to your user account and bell dropdown.
            </p>
            <Button onClick={handleSave} disabled={isLoading}>
              {isLoading ? "Saving..." : "Save Preferences"}
            </Button>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
