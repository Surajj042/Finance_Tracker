"use client";

import React, { useState } from "react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { updatePreferences } from "../actions";
import { toast } from "sonner";

interface ToggleStates {
  [key: string]: { email: boolean; push: boolean };
}

export function NotificationsForm({ 
  initialData 
}: { 
  initialData: {
    toggles: ToggleStates;
    timeZone: string;
    quietHours: string;
  } 
}) {
  const [isLoading, setIsLoading] = useState(false);
  const [toggles, setToggles] = useState<ToggleStates>(initialData.toggles);
  const [timeZone, setTimeZone] = useState(initialData.timeZone);
  const [quietHours, setQuietHours] = useState(initialData.quietHours);

  const handleToggle = (key: string, type: 'email' | 'push') => {
    setToggles(prev => ({
      ...prev,
      [key]: {
        ...prev[key],
        [type]: !prev[key][type]
      }
    }));
  };

  async function handleSave() {
    try {
      setIsLoading(true);
      await updatePreferences({
        notifications: {
          toggles,
          timeZone,
          quietHours
        }
      });
      toast.success("Notification preferences updated successfully");
    } catch (error) {
      toast.error("Failed to update notifications");
    } finally {
      setIsLoading(false);
    }
  }

  const ToggleRow = ({ id, title, description }: { id: string, title: string, description: string }) => {
    const email = toggles[id]?.email ?? false;
    const push = toggles[id]?.push ?? false;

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
              onClick={() => handleToggle(id, 'email')}
              className={`w-9 h-5 rounded-full p-0.5 cursor-pointer transition-colors ${email ? 'bg-primary' : 'bg-accent'}`}
            >
              <div className={`w-4 h-4 rounded-full bg-white transition-transform ${email ? 'translate-x-4' : 'translate-x-0'}`} />
            </button>
          </div>
          <div className="flex flex-col items-center gap-2">
            <span className="text-[10px] uppercase text-muted-foreground font-semibold">In-App</span>
            <button 
              type="button"
              onClick={() => handleToggle(id, 'push')}
              className={`w-9 h-5 rounded-full p-0.5 cursor-pointer transition-colors ${push ? 'bg-primary' : 'bg-accent'}`}
            >
              <div className={`w-4 h-4 rounded-full bg-white transition-transform ${push ? 'translate-x-4' : 'translate-x-0'}`} />
            </button>
          </div>
        </div>
      </div>
    );
  };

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
          />
          <ToggleRow 
            id="largeSpending"
            title="Large Spending Alerts" 
            description="When a transaction exceeds your set threshold."
          />
          <ToggleRow 
            id="upcomingBills"
            title="Upcoming Bills" 
            description="Reminders for upcoming recurring payments."
          />
          <ToggleRow 
            id="savingsGoals"
            title="Savings Goal Progress" 
            description="Updates when you hit milestones on your goals."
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
          />
          <ToggleRow 
            id="monthlySummaries"
            title="Monthly Financial Summaries" 
            description="A comprehensive report of your monthly activity."
          />
          <ToggleRow 
            id="productAnnouncements"
            title="Product Announcements" 
            description="News about new features and improvements."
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
