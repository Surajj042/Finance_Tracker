"use client";

import React from "react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";


export default function NotificationsPage() {
  const ToggleRow = ({ title, description, email, push }: { title: string, description: string, email?: boolean, push?: boolean }) => (
    <div className="flex flex-col sm:flex-row sm:items-center justify-between py-4 border-b border-border/50 last:border-0 gap-4">
      <div className="space-y-0.5 flex-1">
        <h4 className="text-sm font-medium">{title}</h4>
        <p className="text-xs text-muted-foreground">{description}</p>
      </div>
      <div className="flex items-center gap-6">
        <div className="flex flex-col items-center gap-2">
          <span className="text-[10px] uppercase text-muted-foreground font-semibold">Email</span>
          {/* Custom Switch visually if Switch component is not fully configured */}
          <div className={`w-9 h-5 rounded-full p-0.5 cursor-pointer transition-colors ${email ? 'bg-primary' : 'bg-accent'}`}>
            <div className={`w-4 h-4 rounded-full bg-white transition-transform ${email ? 'translate-x-4' : 'translate-x-0'}`} />
          </div>
        </div>
        <div className="flex flex-col items-center gap-2">
          <span className="text-[10px] uppercase text-muted-foreground font-semibold">In-App</span>
          <div className={`w-9 h-5 rounded-full p-0.5 cursor-pointer transition-colors ${push ? 'bg-primary' : 'bg-accent'}`}>
            <div className={`w-4 h-4 rounded-full bg-white transition-transform ${push ? 'translate-x-4' : 'translate-x-0'}`} />
          </div>
        </div>
      </div>
    </div>
  );

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-2xl font-bold tracking-tight">Notification Preferences</h2>
        <p className="text-muted-foreground">Choose what updates you want to receive and how.</p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Financial Alerts</CardTitle>
          <CardDescription>Get notified about your budgets, spending, and goals.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-0">
          <ToggleRow 
            title="Budget Limit Warnings" 
            description="When you exceed 80% or 100% of a budget."
            email={true}
            push={true}
          />
          <ToggleRow 
            title="Large Spending Alerts" 
            description="When a transaction exceeds your set threshold."
            email={false}
            push={true}
          />
          <ToggleRow 
            title="Upcoming Bills" 
            description="Reminders for upcoming recurring payments."
            email={true}
            push={true}
          />
          <ToggleRow 
            title="Savings Goal Progress" 
            description="Updates when you hit milestones on your goals."
            email={false}
            push={true}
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
            title="New Sign-ins" 
            description="Alerts when your account is accessed from a new device."
            email={true}
            push={true}
          />
          <ToggleRow 
            title="Monthly Financial Summaries" 
            description="A comprehensive report of your monthly activity."
            email={true}
            push={false}
          />
          <ToggleRow 
            title="Product Announcements" 
            description="News about new features and improvements."
            email={false}
            push={false}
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
              <Select defaultValue="local">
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
              <Select defaultValue="night">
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
            <Button>Save Preferences</Button>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
