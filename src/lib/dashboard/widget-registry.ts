/**
 * Declarative widget registry for the v2 resizable dashboard system.
 * Single source of truth for widget IDs, metadata, per-breakpoint min/max/default
 * grid spans, and container-pixel thresholds for XS / S / M / L / XL tiers.
 */

export type BreakpointId = "mobile" | "tablet" | "desktop";

export type SizeTier = "XS" | "S" | "M" | "L" | "XL";

export type PresetId = "minimal" | "balanced" | "analyst";

export type WidgetCategory = "core" | "spending" | "planning" | "wealth";

export type WidgetType =
  | "net-worth"
  | "safe-to-spend"
  | "cash-flow"
  | "budget-progress"
  | "category-spending"
  | "spending-trend"
  | "recent-transactions"
  | "upcoming-bills"
  | "savings-goals"
  | "accounts-overview"
  | "iou-summary"
  | "insights"
  | "quick-add"
  | "monthly-recap"
  | "portfolio-holdings";

export interface GridSize {
  w: number;
  h: number;
}

export interface WidgetInstance {
  id: string;
  type: WidgetType;
  x: number;
  y: number;
  w: number;
  h: number;
  title?: string;
  settings?: Record<string, unknown>;
}

export interface BreakpointGridSpec {
  id: BreakpointId;
  label: string;
  cols: number;
  rowHeight: number;
  gap: number;
  nominalWidthPx: number;
}

export const GRID_SPECS: Record<BreakpointId, BreakpointGridSpec> = {
  mobile: {
    id: "mobile",
    label: "Mobile",
    cols: 2,
    rowHeight: 92,
    gap: 12,
    nominalWidthPx: 360,
  },
  tablet: {
    id: "tablet",
    label: "Tablet",
    cols: 6,
    rowHeight: 96,
    gap: 16,
    nominalWidthPx: 768,
  },
  desktop: {
    id: "desktop",
    label: "Desktop",
    cols: 12,
    rowHeight: 100,
    gap: 20,
    nominalWidthPx: 1200,
  },
};

export interface TierRule {
  minW: number;
  minH: number;
}

export interface TierThresholds {
  /** Below S minH or minW resolves to XS (if XS is supported by the widget). */
  S: TierRule;
  M: TierRule;
  L: TierRule[];
  XL: TierRule[];
}

export interface WidgetRegistryEntry {
  id: WidgetType;
  title: string;
  description: string;
  category: WidgetCategory;
  href: string;
  linkLabel: string;
  resizable: boolean;
  aspectRatio?: number;
  tiers: readonly SizeTier[];
  tierThresholds: TierThresholds;
  sizes: Record<
    BreakpointId,
    {
      min: GridSize;
      max: GridSize;
      default: GridSize;
    }
  >;
}

export const STANDARD_TIER_THRESHOLDS: TierThresholds = {
  S: { minW: 145, minH: 145 },
  M: { minW: 280, minH: 255 },
  L: [
    { minW: 520, minH: 360 },
    { minW: 720, minH: 280 },
    { minW: 300, minH: 390 },
  ],
  XL: [
    { minW: 760, minH: 380 },
    { minW: 940, minH: 295 },
    { minW: 680, minH: 460 },
  ],
};

const COMPACT_METRIC_SIZES: WidgetRegistryEntry["sizes"] = {
  mobile: { min: { w: 1, h: 1 }, max: { w: 2, h: 5 }, default: { w: 1, h: 2 } },
  tablet: { min: { w: 2, h: 1 }, max: { w: 6, h: 5 }, default: { w: 3, h: 2 } },
  desktop: { min: { w: 3, h: 1 }, max: { w: 12, h: 5 }, default: { w: 4, h: 2 } },
};

const CHART_CARD_SIZES: WidgetRegistryEntry["sizes"] = {
  mobile: { min: { w: 1, h: 2 }, max: { w: 2, h: 6 }, default: { w: 2, h: 3 } },
  tablet: { min: { w: 2, h: 2 }, max: { w: 6, h: 6 }, default: { w: 3, h: 3 } },
  desktop: { min: { w: 3, h: 2 }, max: { w: 12, h: 6 }, default: { w: 6, h: 3 } },
};

const LIST_CARD_SIZES: WidgetRegistryEntry["sizes"] = {
  mobile: { min: { w: 1, h: 2 }, max: { w: 2, h: 6 }, default: { w: 2, h: 3 } },
  tablet: { min: { w: 2, h: 2 }, max: { w: 6, h: 6 }, default: { w: 3, h: 3 } },
  desktop: { min: { w: 3, h: 2 }, max: { w: 12, h: 6 }, default: { w: 4, h: 3 } },
};

const ALL_TIERS: readonly SizeTier[] = ["XS", "S", "M", "L", "XL"];

export const WIDGET_REGISTRY: Record<WidgetType, WidgetRegistryEntry> = {
  "net-worth": {
    id: "net-worth",
    title: "Net Worth",
    description: "Total net balance, cycle trend, 12-cycle history, and account split.",
    category: "core",
    href: "/dashboard/accounts",
    linkLabel: "Accounts",
    resizable: true,
    tiers: ALL_TIERS,
    tierThresholds: STANDARD_TIER_THRESHOLDS,
    sizes: {
      mobile: { min: { w: 1, h: 1 }, max: { w: 2, h: 5 }, default: { w: 2, h: 2 } },
      tablet: { min: { w: 2, h: 1 }, max: { w: 6, h: 5 }, default: { w: 3, h: 2 } },
      desktop: { min: { w: 3, h: 1 }, max: { w: 12, h: 5 }, default: { w: 4, h: 2 } },
    },
  },
  "safe-to-spend": {
    id: "safe-to-spend",
    title: "Safe to Spend",
    description: "Cycle allowance remaining after spent, upcoming bills, and savings goals.",
    category: "core",
    href: "/dashboard/budgets",
    linkLabel: "Budgets",
    resizable: true,
    tiers: ALL_TIERS,
    tierThresholds: STANDARD_TIER_THRESHOLDS,
    sizes: COMPACT_METRIC_SIZES,
  },
  "cash-flow": {
    id: "cash-flow",
    title: "Cash Flow",
    description: "Income vs expense, net cash generated, and savings rate over time.",
    category: "core",
    href: "/dashboard/reports",
    linkLabel: "Reports",
    resizable: true,
    tiers: ALL_TIERS,
    tierThresholds: STANDARD_TIER_THRESHOLDS,
    sizes: {
      mobile: { min: { w: 1, h: 1 }, max: { w: 2, h: 6 }, default: { w: 2, h: 3 } },
      tablet: { min: { w: 2, h: 1 }, max: { w: 6, h: 6 }, default: { w: 6, h: 3 } },
      desktop: { min: { w: 3, h: 1 }, max: { w: 12, h: 6 }, default: { w: 8, h: 3 } },
    },
  },
  "budget-progress": {
    id: "budget-progress",
    title: "Budget Progress",
    description: "Per-category budget bars with overspend alerts and cycle pacing.",
    category: "planning",
    href: "/dashboard/budgets",
    linkLabel: "Budgets",
    resizable: true,
    tiers: ALL_TIERS,
    tierThresholds: STANDARD_TIER_THRESHOLDS,
    sizes: LIST_CARD_SIZES,
  },
  "category-spending": {
    id: "category-spending",
    title: "Spending by Category",
    description: "Expense distribution donut and ranked top spending categories.",
    category: "spending",
    href: "/dashboard/budgets",
    linkLabel: "Categories",
    resizable: true,
    tiers: ALL_TIERS,
    tierThresholds: STANDARD_TIER_THRESHOLDS,
    sizes: LIST_CARD_SIZES,
  },
  "spending-trend": {
    id: "spending-trend",
    title: "Spending Trend",
    description: "Cumulative spending pace this period compared to the previous period.",
    category: "spending",
    href: "/dashboard/transactions",
    linkLabel: "Activity",
    resizable: true,
    tiers: ALL_TIERS,
    tierThresholds: STANDARD_TIER_THRESHOLDS,
    sizes: COMPACT_METRIC_SIZES,
  },
  "recent-transactions": {
    id: "recent-transactions",
    title: "Recent Transactions",
    description: "Latest ledger activity; expands with search and category filters.",
    category: "spending",
    href: "/dashboard/transactions",
    linkLabel: "All Activity",
    resizable: true,
    tiers: ALL_TIERS,
    tierThresholds: STANDARD_TIER_THRESHOLDS,
    sizes: LIST_CARD_SIZES,
  },
  "upcoming-bills": {
    id: "upcoming-bills",
    title: "Upcoming Bills",
    description: "Next due recurring bills and subscriptions with overdue alerts.",
    category: "planning",
    href: "/dashboard/transactions?tab=recurring",
    linkLabel: "Recurring",
    resizable: true,
    tiers: ALL_TIERS,
    tierThresholds: STANDARD_TIER_THRESHOLDS,
    sizes: LIST_CARD_SIZES,
  },
  "savings-goals": {
    id: "savings-goals",
    title: "Savings Goals",
    description: "Target progress rings, bars, and projected completion dates.",
    category: "planning",
    href: "/dashboard/goals",
    linkLabel: "Goals",
    resizable: true,
    tiers: ALL_TIERS,
    tierThresholds: STANDARD_TIER_THRESHOLDS,
    sizes: CHART_CARD_SIZES,
  },
  "accounts-overview": {
    id: "accounts-overview",
    title: "Accounts Overview",
    description: "Balances across bank, cash, savings, credit, and investment accounts.",
    category: "core",
    href: "/dashboard/accounts",
    linkLabel: "Accounts",
    resizable: true,
    tiers: ALL_TIERS,
    tierThresholds: STANDARD_TIER_THRESHOLDS,
    sizes: CHART_CARD_SIZES,
  },
  "iou-summary": {
    id: "iou-summary",
    title: "IOU & Lending",
    description: "Who owes you and whom you owe across currencies, with due badges.",
    category: "wealth",
    href: "/dashboard/ious",
    linkLabel: "IOUs",
    resizable: true,
    tiers: ALL_TIERS,
    tierThresholds: STANDARD_TIER_THRESHOLDS,
    sizes: LIST_CARD_SIZES,
  },
  insights: {
    id: "insights",
    title: "Financial Insights",
    description: "Computed unusual charges, subscription increases, and category shifts.",
    category: "spending",
    href: "/dashboard/reports",
    linkLabel: "Reports",
    resizable: true,
    tiers: ALL_TIERS,
    tierThresholds: STANDARD_TIER_THRESHOLDS,
    sizes: CHART_CARD_SIZES,
  },
  "quick-add": {
    id: "quick-add",
    title: "Quick Add",
    description: "Natural-language transaction entry with one-tap preset chips at larger sizes.",
    category: "core",
    href: "/dashboard/transactions",
    linkLabel: "Ledger",
    resizable: true,
    tiers: ["S", "M", "L", "XL"] as const,
    tierThresholds: {
      S: { minW: 200, minH: 90 },
      M: { minW: 420, minH: 170 },
      L: [{ minW: 640, minH: 190 }, { minW: 320, minH: 260 }],
      XL: [{ minW: 880, minH: 210 }],
    },
    sizes: {
      mobile: { min: { w: 2, h: 2 }, max: { w: 2, h: 4 }, default: { w: 2, h: 2 } },
      tablet: { min: { w: 4, h: 2 }, max: { w: 6, h: 4 }, default: { w: 6, h: 2 } },
      desktop: { min: { w: 6, h: 2 }, max: { w: 12, h: 4 }, default: { w: 12, h: 2 } },
    },
  },
  "monthly-recap": {
    id: "monthly-recap",
    title: "Cycle Recap",
    description: "Previous cycle net savings, top category, and spend delta vs prior period.",
    category: "wealth",
    href: "/dashboard/reports",
    linkLabel: "Full Report",
    resizable: true,
    tiers: ALL_TIERS,
    tierThresholds: STANDARD_TIER_THRESHOLDS,
    sizes: LIST_CARD_SIZES,
  },
  "portfolio-holdings": {
    id: "portfolio-holdings",
    title: "Investments & NEPSE",
    description: "Equity portfolio value, top holdings P&L, and live NEPSE exchange status.",
    category: "wealth",
    href: "/dashboard/investments/portfolios",
    linkLabel: "Portfolios",
    resizable: true,
    tiers: ALL_TIERS,
    tierThresholds: STANDARD_TIER_THRESHOLDS,
    sizes: CHART_CARD_SIZES,
  },
};

export const WIDGET_LIST: WidgetRegistryEntry[] = Object.values(WIDGET_REGISTRY);

export function isValidWidgetType(value: unknown): value is WidgetType {
  return typeof value === "string" && Object.prototype.hasOwnProperty.call(WIDGET_REGISTRY, value);
}

/**
 * Selects the content density tier (XS..XL) strictly from container pixel width
 * and height against the widget's declared thresholds, clamped to supported tiers.
 */
export function computeSizeTier(
  width: number,
  height: number,
  entry: Pick<WidgetRegistryEntry, "tiers" | "tierThresholds">
): SizeTier {
  const { tiers, tierThresholds } = entry;
  const matchesAny = (rules: TierRule[]) =>
    rules.some((r) => width >= r.minW && height >= r.minH);

  let raw: SizeTier;
  if (width < tierThresholds.S.minW || height < tierThresholds.S.minH) {
    raw = "XS";
  } else if (matchesAny(tierThresholds.XL)) {
    raw = "XL";
  } else if (matchesAny(tierThresholds.L)) {
    raw = "L";
  } else if (width >= tierThresholds.M.minW && height >= tierThresholds.M.minH) {
    raw = "M";
  } else {
    raw = "S";
  }

  if (tiers.includes(raw)) return raw;

  const order: SizeTier[] = ["XS", "S", "M", "L", "XL"];
  const idx = order.indexOf(raw);
  for (let d = 1; d < order.length; d++) {
    if (idx - d >= 0 && tiers.includes(order[idx - d])) return order[idx - d];
    if (idx + d < order.length && tiers.includes(order[idx + d])) return order[idx + d];
  }
  return tiers[0] ?? "M";
}

export interface QuickSizePreset {
  label: "S" | "M" | "L";
  w: number;
  h: number;
}

/**
 * Computes canonical S / M / L one-tap grid spans for a widget on the given breakpoint,
 * guaranteed within `[min, max]` bounds.
 */
export function getQuickSizePresets(
  type: WidgetType,
  breakpoint: BreakpointId
): QuickSizePreset[] {
  const spec = GRID_SPECS[breakpoint];
  const bounds = WIDGET_REGISTRY[type].sizes[breakpoint];
  const maxW = Math.min(bounds.max.w, spec.cols);
  const minW = Math.min(bounds.min.w, maxW);

  const s: GridSize = {
    w: minW,
    h: Math.min(bounds.max.h, Math.max(bounds.min.h, 2)),
  };

  const m: GridSize = {
    w: Math.min(maxW, Math.max(minW, bounds.default.w)),
    h:
      s.w === bounds.default.w && s.h === bounds.default.h
        ? Math.min(bounds.max.h, bounds.default.h + 1)
        : Math.min(bounds.max.h, Math.max(bounds.min.h, bounds.default.h)),
  };

  const l: GridSize = {
    w:
      breakpoint === "desktop"
        ? Math.min(maxW, Math.max(m.w + 2, 6))
        : maxW,
    h: Math.min(bounds.max.h, m.h + 1),
  };

  return [
    { label: "S", ...s },
    { label: "M", ...m },
    { label: "L", ...l },
  ];
}

export function hasWidgetFocusSettings(type: WidgetType): boolean {
  return (
    type === "net-worth" ||
    type === "category-spending" ||
    type === "recent-transactions" ||
    type === "savings-goals"
  );
}
