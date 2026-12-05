/**
 * Versioned dashboard layout schema (v2), preset layouts per breakpoint,
 * and safe migration from legacy v1 (`{ widgets: [...] }`) layouts.
 */

import { clampSizeForWidget, packGridItems } from "./grid-engine";
import {
  type BreakpointId,
  GRID_SPECS,
  isValidWidgetType,
  type PresetId,
  WIDGET_REGISTRY,
  type WidgetInstance,
  type WidgetType,
} from "./widget-registry";

export const DASHBOARD_SCHEMA_VERSION = 2 as const;

export interface BreakpointLayoutV2 {
  version: typeof DASHBOARD_SCHEMA_VERSION;
  breakpoint: BreakpointId;
  preset?: PresetId;
  items: WidgetInstance[];
  updatedAt: string;
}

export type MultiDeviceLayoutsV2 = Record<BreakpointId, BreakpointLayoutV2>;

function buildPresetItems(
  specs: Array<{ type: WidgetType; x: number; y: number; w: number; h: number }>,
  breakpoint: BreakpointId
): WidgetInstance[] {
  const raw: WidgetInstance[] = specs.map((s) => ({
    id: `${s.type}-default`,
    type: s.type,
    x: s.x,
    y: s.y,
    w: s.w,
    h: s.h,
    title: WIDGET_REGISTRY[s.type].title,
  }));
  return packGridItems(raw, breakpoint);
}

const PRESET_SPECS: Record<
  PresetId,
  Record<BreakpointId, Array<{ type: WidgetType; x: number; y: number; w: number; h: number }>>
> = {
  balanced: {
    desktop: [
      { type: "net-worth", x: 0, y: 0, w: 4, h: 2 },
      { type: "safe-to-spend", x: 4, y: 0, w: 4, h: 2 },
      { type: "spending-trend", x: 8, y: 0, w: 4, h: 2 },
      { type: "cash-flow", x: 0, y: 2, w: 8, h: 3 },
      { type: "budget-progress", x: 8, y: 2, w: 4, h: 3 },
      { type: "category-spending", x: 0, y: 5, w: 4, h: 3 },
      { type: "recent-transactions", x: 4, y: 5, w: 4, h: 3 },
      { type: "upcoming-bills", x: 8, y: 5, w: 4, h: 3 },
      { type: "savings-goals", x: 0, y: 8, w: 6, h: 3 },
      { type: "accounts-overview", x: 6, y: 8, w: 6, h: 3 },
    ],
    tablet: [
      { type: "net-worth", x: 0, y: 0, w: 3, h: 2 },
      { type: "safe-to-spend", x: 3, y: 0, w: 3, h: 2 },
      { type: "cash-flow", x: 0, y: 2, w: 6, h: 3 },
      { type: "budget-progress", x: 0, y: 5, w: 3, h: 3 },
      { type: "category-spending", x: 3, y: 5, w: 3, h: 3 },
      { type: "recent-transactions", x: 0, y: 8, w: 3, h: 3 },
      { type: "upcoming-bills", x: 3, y: 8, w: 3, h: 3 },
      { type: "savings-goals", x: 0, y: 11, w: 3, h: 3 },
      { type: "accounts-overview", x: 3, y: 11, w: 3, h: 3 },
    ],
    mobile: [
      { type: "net-worth", x: 0, y: 0, w: 2, h: 2 },
      { type: "safe-to-spend", x: 0, y: 2, w: 1, h: 2 },
      { type: "spending-trend", x: 1, y: 2, w: 1, h: 2 },
      { type: "cash-flow", x: 0, y: 4, w: 2, h: 3 },
      { type: "budget-progress", x: 0, y: 7, w: 2, h: 3 },
      { type: "recent-transactions", x: 0, y: 10, w: 2, h: 3 },
      { type: "upcoming-bills", x: 0, y: 13, w: 2, h: 3 },
      { type: "savings-goals", x: 0, y: 16, w: 2, h: 3 },
    ],
  },
  minimal: {
    desktop: [
      { type: "net-worth", x: 0, y: 0, w: 6, h: 2 },
      { type: "safe-to-spend", x: 6, y: 0, w: 6, h: 2 },
      { type: "budget-progress", x: 0, y: 2, w: 6, h: 3 },
      { type: "recent-transactions", x: 6, y: 2, w: 6, h: 3 },
    ],
    tablet: [
      { type: "net-worth", x: 0, y: 0, w: 3, h: 2 },
      { type: "safe-to-spend", x: 3, y: 0, w: 3, h: 2 },
      { type: "budget-progress", x: 0, y: 2, w: 3, h: 3 },
      { type: "recent-transactions", x: 3, y: 2, w: 3, h: 3 },
    ],
    mobile: [
      { type: "net-worth", x: 0, y: 0, w: 2, h: 2 },
      { type: "safe-to-spend", x: 0, y: 2, w: 2, h: 2 },
      { type: "budget-progress", x: 0, y: 4, w: 2, h: 3 },
      { type: "recent-transactions", x: 0, y: 7, w: 2, h: 3 },
    ],
  },
  analyst: {
    desktop: [
      { type: "net-worth", x: 0, y: 0, w: 3, h: 2 },
      { type: "safe-to-spend", x: 3, y: 0, w: 3, h: 2 },
      { type: "spending-trend", x: 6, y: 0, w: 3, h: 2 },
      { type: "monthly-recap", x: 9, y: 0, w: 3, h: 2 },
      { type: "cash-flow", x: 0, y: 2, w: 8, h: 4 },
      { type: "category-spending", x: 8, y: 2, w: 4, h: 4 },
      { type: "budget-progress", x: 0, y: 6, w: 4, h: 3 },
      { type: "insights", x: 4, y: 6, w: 4, h: 3 },
      { type: "upcoming-bills", x: 8, y: 6, w: 4, h: 3 },
      { type: "recent-transactions", x: 0, y: 9, w: 6, h: 4 },
      { type: "accounts-overview", x: 6, y: 9, w: 6, h: 4 },
    ],
    tablet: [
      { type: "net-worth", x: 0, y: 0, w: 3, h: 2 },
      { type: "safe-to-spend", x: 3, y: 0, w: 3, h: 2 },
      { type: "spending-trend", x: 0, y: 2, w: 3, h: 2 },
      { type: "monthly-recap", x: 3, y: 2, w: 3, h: 2 },
      { type: "cash-flow", x: 0, y: 4, w: 6, h: 4 },
      { type: "category-spending", x: 0, y: 8, w: 3, h: 3 },
      { type: "budget-progress", x: 3, y: 8, w: 3, h: 3 },
      { type: "insights", x: 0, y: 11, w: 6, h: 3 },
      { type: "recent-transactions", x: 0, y: 14, w: 6, h: 4 },
    ],
    mobile: [
      { type: "net-worth", x: 0, y: 0, w: 1, h: 2 },
      { type: "safe-to-spend", x: 1, y: 0, w: 1, h: 2 },
      { type: "spending-trend", x: 0, y: 2, w: 1, h: 2 },
      { type: "monthly-recap", x: 1, y: 2, w: 1, h: 2 },
      { type: "cash-flow", x: 0, y: 4, w: 2, h: 4 },
      { type: "category-spending", x: 0, y: 8, w: 2, h: 3 },
      { type: "budget-progress", x: 0, y: 11, w: 2, h: 3 },
      { type: "insights", x: 0, y: 14, w: 2, h: 3 },
      { type: "recent-transactions", x: 0, y: 17, w: 2, h: 4 },
    ],
  },
};

export const PRESET_META: Array<{ id: PresetId; label: string; description: string }> = [
  { id: "minimal", label: "Minimal", description: "4 essential cards for a calm daily check-in" },
  { id: "balanced", label: "Balanced", description: "Complete overview of cash flow, budgets, bills, and goals" },
  { id: "analyst", label: "Analyst", description: "High-density multi-chart workspace with insights and recap" },
];

export function getPresetLayout(
  preset: PresetId,
  breakpoint: BreakpointId,
  nowIso = "2026-01-01T00:00:00.000Z"
): BreakpointLayoutV2 {
  return {
    version: DASHBOARD_SCHEMA_VERSION,
    breakpoint,
    preset,
    items: buildPresetItems(PRESET_SPECS[preset][breakpoint], breakpoint),
    updatedAt: nowIso,
  };
}

export function getDefaultLayout(breakpoint: BreakpointId): BreakpointLayoutV2 {
  return getPresetLayout("balanced", breakpoint);
}

/**
 * Legacy v1 -> v2 type mapping. Removed decorative/filler types (`divider`,
 * `section-header`, `text`, `quick-links`, `milestone-countdown`, `single-kpi`)
 * map to `null` and are stripped cleanly.
 */
const LEGACY_TYPE_MAP: Record<string, WidgetType | null> = {
  "net-worth": "net-worth",
  "kpi-balance": "net-worth",
  "kpi-cards": "net-worth",
  summary: "net-worth",
  "kpi-spending": "spending-trend",
  "cash-flow": "cash-flow",
  "kpi-income": "cash-flow",
  "income-vs-expenses": "cash-flow",
  "bar-chart": "cash-flow",
  "savings-rate": "cash-flow",
  "cycle-progress": "budget-progress",
  "category-spending": "category-spending",
  "donut-chart": "category-spending",
  "pie-chart": "category-spending",
  "category-breakdown-bars": "category-spending",
  "recent-transactions": "recent-transactions",
  "active-goals": "savings-goals",
  "goal-card": "savings-goals",
  insights: "insights",
  "quick-add": "quick-add",
  "one-tap-presets": "quick-add",
  "portfolio-holdings": "portfolio-holdings",
  "portfolio-top-holdings": "portfolio-holdings",
  "nepse-ticker": "portfolio-holdings",
  // Removed filler/duplicate types
  "single-kpi": null,
  divider: null,
  "section-header": null,
  text: null,
  "quick-links": null,
  "milestone-countdown": null,
};

function legacySizeToGrid(
  legacySize: unknown,
  legacyHeightPx: unknown,
  targetType: WidgetType,
  breakpoint: BreakpointId
): { w: number; h: number } {
  const spec = GRID_SPECS[breakpoint];
  const def = WIDGET_REGISTRY[targetType].sizes[breakpoint].default;

  let w = def.w;
  if (breakpoint === "desktop") {
    if (legacySize === "small") w = 4;
    else if (legacySize === "medium") w = 6;
    else if (legacySize === "large") w = 8;
    else if (legacySize === "full") w = 12;
  } else if (breakpoint === "tablet") {
    if (legacySize === "small" || legacySize === "medium") w = 3;
    else if (legacySize === "large" || legacySize === "full") w = 6;
  } else {
    w = legacySize === "small" ? 1 : 2;
  }

  let h = def.h;
  if (typeof legacyHeightPx === "number" && Number.isFinite(legacyHeightPx) && legacyHeightPx > 60) {
    h = Math.max(1, Math.round(legacyHeightPx / (spec.rowHeight + spec.gap * 0.5)));
  }

  return clampSizeForWidget(targetType, { w, h }, breakpoint);
}

export interface MigrationResult {
  layout: BreakpointLayoutV2;
  migrated: boolean;
  usedFallback: boolean;
}

/**
 * Validates, sanitizes, and (when needed) migrates any stored dashboard layout
 * payload into a guaranteed collision-free `BreakpointLayoutV2`.
 */
export function parseAndMigrateLayout(
  raw: unknown,
  breakpoint: BreakpointId
): MigrationResult {
  if (!raw || typeof raw !== "object") {
    return { layout: getDefaultLayout(breakpoint), migrated: false, usedFallback: true };
  }

  const record = raw as Record<string, unknown>;

  // Case 1: Version 2 schema
  if (record.version === DASHBOARD_SCHEMA_VERSION && Array.isArray(record.items)) {
    const seenTypes = new Set<WidgetType>();
    const validItems: WidgetInstance[] = [];

    for (const entry of record.items) {
      if (!entry || typeof entry !== "object") continue;
      const item = entry as Record<string, unknown>;
      if (!isValidWidgetType(item.type)) continue;
      if (seenTypes.has(item.type)) continue;
      seenTypes.add(item.type);

      const def = WIDGET_REGISTRY[item.type];
      const w = typeof item.w === "number" && Number.isFinite(item.w) ? item.w : def.sizes[breakpoint].default.w;
      const h = typeof item.h === "number" && Number.isFinite(item.h) ? item.h : def.sizes[breakpoint].default.h;
      const x = typeof item.x === "number" && Number.isFinite(item.x) ? item.x : 0;
      const y = typeof item.y === "number" && Number.isFinite(item.y) ? item.y : validItems.length * 2;

      validItems.push({
        id: typeof item.id === "string" && item.id.trim() ? item.id : `${item.type}-1`,
        type: item.type,
        x,
        y,
        w,
        h,
        title: typeof item.title === "string" && item.title.trim() ? item.title : def.title,
        settings: item.settings && typeof item.settings === "object" ? (item.settings as Record<string, unknown>) : undefined,
      });
    }

    // Empty layout is only accepted if raw explicitly had 0 items; if non-empty
    // raw items all failed validation (corrupt or removed widgets), reset safely.
    if (validItems.length === 0 && record.items.length > 0) {
      return { layout: getDefaultLayout(breakpoint), migrated: false, usedFallback: true };
    }

    const preset =
      record.preset === "minimal" || record.preset === "balanced" || record.preset === "analyst"
        ? record.preset
        : undefined;

    return {
      layout: {
        version: DASHBOARD_SCHEMA_VERSION,
        breakpoint,
        preset,
        items: packGridItems(validItems, breakpoint),
        updatedAt:
          typeof record.updatedAt === "string" ? record.updatedAt : "2026-01-01T00:00:00.000Z",
      },
      migrated: false,
      usedFallback: false,
    };
  }

  // Case 2: Legacy v1 schema (`{ widgets: [...] }`)
  if (Array.isArray(record.widgets)) {
    const spec = GRID_SPECS[breakpoint];
    const seenTypes = new Set<WidgetType>();
    const migratedItems: WidgetInstance[] = [];
    let cursorX = 0;
    let cursorY = 0;
    let rowMaxH = 0;

    for (const entry of record.widgets) {
      if (!entry || typeof entry !== "object") continue;
      const wObj = entry as Record<string, unknown>;
      const rawType = typeof wObj.type === "string" ? wObj.type : "";
      const mappedType = isValidWidgetType(rawType)
        ? rawType
        : (LEGACY_TYPE_MAP[rawType] ?? null);

      if (!mappedType || seenTypes.has(mappedType)) continue;
      seenTypes.add(mappedType);

      const { w, h } = legacySizeToGrid(wObj.size, wObj.height, mappedType, breakpoint);
      if (cursorX + w > spec.cols) {
        cursorX = 0;
        cursorY += Math.max(1, rowMaxH);
        rowMaxH = 0;
      }

      migratedItems.push({
        id: `${mappedType}-1`,
        type: mappedType,
        x: cursorX,
        y: cursorY,
        w,
        h,
        title: WIDGET_REGISTRY[mappedType].title,
        settings:
          wObj.settings && typeof wObj.settings === "object"
            ? (wObj.settings as Record<string, unknown>)
            : undefined,
      });

      cursorX += w;
      rowMaxH = Math.max(rowMaxH, h);
    }

    if (migratedItems.length === 0) {
      return { layout: getDefaultLayout(breakpoint), migrated: true, usedFallback: true };
    }

    return {
      layout: {
        version: DASHBOARD_SCHEMA_VERSION,
        breakpoint,
        items: packGridItems(migratedItems, breakpoint),
        updatedAt: new Date().toISOString(),
      },
      migrated: true,
      usedFallback: false,
    };
  }

  return { layout: getDefaultLayout(breakpoint), migrated: false, usedFallback: true };
}
