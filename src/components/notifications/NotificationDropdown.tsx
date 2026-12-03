"use client";

import React, { useState, useMemo, useEffect, useSyncExternalStore } from "react";
import Link from "next/link";
import { 
  Bell, Check, CheckCheck, Trash2, TrendingUp, AlertTriangle, 
  Target, ShieldCheck, CreditCard, ChevronRight, Settings
} from "lucide-react";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Button } from "@/components/ui/button";
import { toast } from "sonner";
import { cn } from "cn";

import { NotificationItem } from "./notification-types";
import { 
  DEFAULT_NOTIFICATIONS, 
  STORAGE_KEY_READ, 
  STORAGE_KEY_DISMISSED,
  STORAGE_KEY_DYNAMIC
} from "./notification-data";
import { usePreferences } from "@/components/providers/preferences-provider";
import { usePrivacy } from "@/hooks/use-privacy";
import { redactMonetaryText } from "@/lib/currency";

export type { NotificationItem };

interface NotificationDropdownProps {
  className?: string;
  transactions?: any[];
  goals?: any[];
}

function subscribeStorage(callback: () => void) {
  window.addEventListener("storage", callback);
  return () => window.removeEventListener("storage", callback);
}

export function NotificationDropdown({ className, transactions, goals }: NotificationDropdownProps) {
  const { preferences, formatCurrency } = usePreferences();
  const { isPrivacyMode } = usePrivacy();
  const [isOpen, setIsOpen] = useState(false);
  const [filter, setFilter] = useState<"all" | "unread">("all");
  const isClient = useSyncExternalStore(() => () => {}, () => true, () => false);

  const [localReadIds, setLocalReadIds] = useState<Set<string> | null>(null);
  const [localDismissedIds, setLocalDismissedIds] = useState<Set<string> | null>(null);

  const storedReadRaw = useSyncExternalStore(
    subscribeStorage,
    () => {
      try {
        return localStorage.getItem(STORAGE_KEY_READ) || "[]";
      } catch {
        return "[]";
      }
    },
    () => "[]"
  );

  const storedDismissedRaw = useSyncExternalStore(
    subscribeStorage,
    () => {
      try {
        return localStorage.getItem(STORAGE_KEY_DISMISSED) || "[]";
      } catch {
        return "[]";
      }
    },
    () => "[]"
  );

  const storedDynamicRaw = useSyncExternalStore(
    subscribeStorage,
    () => {
      try {
        return localStorage.getItem(STORAGE_KEY_DYNAMIC) || "[]";
      } catch {
        return "[]";
      }
    },
    () => "[]"
  );

  const storedDynamicNotifications = useMemo(() => {
    try {
      return JSON.parse(storedDynamicRaw) as NotificationItem[];
    } catch {
      return [];
    }
  }, [storedDynamicRaw]);

  const readIds = useMemo(() => {
    if (localReadIds !== null) return localReadIds;
    try {
      return new Set<string>(JSON.parse(storedReadRaw));
    } catch {
      return new Set<string>();
    }
  }, [localReadIds, storedReadRaw]);

  const dismissedIds = useMemo(() => {
    if (localDismissedIds !== null) return localDismissedIds;
    try {
      return new Set<string>(JSON.parse(storedDismissedRaw));
    } catch {
      return new Set<string>();
    }
  }, [localDismissedIds, storedDismissedRaw]);

  // Persist any dynamic transaction or goal alerts into storage so they remain across route navigation
  useEffect(() => {
    if (!transactions && !goals) return;
    const newItems: NotificationItem[] = [];

    const showLargeSpending = preferences.notifications?.toggles?.largeSpending?.push !== false;
    if (showLargeSpending && transactions && transactions.length > 0) {
      const recentExpense = transactions.find((t: any) => t.type === "expense" && Math.abs(t.amount) >= 50000);
      if (recentExpense) {
        newItems.push({
          id: `tx-${recentExpense.id}`,
          title: "Large Expense Detected",
          description: `${recentExpense.merchant || "Expense"} of ${formatCurrency(recentExpense.amount, { absolute: true })} was recorded.`,
          timestamp: new Date(recentExpense.date).toLocaleDateString(undefined, { month: "short", day: "numeric" }),
          type: "expense",
          href: "/dashboard/transactions",
          amount: Math.abs(recentExpense.amount),
        });
      }
    }

    const showSavingsGoals = preferences.notifications?.toggles?.savingsGoals?.push !== false;
    if (showSavingsGoals && goals && goals.length > 0) {
      const completedGoal = goals.find((g: any) => g.currentAmount >= g.targetAmount);
      if (completedGoal) {
        newItems.push({
          id: `goal-${completedGoal.id}`,
          title: "Goal Reached! 🎉",
          description: `You achieved your savings target for "${completedGoal.name}".`,
          timestamp: "Milestone",
          type: "goal",
          href: "/dashboard/goals",
        });
      }
    }

    if (newItems.length > 0) {
      try {
        const existing: NotificationItem[] = JSON.parse(localStorage.getItem(STORAGE_KEY_DYNAMIC) || "[]");
        const existingMap = new Map(existing.map(item => [item.id, item]));
        let hasChanges = false;
        for (const item of newItems) {
          if (!existingMap.has(item.id)) {
            existingMap.set(item.id, item);
            hasChanges = true;
          }
        }
        if (hasChanges) {
          localStorage.setItem(STORAGE_KEY_DYNAMIC, JSON.stringify(Array.from(existingMap.values())));
          window.dispatchEvent(new Event("storage"));
        }
      } catch {}
    }
  }, [transactions, goals, formatCurrency, preferences.notifications?.toggles]);

  // Dynamically enrich notifications if transactions or goals exist
  const notifications = useMemo(() => {
    const dynamicMap = new Map<string, NotificationItem>();
    storedDynamicNotifications.forEach(n => dynamicMap.set(n.id, n));

    const toggles = preferences.notifications?.toggles;

    // Direct render fallback if props exist before effect storage sync
    const showLargeSpending = toggles?.largeSpending?.push !== false;
    if (showLargeSpending && transactions && transactions.length > 0) {
      const recentExpense = transactions.find((t: any) => t.type === "expense" && Math.abs(t.amount) >= 50000);
      if (recentExpense) {
        dynamicMap.set(`tx-${recentExpense.id}`, {
          id: `tx-${recentExpense.id}`,
          title: "Large Expense Detected",
          description: `${recentExpense.merchant || "Expense"} of ${formatCurrency(recentExpense.amount, { absolute: true })} was recorded.`,
          timestamp: new Date(recentExpense.date).toLocaleDateString(undefined, { month: "short", day: "numeric" }),
          type: "expense",
          href: "/dashboard/transactions",
          amount: Math.abs(recentExpense.amount),
        });
      }
    }

    const showSavingsGoals = toggles?.savingsGoals?.push !== false;
    if (showSavingsGoals && goals && goals.length > 0) {
      const completedGoal = goals.find((g: any) => g.currentAmount >= g.targetAmount);
      if (completedGoal) {
        dynamicMap.set(`goal-${completedGoal.id}`, {
          id: `goal-${completedGoal.id}`,
          title: "Goal Reached! 🎉",
          description: `You achieved your savings target for "${completedGoal.name}".`,
          timestamp: "Milestone",
          type: "goal",
          href: "/dashboard/goals",
        });
      }
    }

    const list = [...Array.from(dynamicMap.values()), ...DEFAULT_NOTIFICATIONS];

    // Format currency amounts dynamically in descriptions to match user preferences
    const formattedList = list.map(item => {
      if (item.id === "notif-1" || item.amount === 990000) {
        return {
          ...item,
          description: `Salary deposit of ${formatCurrency(990000)} was credited to your main account.`,
        };
      }
      if (item.id === "notif-2" || item.amount === 199000) {
        return {
          ...item,
          description: `Monthly expenses reached ${formatCurrency(199000)}. Check category limits.`,
        };
      }
      if (item.id.startsWith("tx-") && item.amount != null) {
        const prefix = item.description.includes(" of ") ? item.description.split(" of ")[0] : "Expense";
        return {
          ...item,
          description: `${prefix} of ${formatCurrency(item.amount, { absolute: true })} was recorded.`,
        };
      }
      return item;
    });

    // Filter out items disabled by user in Settings > Notifications
    const activeList = formattedList.filter((item) => {
      if (item.type === "warning" || item.id === "notif-2") {
        return toggles?.budgetLimits?.push !== false;
      }
      if (item.type === "goal" || item.id === "notif-3") {
        return toggles?.savingsGoals?.push !== false;
      }
      if (item.type === "bill" || item.id === "notif-4") {
        return toggles?.upcomingBills?.push !== false;
      }
      if (item.type === "system" || item.id === "notif-5") {
        return toggles?.newSignins?.push !== false;
      }
      if (item.type === "expense") {
        return toggles?.largeSpending?.push !== false;
      }
      return true;
    });

    // Filter out dismissed
    return activeList.filter(n => !dismissedIds.has(n.id)).map(n => ({
      ...n,
      read: readIds.has(n.id)
    }));
  }, [transactions, goals, storedDynamicNotifications, readIds, dismissedIds, formatCurrency, preferences.notifications?.toggles]);

  const unreadCount = useMemo(() => {
    return notifications.filter(n => !n.read).length;
  }, [notifications]);

  const filteredNotifications = useMemo(() => {
    if (filter === "unread") {
      return notifications.filter(n => !n.read);
    }
    return notifications;
  }, [notifications, filter]);

  const markAsRead = (id: string, e?: React.MouseEvent) => {
    if (e) e.stopPropagation();
    const next = new Set(readIds).add(id);
    setLocalReadIds(next);
    try {
      localStorage.setItem(STORAGE_KEY_READ, JSON.stringify(Array.from(next)));
      window.dispatchEvent(new Event("storage"));
    } catch {}
  };

  const markAllAsRead = () => {
    const allIds = new Set(readIds);
    notifications.forEach(n => allIds.add(n.id));
    setLocalReadIds(allIds);
    try {
      localStorage.setItem(STORAGE_KEY_READ, JSON.stringify(Array.from(allIds)));
      window.dispatchEvent(new Event("storage"));
    } catch {}
    toast.success("All notifications marked as read");
  };

  const dismissNotification = (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    const next = new Set(dismissedIds).add(id);
    setLocalDismissedIds(next);
    try {
      localStorage.setItem(STORAGE_KEY_DISMISSED, JSON.stringify(Array.from(next)));
      window.dispatchEvent(new Event("storage"));
    } catch {}
    toast.info("Notification dismissed");
  };

  const clearAllNotifications = () => {
    const allIds = new Set(dismissedIds);
    notifications.forEach(n => allIds.add(n.id));
    setLocalDismissedIds(allIds);
    try {
      localStorage.setItem(STORAGE_KEY_DISMISSED, JSON.stringify(Array.from(allIds)));
      window.dispatchEvent(new Event("storage"));
    } catch {}
    toast.info("All notifications cleared");
  };

  const resetNotifications = () => {
    setLocalDismissedIds(new Set());
    setLocalReadIds(new Set());
    try {
      localStorage.removeItem(STORAGE_KEY_DISMISSED);
      localStorage.removeItem(STORAGE_KEY_READ);
      localStorage.removeItem(STORAGE_KEY_DYNAMIC);
      window.dispatchEvent(new Event("storage"));
    } catch {}
    toast.success("Notifications reset");
  };

  const getTypeIcon = (type: NotificationItem["type"]) => {
    switch (type) {
      case "income":
        return <TrendingUp className="h-4 w-4 text-emerald-500" />;
      case "expense":
      case "warning":
        return <AlertTriangle className="h-4 w-4 text-amber-500" />;
      case "goal":
        return <Target className="h-4 w-4 text-primary" />;
      case "bill":
        return <CreditCard className="h-4 w-4 text-indigo-400" />;
      case "system":
      default:
        return <ShieldCheck className="h-4 w-4 text-sky-400" />;
    }
  };

  const getTypeBg = (type: NotificationItem["type"]) => {
    switch (type) {
      case "income":
        return "bg-emerald-500/10 border-emerald-500/20";
      case "expense":
      case "warning":
        return "bg-amber-500/10 border-amber-500/20";
      case "goal":
        return "bg-primary/10 border-primary/20";
      case "bill":
        return "bg-indigo-500/10 border-indigo-500/20";
      case "system":
      default:
        return "bg-sky-500/10 border-sky-500/20";
    }
  };

  return (
    <Popover open={isOpen} onOpenChange={setIsOpen}>
      <div className="relative inline-flex shrink-0">
        <PopoverTrigger asChild>
          <Button
            variant="ghost"
            size="icon"
            type="button"
            aria-label={isClient && unreadCount > 0 ? `View notifications (${unreadCount} unread)` : "View notifications"}
            title={isClient && unreadCount > 0 ? `${unreadCount} unread notifications` : "Notifications"}
            className={cn(
              "rounded-full relative hover:bg-accent hover:text-primary transition-all duration-300 cursor-pointer select-none",
              className
            )}
          >
            <Bell className="h-[1.2rem] w-[1.2rem] transition-transform duration-200 hover:rotate-12" />
          </Button>
        </PopoverTrigger>

        {/* Animated unread indicator badge placed outside the button so visible count never mismatches accessible name */}
        {isClient && unreadCount > 0 && (
          <span aria-hidden="true" className="pointer-events-none absolute top-0.5 right-0.5 flex h-4 w-4 items-center justify-center">
            <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-primary opacity-75" />
            <span className="relative inline-flex items-center justify-center rounded-full h-4 w-4 bg-primary text-[10px] font-bold text-primary-foreground">
              {unreadCount > 9 ? "9+" : unreadCount}
            </span>
          </span>
        )}
      </div>

      <PopoverContent 
        align="end" 
        side="bottom"
        sideOffset={8}
        className="w-[calc(100vw-1rem)] max-w-[360px] sm:w-[400px] p-0 shadow-2xl border-border bg-card overflow-hidden rounded-2xl"
      >
        {/* Header */}
        <div className="p-4 pb-3 border-b border-border/60 bg-muted/20">
          <div className="flex items-center justify-between gap-2 mb-2.5">
            <div className="flex items-center gap-2">
              <h3 className="font-semibold text-base tracking-tight text-foreground">Notifications</h3>
              {isClient && unreadCount > 0 && (
                <span className="text-xs px-2 py-0.5 rounded-full bg-primary/15 text-primary font-medium">
                  {unreadCount} new
                </span>
              )}
            </div>
            
            {notifications.length > 0 && unreadCount > 0 && (
              <button
                type="button"
                onClick={markAllAsRead}
                className="text-xs text-primary hover:text-primary/80 flex items-center gap-1 font-medium transition-colors cursor-pointer"
              >
                <CheckCheck className="h-3.5 w-3.5" />
                Mark all read
              </button>
            )}
          </div>

          {/* Filter Pills */}
          <div className="flex items-center gap-1.5 pt-1">
            <button
              type="button"
              onClick={() => setFilter("all")}
              className={cn(
                "px-2.5 py-1 rounded-lg text-xs font-medium transition-colors cursor-pointer",
                filter === "all"
                  ? "bg-primary text-primary-foreground shadow-xs"
                  : "bg-accent/40 text-muted-foreground hover:bg-accent hover:text-foreground"
              )}
            >
              All ({notifications.length})
            </button>
            <button
              type="button"
              onClick={() => setFilter("unread")}
              className={cn(
                "px-2.5 py-1 rounded-lg text-xs font-medium transition-colors cursor-pointer",
                filter === "unread"
                  ? "bg-primary text-primary-foreground shadow-xs"
                  : "bg-accent/40 text-muted-foreground hover:bg-accent hover:text-foreground"
              )}
            >
              Unread ({unreadCount})
            </button>
          </div>
        </div>

        {/* Notifications List */}
        <div className="max-h-[380px] overflow-y-auto divide-y divide-border/40 overscroll-contain">
          {filteredNotifications.length === 0 ? (
            <div className="py-12 px-4 text-center">
              <div className="w-12 h-12 rounded-full bg-accent/50 mx-auto flex items-center justify-center text-muted-foreground mb-3">
                <Bell className="h-6 w-6 opacity-40" />
              </div>
              <p className="text-sm font-medium text-foreground">
                {filter === "unread" ? "No unread notifications" : "No notifications yet"}
              </p>
              <p className="text-xs text-muted-foreground mt-1 max-w-[220px] mx-auto">
                {filter === "unread" 
                  ? "You have caught up with all financial alerts." 
                  : "All quiet right now. We will notify you when events occur."}
              </p>
              {dismissedIds.size > 0 && (
                <button
                  type="button"
                  onClick={resetNotifications}
                  className="mt-3 text-xs text-primary hover:underline cursor-pointer"
                >
                  Reset demo notifications
                </button>
              )}
            </div>
          ) : (
            filteredNotifications.map((notif) => (
              <div
                key={notif.id}
                onClick={() => markAsRead(notif.id)}
                className={cn(
                  "p-3.5 flex items-start gap-3 transition-colors group cursor-pointer relative",
                  notif.read ? "hover:bg-accent/30 opacity-75 hover:opacity-100" : "bg-primary/[0.03] hover:bg-primary/[0.08]"
                )}
              >
                {/* Type Icon */}
                <div className={cn("p-2 rounded-xl border shrink-0 mt-0.5", getTypeBg(notif.type))}>
                  {getTypeIcon(notif.type)}
                </div>

                {/* Content */}
                <div className="flex-1 min-w-0 pr-6">
                  <div className="flex items-center gap-1.5 mb-0.5">
                    <h4 className={cn("text-xs font-semibold truncate", notif.read ? "text-foreground/90" : "text-foreground")}>
                      {isPrivacyMode ? redactMonetaryText(notif.title) : notif.title}
                    </h4>
                    {!notif.read && (
                      <span className="w-1.5 h-1.5 rounded-full bg-primary shrink-0" />
                    )}
                  </div>
                  <p className="text-xs text-muted-foreground leading-relaxed line-clamp-2">
                    {isPrivacyMode ? redactMonetaryText(notif.description) : notif.description}
                  </p>
                  <div className="flex items-center justify-between mt-2 text-[10px] text-muted-foreground">
                    <span>{notif.timestamp}</span>
                    {notif.href && (
                      <Link
                        href={notif.href}
                        onClick={() => setIsOpen(false)}
                        className="text-primary hover:underline inline-flex items-center gap-0.5 font-medium"
                      >
                        View details <ChevronRight className="h-3 w-3" />
                      </Link>
                    )}
                  </div>
                </div>

                {/* Quick Actions (Hover) */}
                <div className="absolute top-3 right-3 flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                  {!notif.read && (
                    <button
                      type="button"
                      title="Mark as read"
                      onClick={(e) => markAsRead(notif.id, e)}
                      className="p-1 rounded hover:bg-accent text-muted-foreground hover:text-foreground cursor-pointer"
                    >
                      <Check className="h-3.5 w-3.5" />
                    </button>
                  )}
                  <button
                    type="button"
                    title="Dismiss notification"
                    onClick={(e) => dismissNotification(notif.id, e)}
                    className="p-1 rounded hover:bg-accent text-muted-foreground hover:text-destructive cursor-pointer"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            ))
          )}
        </div>

        {/* Footer */}
        <div className="p-3 border-t border-border/60 bg-muted/10 flex items-center justify-between text-xs">
          <Link
            href="/settings/notifications"
            onClick={() => setIsOpen(false)}
            className="text-muted-foreground hover:text-foreground inline-flex items-center gap-1.5 transition-colors font-medium"
          >
            <Settings className="h-3.5 w-3.5" />
            Notification preferences
          </Link>
          
          {notifications.length > 0 && (
            <button
              type="button"
              onClick={clearAllNotifications}
              className="text-muted-foreground hover:text-destructive transition-colors cursor-pointer"
            >
              Clear all
            </button>
          )}
        </div>
      </PopoverContent>
    </Popover>
  );
}
