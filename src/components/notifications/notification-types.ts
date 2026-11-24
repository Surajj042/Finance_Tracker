export interface NotificationItem {
  id: string;
  title: string;
  description: string;
  timestamp: string;
  type: "income" | "expense" | "warning" | "goal" | "system" | "bill";
  href?: string;
  read?: boolean;
  amount?: number;
}
