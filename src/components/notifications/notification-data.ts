import { NotificationItem } from "./notification-types";

export const DEFAULT_NOTIFICATIONS: NotificationItem[] = [
  {
    id: "notif-1",
    title: "Income Received",
    description: "Salary deposit of $9,900.00 was credited to your main account.",
    timestamp: "Today, 10:30 AM",
    type: "income",
    href: "/dashboard/transactions",
    amount: 990000,
  },
  {
    id: "notif-2",
    title: "Budget Alert",
    description: "Monthly expenses reached $1,990.00. Check category limits.",
    timestamp: "Yesterday",
    type: "warning",
    href: "/dashboard/budgets",
    amount: 199000,
  },
  {
    id: "notif-3",
    title: "Savings Goal Milestone",
    description: "You're 75% towards your savings goal target. Keep going!",
    timestamp: "2 days ago",
    type: "goal",
    href: "/dashboard/goals",
  },
  {
    id: "notif-4",
    title: "Upcoming Bill Reminder",
    description: "Internet & utilities payment scheduled for end of month.",
    timestamp: "3 days ago",
    type: "bill",
    href: "/dashboard/transactions",
  },
  {
    id: "notif-5",
    title: "Security & System Update",
    description: "Your session security and preferences were synchronized.",
    timestamp: "4 days ago",
    type: "system",
    href: "/settings/notifications",
  },
];

export const STORAGE_KEY_READ = "finspace_notifications_read";
export const STORAGE_KEY_DISMISSED = "finspace_notifications_dismissed";
export const STORAGE_KEY_DYNAMIC = "finspace_notifications_dynamic";
