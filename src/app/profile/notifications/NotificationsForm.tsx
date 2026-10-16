"use client";

import React, { useState } from "react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { toast } from "sonner";
import { updatePreferences } from "../actions";
import { usePreferences } from "@/components/providers/preferences-provider";

interface ToggleRowProps {
  id: string;
  title: string;
  description: string;
  email: boolean;
  push: boolean;
  onToggle: (id: string, type: 'email' | 'push') => void;
}

function ToggleRow({ id, title, description, email, push, onToggle }: ToggleRowProps) {
  return (
    <div className="flex flex-col sm:flex-row sm:items-center justify-between py-4 border-b border-border/50 last:border-0 gap-4">
      <div className="space-y-0.5 flex-1">
        <h4 className="text-sm font-medium">{title}</h4>
        <p className="text-xs text-muted-foreground">{description}</p>
      </div>
      <div className="flex items-center gap-6">
        <div className="flex flex-col items-center gap-2">
          <span className="text-[10px] uppercase text-muted-foreground font-semibold">Email</span>
          <button 
            type="button"
            onClick={() => onToggle(id, 'email')}
            className={`w-9 h-5 rounded-full p-0.5 cursor-pointer transition-colors ${email ? 'bg-primary' : 'bg-accent'}`}
            aria-label={`Toggle email notifications for ${title}`}
          >
            <div className={`w-4 h-4 rounded-full bg-white transition-transform ${email ? 'translate-x-4' : 'translate-x-0'}`} />
          </button>
        </div>
        <div className="flex flex-col items-center gap-2">
          <span className="text-[10px] uppercase text-muted-foreground font-semibold">In-App</span>
          <button 
            type="button"
            onClick={() => onToggle(id, 'push')}
            className={`w-9 h-5 rounded-full p-0.5 cursor-pointer transition-colors ${push ? 'bg-primary' : 'bg-accent'}`}
            aria-label={`Toggle in-app notifications for ${title}`}
          >
            <div className={`w-4 h-4 rounded-full bg-white transition-transform ${push ? 'translate-x-4' : 'translate-x-0'}`} />
          </button>
        </div>
      </div>
    </div>
  );
}

export function NotificationsForm({ initialData = {} }: { initialData?: any }) {
  const { updateClientPreferences } = usePreferences();
  const [isLoading, setIsLoading] = useState(false);
  const prefs = initialData.toggles ? initialData : (initialData.notifications || {});
  
  const [toggles, setToggles] = useState<Record<string, { email: boolean, push: boolean }>>(prefs.toggles || {
    budgetLimits: { email: true, push: true },
    largeSpending: { email: true, push: true },
    upcomingBills: { email: false, push: true },
    savingsGoals: { email: false, push: true },
    newSignins: { email: true, push: false },
    monthlySummaries: { email: true, push: false },
    productAnnouncements: { email: false, push: false }
  });

  const [timeZone, setTimeZone] = useState(prefs.timeZone || "local");
  const [quietHours, setQuietHours] = useState(prefs.quietHours || "none");

  const handleToggle = (id: string, type: 'email' | 'push') => {
    setToggles(prev => ({
      ...prev,
      [id]: {
        ...prev[id],
        [type]: !prev[id]?.[type]
      }
    }));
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
      toast.success("Notification preferences updated successfully");
    } catch (error) {
      console.error("Failed to update notifications:", error);
      toast.error("Failed to update notifications");
    } finally {
      setIsLoading(false);
    }
  }

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader>
          <CardTitle>Financial Alerts</CardTitle>
          <CardDescription>Get notified about your budgets, spending, and goals.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-0">
          <ToggleRow 
            id="budgetLimits"
            title="Budget Limit Warnings" 
            description="When you exceed 80% or 100% of a budget."
            email={toggles.budgetLimits?.email ?? false}
            push={toggles.budgetLimits?.push ?? false}
            onToggle={handleToggle}
          />
          <ToggleRow 
            id="largeSpending"
            title="Large Spending Alerts" 
            description="When a transaction exceeds your set threshold."
            email={toggles.largeSpending?.email ?? false}
            push={toggles.largeSpending?.push ?? false}
            onToggle={handleToggle}
          />
          <ToggleRow 
            id="upcomingBills"
            title="Upcoming Bills" 
            description="Reminders for upcoming recurring payments."
            email={toggles.upcomingBills?.email ?? false}
            push={toggles.upcomingBills?.push ?? false}
            onToggle={handleToggle}
          />
          <ToggleRow 
            id="savingsGoals"
            title="Savings Goal Progress" 
            description="Updates when you hit milestones on your goals."
            email={toggles.savingsGoals?.email ?? false}
            push={toggles.savingsGoals?.push ?? false}
            onToggle={handleToggle}
          />
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Account Activity</CardTitle>
          <CardDescription>Security and administrative notifications.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-0">
          <ToggleRow 
            id="newSignins"
            title="New Sign-ins" 
            description="Alerts when your account is accessed from a new device."
            email={toggles.newSignins?.email ?? false}
            push={toggles.newSignins?.push ?? false}
            onToggle={handleToggle}
          />
          <ToggleRow 
            id="monthlySummaries"
            title="Monthly Financial Summaries" 
            description="A comprehensive report of your monthly activity."
            email={toggles.monthlySummaries?.email ?? false}
            push={toggles.monthlySummaries?.push ?? false}
            onToggle={handleToggle}
          />
          <ToggleRow 
            id="productAnnouncements"
            title="Product Announcements" 
            description="News about new features and improvements."
            email={toggles.productAnnouncements?.email ?? false}
            push={toggles.productAnnouncements?.push ?? false}
            onToggle={handleToggle}
          />
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Delivery Settings</CardTitle>
          <CardDescription>Manage how and when notifications are sent.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-6">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div className="space-y-2">
              <label className="text-sm font-medium">Time Zone</label>
              <Select value={timeZone} onValueChange={(val) => { if (val) setTimeZone(val); }}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="local">Use Local Device Time</SelectItem>
                  <SelectItem value="utc">UTC</SelectItem>
                  <SelectItem value="est">Eastern Time</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <label className="text-sm font-medium">Quiet Hours</label>
              <Select value={quietHours} onValueChange={(val) => { if (val) setQuietHours(val); }}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">None (Receive 24/7)</SelectItem>
                  <SelectItem value="night">10:00 PM - 8:00 AM</SelectItem>
                  <SelectItem value="custom">Custom Schedule</SelectItem>
                </SelectContent>
              </Select>
            </div>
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
