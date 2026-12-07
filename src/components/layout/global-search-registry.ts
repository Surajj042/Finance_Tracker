import React from "react";
import { 
  LayoutDashboard, ArrowRightLeft, PieChart, Target, FileText, 
  Wallet, Settings, Palette, CreditCard, Shield, Bell, HelpCircle, 
  Plus, Moon, Sun, PanelLeft, LayoutTemplate, Tag, Download, Sparkles,
  TrendingUp, Briefcase, Bookmark, Bot, Landmark, User, Link as LinkIcon,
  Eye, EyeOff, Zap, Users
} from "lucide-react";
import { toast } from "sonner";
import { setNavPlacementAction } from "@/app/(workspace)/profile/actions";
import { formatMoney } from "@/lib/currency";
import type { PresetItem } from "@/lib/presets";

export interface SearchItem {
  id: string;
  title: string;
  description: string;
  category: "Navigation" | "Actions" | "Settings";
  icon: React.ComponentType<{ className?: string; size?: number }>;
  href?: string;
  action?: () => void;
  keywords?: string[];
}

interface BuildSearchItemsParams {
  theme?: string;
  setTheme: (theme: string) => void;
  navPlacement: "side" | "top";
  setNavPlacement: (placement: "side" | "top") => void;
  isPrivacyMode?: boolean;
  togglePrivacyMode?: () => void;
  openAddTransaction: () => void;
  openAddGoal: () => void;
  presets?: PresetItem[];
  onLogPreset?: (preset: PresetItem) => void;
  handleClose: () => void;
  router: { push: (url: string) => void; refresh: () => void };
}

export function buildSearchItems({
  theme,
  setTheme,
  navPlacement,
  setNavPlacement,
  isPrivacyMode = false,
  togglePrivacyMode,
  openAddTransaction,
  openAddGoal,
  presets = [],
  onLogPreset,
  handleClose,
  router,
}: BuildSearchItemsParams): SearchItem[] {
  const presetActions: SearchItem[] = onLogPreset
    ? presets.map((preset) => {
        const amountDisplay = isPrivacyMode
          ? "Amount hidden"
          : formatMoney(preset.amountMinor, { currency: preset.currency });
        const acc = preset.account?.name ? ` • ${preset.account.name}` : "";
        return {
          id: `preset-log-${preset.id}`,
          title: `Log: ${preset.label}`,
          description: `${amountDisplay} • ${preset.category?.name || "Uncategorized"}${acc}`,
          category: "Actions",
          icon: Zap,
          action: () => {
            onLogPreset(preset);
            handleClose();
          },
          keywords: [
            "preset",
            "log",
            "quick",
            preset.label,
            preset.merchant || "",
            ...(preset.tags || []),
          ],
        };
      })
    : [];

  return [
    ...presetActions,
    // Navigation
    {
      id: "nav-overview",
      title: "Overview",
      description: "Financial overview and customizable dashboard widgets",
      category: "Navigation",
      icon: LayoutDashboard,
      href: "/dashboard",
      keywords: ["dashboard", "home", "stats", "charts", "net worth", "kpi"],
    },
    {
      id: "nav-investments",
      title: "Investments & NEPSE",
      description: "Live Nepal Stock Exchange market data, indices, and telemetry",
      category: "Navigation",
      icon: TrendingUp,
      href: "/dashboard/investments",
      keywords: ["nepse", "stocks", "market", "sharehub", "ltp", "shares", "investments"],
    },
    {
      id: "nav-portfolios",
      title: "Stock Portfolios",
      description: "Manage equity portfolios, WAC cost basis, and holdings",
      category: "Navigation",
      icon: Briefcase,
      href: "/dashboard/investments/portfolios",
      keywords: ["portfolio", "holdings", "equity", "wac", "capital gains", "buy stock"],
    },
    {
      id: "nav-watchlists",
      title: "Stock Watchlists",
      description: "Monitor favorite tickers, alerts, and live prices",
      category: "Navigation",
      icon: Bookmark,
      href: "/dashboard/investments/watchlists",
      keywords: ["watchlist", "favorites", "alerts", "tickers"],
    },
    {
      id: "nav-ipo",
      title: "IPO & Offerings Tracker",
      description: "Upcoming and open IPO, FPO, and Right Shares in Nepal",
      category: "Navigation",
      icon: Sparkles,
      href: "/dashboard/investments/ipo",
      keywords: ["ipo", "fpo", "right share", "allotment", "debenture"],
    },
    {
      id: "nav-transactions",
      title: "Transactions",
      description: "View, filter, import, and export all financial activity",
      category: "Navigation",
      icon: ArrowRightLeft,
      href: "/dashboard/transactions",
      keywords: ["activity", "history", "expenses", "income", "csv", "import", "export"],
    },
    {
      id: "nav-budgets",
      title: "Budgets & Planning",
      description: "Set category spending limits and monthly planning targets",
      category: "Navigation",
      icon: PieChart,
      href: "/dashboard/budgets",
      keywords: ["planning", "budgeting", "spending limit", "envelope"],
    },
    {
      id: "nav-goals",
      title: "Savings Goals",
      description: "Track milestones for vacations, emergency funds, and targets",
      category: "Navigation",
      icon: Target,
      href: "/dashboard/goals",
      keywords: ["savings", "milestones", "targets", "future"],
    },
    {
      id: "nav-ious",
      title: "People & IOUs",
      description: "Track money lent to or borrowed from friends and repayments",
      category: "Navigation",
      icon: Users,
      href: "/dashboard/ious",
      keywords: ["iou", "lend", "borrow", "owe", "debt", "split", "repayment", "people"],
    },
    {
      id: "nav-reports",
      title: "Financial Reports",
      description: "Deep analytics, category breakdowns, and yearly trends",
      category: "Navigation",
      icon: FileText,
      href: "/dashboard/reports",
      keywords: ["analytics", "charts", "graphs", "breakdown", "trends"],
    },
    {
      id: "nav-accounts",
      title: "Accounts",
      description: "Manage bank accounts, credit cards, and cash balances",
      category: "Navigation",
      icon: Wallet,
      href: "/dashboard/accounts",
      keywords: ["banks", "wallets", "cards", "balances", "checking"],
    },
    {
      id: "nav-presets",
      title: "Manage Presets",
      description: "Reorder, pin, edit, or delete one-tap transaction presets",
      category: "Navigation",
      icon: Zap,
      href: "/dashboard/transactions?tab=presets",
      keywords: ["presets", "one-tap", "shortcuts", "pin", "reorder"],
    },

    // Actions
    {
      id: "act-add-tx",
      title: "Add New Transaction",
      description: "Record an expense, income, or account transfer",
      category: "Actions",
      icon: Plus,
      action: () => {
        handleClose();
        openAddTransaction();
      },
      keywords: ["new expense", "record", "income", "transfer", "pay"],
    },
    {
      id: "act-create-goal",
      title: "Create Savings Goal",
      description: "Set up a new target and target completion date",
      category: "Actions",
      icon: Target,
      action: () => {
        handleClose();
        openAddGoal();
      },
      keywords: ["new goal", "save target", "emergency fund"],
    },
    {
      id: "act-toggle-theme",
      title: `Switch Theme to ${theme === "dark" ? "Light" : "Dark"}`,
      description: "Toggle between high-contrast dark and light appearance",
      category: "Actions",
      icon: theme === "dark" ? Sun : Moon,
      action: () => {
        const nextTheme = theme === "dark" ? "light" : "dark";
        setTheme(nextTheme);
        toast.success(`Theme set to ${nextTheme} mode`);
      },
      keywords: ["dark mode", "light mode", "color theme", "mode"],
    },
    ...(togglePrivacyMode
      ? [
          {
            id: "act-toggle-privacy",
            title: isPrivacyMode ? "Disable Privacy Mode (Shift+P)" : "Enable Privacy Mode (Shift+P)",
            description: isPrivacyMode
              ? "Show monetary figures across dashboards and tables"
              : "Mask all monetary figures with blur and placeholders",
            category: "Actions" as const,
            icon: isPrivacyMode ? Eye : EyeOff,
            action: () => {
              togglePrivacyMode();
              handleClose();
            },
            keywords: ["privacy", "mask", "hide", "blur", "balance", "shift+p"],
          },
        ]
      : []),
    {
      id: "act-toggle-layout",
      title: `Switch Layout to ${navPlacement === "top" ? "Sidebar" : "Top Navbar"}`,
      description: "Toggle between horizontal top navbar and vertical sidebar",
      category: "Actions",
      icon: navPlacement === "top" ? PanelLeft : LayoutTemplate,
      action: async () => {
        const nextPlacement = navPlacement === "top" ? "side" : "top";
        setNavPlacement(nextPlacement);
        try {
          await setNavPlacementAction(nextPlacement);
          router.refresh();
        } catch {}
        toast.success(`Layout changed to ${nextPlacement === "top" ? "Top Navbar" : "Sidebar"}`);
      },
      keywords: ["navigation", "sidebar", "top bar", "layout", "menu"],
    },
    {
      id: "act-ai-forecast",
      title: "AI Copilot: Cash Flow Forecast",
      description: "Generate 90-day predictive runway analysis and liquidity projection",
      category: "Actions",
      icon: Bot,
      action: () => {
        router.push("/dashboard/reports");
        toast.info("Generating AI cash flow forecast...");
        handleClose();
      },
      keywords: ["ai", "copilot", "forecast", "cash flow", "runway", "gemini", "predictive"],
    },
    {
      id: "act-ai-anomalies",
      title: "AI Copilot: Scan Spending Anomalies",
      description: "Detect unusual price surges, spikes, and duplicate subscription charges",
      category: "Actions",
      icon: Sparkles,
      action: () => {
        router.push("/dashboard/reports");
        toast.info("AI Copilot scanning ledger for spending anomalies...");
        handleClose();
      },
      keywords: ["ai", "copilot", "anomalies", "surges", "spikes", "gemini", "fraud", "duplicates"],
    },
    {
      id: "act-open-banking-sync",
      title: "Open Banking: Connect Bank Accounts",
      description: "Link institutional bank accounts via Plaid or Open Banking",
      category: "Actions",
      icon: Landmark,
      href: "/profile/connected-accounts",
      keywords: ["bank sync", "plaid", "open banking", "connect bank", "institution"],
    },

    // Navigation - Profile
    {
      id: "nav-profile",
      title: "User Profile",
      description: "Personal details, bio, avatar, and account status",
      category: "Navigation",
      icon: User,
      href: "/profile",
      keywords: ["account", "user", "email", "name", "avatar", "profile"],
    },

    // Settings
    {
      id: "set-overview",
      title: "General Settings",
      description: "Profile, theme, navigation, privacy defaults, and base currency",
      category: "Settings",
      icon: Settings,
      href: "/settings",
      keywords: ["settings", "general", "preferences", "config", "options", "currency", "theme"],
    },
    {
      id: "set-appearance",
      title: "Appearance & Layout Settings",
      description: "Customize theme, accent colors, and navigation layout",
      category: "Settings",
      icon: Palette,
      href: "/settings/appearance",
      keywords: ["accent color", "layout switcher", "density", "reduced motion", "theme", "dark mode"],
    },
    {
      id: "set-finance-prefs",
      title: "Financial Preferences",
      description: "Base currency, fiscal year, and number formatting",
      category: "Settings",
      icon: CreditCard,
      href: "/settings/financial-preferences",
      keywords: ["currency", "usd", "npr", "eur", "formatting", "fiscal"],
    },
    {
      id: "set-categories",
      title: "Categories Management",
      description: "Customize budget categories and transaction tags",
      category: "Settings",
      icon: Tag,
      href: "/settings/categories",
      keywords: ["tags", "labels", "budget categories"],
    },
    {
      id: "set-notifications",
      title: "Notification Settings",
      description: "Configure email alerts, push notifications, and thresholds",
      category: "Settings",
      icon: Bell,
      href: "/settings/notifications",
      keywords: ["alerts", "emails", "push", "reminders"],
    },
    {
      id: "set-security",
      title: "Privacy & Security",
      description: "Password updates, active sessions, and security logs",
      category: "Settings",
      icon: Shield,
      href: "/settings/privacy-security",
      keywords: ["password", "2fa", "sessions", "login activity"],
    },
    {
      id: "set-connected-accounts",
      title: "Connected Accounts",
      description: "Bank sync and institutional integration settings",
      category: "Settings",
      icon: LinkIcon,
      href: "/settings/connected-accounts",
      keywords: ["bank sync", "plaid", "open banking", "accounts"],
    },
    {
      id: "set-ai-models",
      title: "AI & Models Settings",
      description: "Configure OpenAI, Claude, Gemini, Ollama local models, task routing, and AI budget caps",
      category: "Settings",
      icon: Sparkles,
      href: "/settings/ai",
      keywords: ["ai", "models", "openai", "claude", "anthropic", "gemini", "ollama", "api key", "routing"],
    },
    {
      id: "set-export",
      title: "Data & Export",
      description: "Export financial records and manage backup options",
      category: "Settings",
      icon: Download,
      href: "/settings/data-export",
      keywords: ["backup", "download", "json", "csv"],
    },
    {
      id: "set-help",
      title: "Help & Support",
      description: "Concierge assistance, guides, and documentation",
      category: "Settings",
      icon: HelpCircle,
      href: "/help",
      keywords: ["support", "faq", "contact", "docs"],
    },
  ];
}
