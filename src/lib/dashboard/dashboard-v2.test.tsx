import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import "@testing-library/jest-dom/vitest";
import React from "react";
import { act, fireEvent, render, screen, within } from "@testing-library/react";
import DashboardClient from "@/app/(workspace)/dashboard/dashboard-client";
import { PreferencesProvider } from "@/components/providers/preferences-provider";
import {
  clampSizeForWidget,
  moveWidgetInGrid,
  packGridItems,
  rectsOverlap,
} from "./grid-engine";
import {
  createInitialEditorState,
  layoutEditorReducer,
} from "./layout-reducer";
import { MiniSparkline } from "@/components/dashboard/widget-primitives";
import {
  DASHBOARD_SCHEMA_VERSION,
  getDefaultLayout,
  getPresetLayout,
  parseAndMigrateLayout,
} from "./layout-schema";
import {
  computeSizeTier,
  getQuickSizePresets,
  WIDGET_REGISTRY,
  type WidgetInstance,
} from "./widget-registry";

const mockSaveLayout = vi.fn().mockResolvedValue(undefined);
const mockUpdateGoalProgress = vi.fn().mockResolvedValue(undefined);

vi.mock("@/app/(workspace)/dashboard/layout-actions", () => ({
  saveDashboardLayout: (...args: unknown[]) => mockSaveLayout(...args),
  getDashboardLayout: vi.fn(),
  resetDashboardLayoutAction: vi.fn(),
}));

vi.mock("@/app/(workspace)/dashboard/actions/goal-actions", () => ({
  updateGoalProgress: (...args: unknown[]) => mockUpdateGoalProgress(...args),
  saveGoal: vi.fn(),
  deleteGoal: vi.fn(),
  changeGoalStatus: vi.fn(),
}));

vi.mock("@/components/layout/nav-shell", () => ({
  useNavPlacement: () => ({ navPlacement: "side" }),
  useNavUser: () => null,
  useQuickActions: () => ({ openAddGoal: vi.fn(), openAddTransaction: vi.fn() }),
}));

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), refresh: vi.fn(), replace: vi.fn() }),
  usePathname: () => "/dashboard",
}));

global.ResizeObserver = class {
  observe() {}
  unobserve() {}
  disconnect() {}
};

function assertNoOverlaps(items: WidgetInstance[]) {
  for (let i = 0; i < items.length; i++) {
    for (let j = i + 1; j < items.length; j++) {
      expect(rectsOverlap(items[i], items[j])).toBe(false);
    }
  }
}

describe("Dashboard v2 Grid Engine, Tiers, Migration & Reducer", () => {
  it("packs overlapping cards downward and compacts upward with zero overlaps", () => {
    const raw: WidgetInstance[] = [
      { id: "nw", type: "net-worth", x: 0, y: 0, w: 6, h: 2 },
      { id: "cf", type: "cash-flow", x: 2, y: 0, w: 8, h: 3 },
      { id: "rt", type: "recent-transactions", x: 0, y: 8, w: 4, h: 3 },
    ];

    const packed = packGridItems(raw, "desktop", "cf");
    assertNoOverlaps(packed);

    const cf = packed.find((p) => p.id === "cf")!;
    const nw = packed.find((p) => p.id === "nw")!;
    const rt = packed.find((p) => p.id === "rt")!;
    expect(cf.y).toBe(0);
    expect(nw.y).toBeGreaterThanOrEqual(cf.y + cf.h);
    // Floating gap at y=8 is compacted upward directly below nw/cf
    expect(rt.y).toBeLessThan(8);
  });

  it("clamps widget min and max spans per breakpoint", () => {
    expect(clampSizeForWidget("net-worth", { w: 1, h: 0 }, "desktop")).toEqual({ w: 3, h: 1 });
    expect(clampSizeForWidget("net-worth", { w: 99, h: 99 }, "desktop")).toEqual({ w: 12, h: 5 });
    expect(clampSizeForWidget("net-worth", { w: 5, h: 2 }, "mobile")).toEqual({ w: 2, h: 2 });
    expect(clampSizeForWidget("quick-add", { w: 1, h: 1 }, "tablet")).toEqual({ w: 4, h: 2 });
  });

  it("selects XS, S, M, L, and XL tiers from container pixel width and height", () => {
    const def = WIDGET_REGISTRY["net-worth"];
    expect(computeSizeTier(180, 100, def)).toBe("XS");
    expect(computeSizeTier(320, 200, def)).toBe("S");
    expect(computeSizeTier(420, 290, def)).toBe("M");
    expect(computeSizeTier(600, 400, def)).toBe("L");
    expect(computeSizeTier(860, 420, def)).toBe("XL");

    // Quick-add supports S..XL (no XS) and clampsXS -> S
    const quickDef = WIDGET_REGISTRY["quick-add"];
    expect(computeSizeTier(120, 80, quickDef)).toBe("S");
  });

  it("migrates legacy v1 layouts cleanly, deduplicating merged widgets and stripping filler", () => {
    const legacyV1 = {
      widgets: [
        { id: "b1", type: "kpi-balance", size: "small", title: "Total Balance" },
        { id: "nw1", type: "net-worth", size: "large", title: "Net Worth" },
        { id: "div1", type: "divider", size: "full", title: "Divider" },
        { id: "txt1", type: "text", size: "small", title: "Notes" },
        { id: "cat1", type: "donut-chart", size: "medium", title: "Donut" },
        { id: "cat2", type: "pie-chart", size: "medium", title: "Pie" },
        { id: "rt1", type: "recent-transactions", size: "small", height: 320, title: "Recent" },
      ],
    };

    const res = parseAndMigrateLayout(legacyV1, "desktop");
    expect(res.migrated).toBe(true);
    expect(res.usedFallback).toBe(false);
    expect(res.layout.version).toBe(DASHBOARD_SCHEMA_VERSION);

    const types = res.layout.items.map((i) => i.type);
    expect(types).toEqual(["net-worth", "category-spending", "recent-transactions"]);
    assertNoOverlaps(res.layout.items);
  });

  it("falls back safely to default layout when stored payload is corrupt or contains only removed widgets", () => {
    expect(parseAndMigrateLayout(null, "mobile").usedFallback).toBe(true);
    expect(parseAndMigrateLayout("corrupt-string", "tablet").usedFallback).toBe(true);
    expect(
      parseAndMigrateLayout(
        { version: 2, items: [{ id: "bad", type: "removed-widget", x: 0, y: 0, w: 4, h: 2 }] },
        "desktop"
      ).usedFallback
    ).toBe(true);
    expect(
      parseAndMigrateLayout(
        { widgets: [{ id: "d1", type: "divider", size: "full" }] },
        "desktop"
      ).usedFallback
    ).toBe(true);
  });

  it("isolates mobile, tablet, and desktop mutations and supports undo/redo/presets/reset", () => {
    let state = createInitialEditorState({});
    const initialMobileItems = state.mobile.present.items;

    // Add widget on desktop only
    state = layoutEditorReducer(state, {
      type: "ADD_WIDGET",
      breakpoint: "desktop",
      widgetType: "iou-summary",
      id: "iou-1",
    });
    expect(state.desktop.present.items.some((i) => i.type === "iou-summary")).toBe(true);
    expect(state.mobile.present.items).toBe(initialMobileItems);

    // Resize widget on desktop
    state = layoutEditorReducer(state, {
      type: "RESIZE_WIDGET",
      breakpoint: "desktop",
      id: "iou-1",
      w: 8,
      h: 4,
    });
    expect(state.desktop.present.items.find((i) => i.id === "iou-1")?.w).toBe(8);
    assertNoOverlaps(state.desktop.present.items);

    // Undo resize, then undo add
    state = layoutEditorReducer(state, { type: "UNDO", breakpoint: "desktop" });
    expect(state.desktop.present.items.find((i) => i.id === "iou-1")?.w).toBe(4);
    state = layoutEditorReducer(state, { type: "UNDO", breakpoint: "desktop" });
    expect(state.desktop.present.items.some((i) => i.type === "iou-summary")).toBe(false);

    // Redo add
    state = layoutEditorReducer(state, { type: "REDO", breakpoint: "desktop" });
    expect(state.desktop.present.items.some((i) => i.type === "iou-summary")).toBe(true);

    // Apply minimal preset, then reset to balanced default
    state = layoutEditorReducer(state, {
      type: "APPLY_PRESET",
      breakpoint: "desktop",
      preset: "minimal",
    });
    expect(state.desktop.present.items.length).toBe(4);

    state = layoutEditorReducer(state, { type: "RESET_DEFAULT", breakpoint: "desktop" });
    expect(state.desktop.present.items.length).toBe(getDefaultLayout("desktop").items.length);
  });

  it("swaps card positions horizontally, vertically, and across unequal sizes without pushing cards down", () => {
    const base = getDefaultLayout("desktop").items;

    // 1. Partial edge graze (< 50% overlap: x=1 on 4x2 card) keeps layout calm instead of shoving neighbor down
    const grazed = moveWidgetInGrid(base, "net-worth-default", 1, 0, "desktop");
    expect(grazed.find((i) => i.id === "net-worth-default")).toMatchObject({ x: 0, y: 0 });
    expect(grazed.find((i) => i.id === "safe-to-spend-default")).toMatchObject({ x: 4, y: 0 });

    // 2. Dragging Net Worth (0,0,4,2) onto Safe to Spend (4,0,4,2) replaces positions cleanly
    const swappedH = moveWidgetInGrid(base, "net-worth-default", 4, 0, "desktop");
    assertNoOverlaps(swappedH);
    expect(swappedH.find((i) => i.id === "safe-to-spend-default")).toMatchObject({ x: 0, y: 0, w: 4, h: 2 });
    expect(swappedH.find((i) => i.id === "net-worth-default")).toMatchObject({ x: 4, y: 0, w: 4, h: 2 });
    expect(swappedH.find((i) => i.id === "spending-trend-default")).toMatchObject({ x: 8, y: 0, w: 4, h: 2 });

    // 3. Unequal-width horizontal swap: Cash Flow (0,2,8,3) dragged onto Budget Progress (8,2,4,3)
    const swappedUnequal = moveWidgetInGrid(base, "cash-flow-default", 4, 2, "desktop");
    assertNoOverlaps(swappedUnequal);
    expect(swappedUnequal.find((i) => i.id === "budget-progress-default")).toMatchObject({ x: 0, y: 2, w: 4, h: 3 });
    expect(swappedUnequal.find((i) => i.id === "cash-flow-default")).toMatchObject({ x: 4, y: 2, w: 8, h: 3 });

    // 4. Multi-card upward swap: Cash Flow (0,2,8,3) dragged onto Net Worth + Safe to Spend (0..8, 0..2)
    const swappedGroup = moveWidgetInGrid(base, "cash-flow-default", 0, 0, "desktop");
    assertNoOverlaps(swappedGroup);
    expect(swappedGroup.find((i) => i.id === "cash-flow-default")).toMatchObject({ x: 0, y: 0, w: 8, h: 3 });
    expect(swappedGroup.find((i) => i.id === "net-worth-default")).toMatchObject({ x: 0, y: 3, w: 4, h: 2 });
    expect(swappedGroup.find((i) => i.id === "safe-to-spend-default")).toMatchObject({ x: 4, y: 3, w: 4, h: 2 });
    // Lower rows remain completely unshifted at y=5
    expect(swappedGroup.find((i) => i.id === "category-spending-default")?.y).toBe(5);

    // 5. Downward vertical swap on mobile: Net Worth (0,0,2,2) dragged onto Cash Flow (0,4,2,3)
    const mobileBase = getDefaultLayout("mobile").items;
    const swappedDown = moveWidgetInGrid(mobileBase, "net-worth-default", 0, 4, "mobile");
    assertNoOverlaps(swappedDown);
    expect(swappedDown.find((i) => i.id === "cash-flow-default")).toMatchObject({ x: 0, y: 0, w: 2, h: 3 });
    expect(swappedDown.find((i) => i.id === "net-worth-default")).toMatchObject({ x: 0, y: 5, w: 2, h: 2 });
  });

  it("computes bounded S/M/L quick-size presets and persists per-widget focus settings", () => {
    const desktopPresets = getQuickSizePresets("net-worth", "desktop");
    expect(desktopPresets).toEqual([
      { label: "S", w: 3, h: 2 },
      { label: "M", w: 4, h: 2 },
      { label: "L", w: 6, h: 3 },
    ]);

    const mobileQuickAdd = getQuickSizePresets("quick-add", "mobile");
    expect(mobileQuickAdd).toEqual([
      { label: "S", w: 2, h: 2 },
      { label: "M", w: 2, h: 3 },
      { label: "L", w: 2, h: 4 },
    ]);

    let state = createInitialEditorState({});
    state = layoutEditorReducer(state, {
      type: "UPDATE_WIDGET_SETTINGS",
      breakpoint: "desktop",
      id: "category-spending-default",
      settings: { chartType: "bar" },
    });

    const updated = state.desktop.present.items.find((i) => i.id === "category-spending-default");
    expect(updated?.settings).toEqual({ chartType: "bar" });

    // Round-trip through parseAndMigrateLayout preserves settings
    const roundTrip = parseAndMigrateLayout(state.desktop.present, "desktop");
    expect(
      roundTrip.layout.items.find((i) => i.id === "category-spending-default")?.settings
    ).toEqual({ chartType: "bar" });
  });
});

describe("DashboardClient Critical Interactions & Extreme Edge Cases", () => {
  beforeEach(() => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    localStorage.clear();
    mockSaveLayout.mockClear();
    mockUpdateGoalProgress.mockClear();
    Object.defineProperty(window, "innerWidth", { writable: true, configurable: true, value: 1280 });
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("does not save while editing, reverts on Cancel, and persists only when clicking Done", async () => {
    render(
      <PreferencesProvider initialPreferences={{ currency: "NPR", numberFormatting: "indian" }}>
        <DashboardClient
          user={{ id: "user-1", email: "test@example.com" }}
          initialBreakpoint="desktop"
          accounts={[
            {
              id: "acc-huge",
              name: "Himalayan Bank Ultra Long Corporate Treasury Account Name",
              type: "checking",
              balance: 9999999999, // Rs. 9,99,99,999.99
              isArchived: false,
            },
            {
              id: "acc-neg",
              name: "Platinum Credit Card",
              type: "credit",
              balance: 2500000,
              creditLimit: 5000000,
              isArchived: false,
            },
          ]}
          categories={[
            { id: "c1", name: "International Enterprise Cloud Infrastructure & Subscriptions", type: "expense", color: "#5B8CFF" },
          ]}
          transactions={[
            {
              id: "t1",
              accountId: "acc-huge",
              categoryId: "c1",
              amount: -450000,
              type: "expense",
              merchant: "Extremely Long Merchant Name Pvt. Ltd. Kathmandu Branch #42",
              date: "2026-12-01T10:00:00Z",
            },
          ]}
        />
      </PreferencesProvider>
    );

    // Extreme Indian-formatted amount renders cleanly (9,99,99,999.99 - 25,000.00 = 9,99,74,999.99)
    expect(screen.getAllByText("Rs. 9,99,74,999.99").length).toBeGreaterThan(0);
    expect(screen.getAllByText("Rs. 9,99,99,999.99").length).toBeGreaterThan(0);

    // Outside edit mode, resize handles do not exist
    expect(screen.queryByRole("button", { name: /Resize Net Worth widget/i })).not.toBeInTheDocument();

    // Toggle Edit Mode on
    fireEvent.click(screen.getByRole("button", { name: /Edit dashboard/i }));
    expect(screen.getByRole("region", { name: /Dashboard customization toolbar/i })).toBeInTheDocument();

    // Keyboard arrow-key resize on Net Worth (4x2 -> 5x2)
    const resizeBtn = screen.getByRole("button", { name: /Resize Net Worth widget/i });
    fireEvent.keyDown(resizeBtn, { key: "ArrowRight" });
    expect(screen.getByText(/Net Worth resized to 5 columns by 2 rows/i)).toBeInTheDocument();

    // Keyboard move on Net Worth grip handle
    const moveBtn = screen.getByRole("button", { name: /^Move Net Worth widget/i });
    fireEvent.keyDown(moveBtn, { key: "ArrowRight" });
    expect(screen.getByText(/Moved Net Worth to column/i)).toBeInTheDocument();

    // Remove Net Worth widget, then Undo
    fireEvent.click(screen.getByRole("button", { name: /Remove Net Worth widget/i }));
    expect(screen.queryByRole("button", { name: /Remove Net Worth widget/i })).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /Undo layout change/i }));
    expect(screen.getByRole("button", { name: /Remove Net Worth widget/i })).toBeInTheDocument();

    // Add Widget via drawer
    fireEvent.click(screen.getByRole("button", { name: /Add Widget/i }));
    fireEvent.click(screen.getByRole("button", { name: /Add IOU & Lending/i }));
    expect(screen.getByRole("button", { name: /Remove IOU & Lending widget/i })).toBeInTheDocument();

    // Advance timers — nothing is auto-saved while still in Edit Mode
    await act(async () => {
      vi.advanceTimersByTime(5000);
    });
    expect(mockSaveLayout).not.toHaveBeenCalled();

    // Clicking Cancel discards unsaved edits (IOU & Lending disappears) without saving
    fireEvent.click(screen.getByRole("button", { name: /Cancel editing dashboard/i }));
    expect(screen.queryByRole("region", { name: /Dashboard customization toolbar/i })).not.toBeInTheDocument();
    expect(mockSaveLayout).not.toHaveBeenCalled();

    // Re-enter Edit Mode: verify IOU & Lending was reverted
    fireEvent.click(screen.getByRole("button", { name: /Edit dashboard/i }));
    expect(screen.queryByRole("button", { name: /Remove IOU & Lending widget/i })).not.toBeInTheDocument();

    // Add IOU & Lending, reset, then add IOU & Lending again and click Done to persist
    fireEvent.click(screen.getByRole("button", { name: /Add Widget/i }));
    fireEvent.click(screen.getByRole("button", { name: /Add IOU & Lending/i }));
    fireEvent.click(screen.getByRole("button", { name: /Reset layout to default/i }));
    fireEvent.click(screen.getByRole("button", { name: "Reset Layout" }));
    expect(screen.queryByRole("button", { name: /Remove IOU & Lending widget/i })).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /Add Widget/i }));
    fireEvent.click(screen.getByRole("button", { name: /Add IOU & Lending/i }));
    expect(mockSaveLayout).not.toHaveBeenCalled();

    // Clicking Done persists the layout once and exits Edit Mode
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: /Done editing dashboard/i }));
    });
    expect(mockSaveLayout).toHaveBeenCalledTimes(1);
    expect(mockSaveLayout).toHaveBeenCalledWith(
      expect.objectContaining({
        version: 2,
        breakpoint: "desktop",
        items: expect.arrayContaining([expect.objectContaining({ type: "iou-summary" })]),
      }),
      "desktop"
    );
    expect(screen.queryByRole("region", { name: /Dashboard customization toolbar/i })).not.toBeInTheDocument();
  }, 45000);

  it("supports S/M/L quick-size pills, inline widget settings, beforeunload guard, account filter, and folded banners", async () => {
    render(
      <PreferencesProvider initialPreferences={{ currency: "NPR", numberFormatting: "indian" }}>
        <DashboardClient
          user={{ id: "user-1", email: "test@example.com" }}
          initialBreakpoint="desktop"
          accounts={[
            { id: "acc-1", name: "Checking Account", type: "checking", balance: 500000, isArchived: false },
            { id: "acc-2", name: "Credit Card", type: "credit", balance: 100000, isArchived: false },
          ]}
          categories={[{ id: "c1", name: "Dining", type: "expense", color: "#5B8CFF" }]}
          transactions={[
            {
              id: "t1",
              accountId: "acc-1",
              categoryId: "c1",
              amount: -25000,
              type: "expense",
              merchant: "Cafe",
              date: "2026-12-01T10:00:00Z",
            },
          ]}
          anomalies={[
            {
              id: "anom-1",
              transactionId: "t1",
              anomalyType: "amount_outlier",
              severity: "high",
              amount: 25000,
              merchant: "Cafe",
              categoryName: "Dining",
              explanation: "Higher than typical Cafe spend",
              createdAt: "2026-12-01T10:00:00Z",
            },
          ]}
        />
      </PreferencesProvider>
    );

    // 1. Fixed top banner ("Unusual Activity Alerts") is no longer rendered above the grid
    expect(screen.queryByText("Unusual Activity Alerts")).not.toBeInTheDocument();

    // 2. Live Account Scope filter is available in the header outside Edit Mode
    expect(screen.getByRole("combobox", { name: /Account scope filter/i })).toBeInTheDocument();

    // 3. Enter Edit Mode
    fireEvent.click(screen.getByRole("button", { name: /Edit dashboard/i }));

    // 4. One-tap S/M/L quick-size preset pill resizes Net Worth to L (6x3)
    fireEvent.click(screen.getByRole("button", { name: /Set Net Worth to L size \(6 by 3\)/i }));
    expect(screen.getByText(/Net Worth resized to 6 columns by 3 rows/i)).toBeInTheDocument();

    // 5. Inline per-widget focus setting switches Spending by Category to Bar mode
    fireEvent.click(screen.getByRole("button", { name: /Configure Spending by Category widget/i }));
    fireEvent.click(screen.getByRole("button", { name: /^bar$/i }));

    // 6. Unsaved-changes tab guard cancels beforeunload while dirty in Edit Mode
    const unloadEvt = new Event("beforeunload", { cancelable: true });
    window.dispatchEvent(unloadEvt);
    expect(unloadEvt.defaultPrevented).toBe(true);

    // 7. Clicking Done saves the modified desktop layout
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: /Done editing dashboard/i }));
    });
    expect(mockSaveLayout).toHaveBeenCalledTimes(1);
    expect(mockSaveLayout).toHaveBeenCalledWith(
      expect.objectContaining({
        breakpoint: "desktop",
        items: expect.arrayContaining([
          expect.objectContaining({ type: "category-spending", settings: { chartType: "bar" } }),
          expect.objectContaining({ type: "net-worth", w: 6, h: 3 }),
        ]),
      }),
      "desktop"
    );

    // After Done, beforeunload no longer blocks navigation
    const cleanUnloadEvt = new Event("beforeunload", { cancelable: true });
    window.dispatchEvent(cleanUnloadEvt);
    expect(cleanUnloadEvt.defaultPrevented).toBe(false);
  }, 15000);

  it("cross-filters by category and account, opens edit sheet on transaction click, tops up goals inline, and switches M-tier cashflow timeframe", async () => {
    const { container } = render(
      <PreferencesProvider initialPreferences={{ currency: "NPR", numberFormatting: "indian" }}>
        <DashboardClient
          user={{ id: "user-1", email: "test@example.com" }}
          initialBreakpoint="desktop"
          accounts={[
            { id: "acc-1", name: "Main Checking", type: "checking", balance: 500000, isArchived: false },
            { id: "acc-2", name: "Savings Reserve", type: "savings", balance: 300000, isArchived: false },
          ]}
          categories={[
            { id: "c1", name: "Dining", type: "expense", color: "#5B8CFF" },
            { id: "c2", name: "Groceries", type: "expense", color: "#34D399" },
          ]}
          transactions={[
            {
              id: "t1",
              accountId: "acc-1",
              categoryId: "c1",
              amount: -25000,
              type: "expense",
              merchant: "Cafe Himalaya",
              date: "2026-12-02T10:00:00Z",
            },
            {
              id: "t2",
              accountId: "acc-2",
              categoryId: "c2",
              amount: -40000,
              type: "expense",
              merchant: "Fresh Market",
              date: "2026-12-01T10:00:00Z",
            },
          ]}
          goals={[
            {
              id: "g1",
              name: "Emergency Fund",
              currentAmount: 100000,
              targetAmount: 500000,
              status: "active",
            },
          ]}
        />
      </PreferencesProvider>
    );

    const categoryCard = container.querySelector('[data-widget-type="category-spending"]') as HTMLElement;
    const recentTxCard = container.querySelector('[data-widget-type="recent-transactions"]') as HTMLElement;
    const accountsCard = container.querySelector('[data-widget-type="accounts-overview"]') as HTMLElement;

    // 1. Both merchants render initially
    expect(within(recentTxCard).getByText("Cafe Himalaya")).toBeInTheDocument();
    expect(within(recentTxCard).getByText("Fresh Market")).toBeInTheDocument();

    // 2. Clicking Dining in Spending by Category filters Recent Transactions and shows active filter bar
    fireEvent.click(within(categoryCard).getByRole("button", { name: /Dining/i }));
    expect(screen.getByRole("region", { name: /Active dashboard filters/i })).toBeInTheDocument();
    expect(within(recentTxCard).getByText("Cafe Himalaya")).toBeInTheDocument();
    expect(within(recentTxCard).queryByText("Fresh Market")).not.toBeInTheDocument();

    // Clear filters restores Fresh Market
    fireEvent.click(screen.getByRole("button", { name: /Clear filters/i }));
    expect(within(recentTxCard).getByText("Fresh Market")).toBeInTheDocument();

    // 3. Clicking Main Checking in Accounts Overview scopes Net Worth to that account
    fireEvent.click(within(accountsCard).getByRole("button", { name: /Main Checking/i }));
    expect(screen.getByRole("region", { name: /Active dashboard filters/i })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Remove Main Checking account filter/i })).toBeInTheDocument();
    expect(within(recentTxCard).queryByText("Fresh Market")).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /Clear filters/i }));

    // 4. Clicking a transaction opens TransactionFormSheet ("Edit Transaction") inline
    fireEvent.click(within(recentTxCard).getByRole("button", { name: /Cafe Himalaya/i }));
    expect(screen.getByText("Edit Transaction")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /^Cancel$/i }));

    // 5. Clicking + Top up on a goal opens inline form and submits via updateGoalProgress
    fireEvent.click(screen.getByRole("button", { name: /Top up Emergency Fund/i }));
    const amountInput = screen.getByLabelText(/Contribution amount for Emergency Fund/i);
    fireEvent.change(amountInput, { target: { value: "500" } });
    await act(async () => {
      fireEvent.submit(amountInput.closest("form")!);
    });
    expect(mockUpdateGoalProgress).toHaveBeenCalledTimes(1);

    // 6. Cash Flow timeframe switcher (1M / 6M / 1Y) works at default M/L tier
    const tfGroup = screen.getByRole("group", { name: /Cash flow timeframe/i });
    const btn1M = Array.from(tfGroup.querySelectorAll("button")).find((b) => b.textContent === "1M");
    expect(btn1M).toBeTruthy();
    fireEvent.click(btn1M!);
  }, 15000);

  it("supports inline breakdown flips, prior toggles, cycle stepping, period jump, and sparkline scrubbing across all 4 top KPI cards", () => {
    // 1. MiniSparkline pointer scrub & leave
    const onHover = vi.fn();
    render(
      <PreferencesProvider initialPreferences={{ currency: "NPR", numberFormatting: "indian" }}>
        <MiniSparkline values={[10, 20, 40, 80]} onHoverIndex={onHover} ariaLabel="Test sparkline" />
      </PreferencesProvider>
    );
    const spark = screen.getByRole("img", { name: "Test sparkline" });
    spark.getBoundingClientRect = () => ({ left: 0, width: 100, top: 0, height: 28, right: 100, bottom: 28, x: 0, y: 0, toJSON: () => ({}) });
    fireEvent.pointerMove(spark, { clientX: 67 });
    expect(onHover).toHaveBeenCalledWith(2);
    fireEvent.pointerLeave(spark);
    expect(onHover).toHaveBeenLastCalledWith(null);

    // 2. Render Analyst top row (Net Worth, Safe to Spend, Spending Trend, Cycle Recap all in S tier)
    const analystDesktop = getPresetLayout("analyst", "desktop");
    const { container } = render(
      <PreferencesProvider initialPreferences={{ currency: "NPR", numberFormatting: "indian" }}>
        <DashboardClient
          user={{ id: "user-1", email: "test@example.com" }}
          initialBreakpoint="desktop"
          initialLayouts={{ desktop: analystDesktop }}
          accounts={[
            { id: "acc-1", name: "Main Checking", type: "checking", balance: 190816, isArchived: false },
          ]}
          categories={[
            { id: "c1", name: "Food", type: "expense", color: "#5B8CFF" },
          ]}
          budgets={[
            { id: "b1", userId: "user-1", categoryId: "c1", amount: 500000, period: "monthly", createdAt: "2026-01-01T00:00:00Z" },
          ]}
          transactions={[
            {
              id: "t-curr",
              accountId: "acc-1",
              categoryId: "c1",
              amount: -120000,
              type: "expense",
              merchant: "Cafe",
              date: "2026-12-03T10:00:00Z",
            },
            {
              id: "t-prev-inc",
              accountId: "acc-1",
              amount: 15000,
              type: "income",
              merchant: "Refund",
              date: "2026-11-15T10:00:00Z",
            },
            {
              id: "t-prev-exp",
              accountId: "acc-1",
              categoryId: "c1",
              amount: -1009345,
              type: "expense",
              merchant: "Electronics",
              date: "2026-11-02T10:00:00Z",
            },
            {
              id: "t-oct",
              accountId: "acc-1",
              categoryId: "c1",
              amount: -200000,
              type: "expense",
              merchant: "Flight",
              date: "2026-10-12T10:00:00Z",
            },
          ]}
        />
      </PreferencesProvider>
    );

    const netWorthCard = container.querySelector('[data-widget-type="net-worth"]') as HTMLElement;
    const safeCard = container.querySelector('[data-widget-type="safe-to-spend"]') as HTMLElement;
    const trendCard = container.querySelector('[data-widget-type="spending-trend"]') as HTMLElement;
    const recapCard = container.querySelector('[data-widget-type="monthly-recap"]') as HTMLElement;

    // Net Worth S-tier flips to breakdown and back
    fireEvent.click(within(netWorthCard).getByRole("button", { name: /Show Net Worth breakdown/i }));
    expect(within(netWorthCard).getByText("Assets")).toBeInTheDocument();
    expect(within(netWorthCard).getByText("Main Checking")).toBeInTheDocument();
    fireEvent.click(within(netWorthCard).getByRole("button", { name: /Show Net Worth trend/i }));
    expect(within(netWorthCard).getByRole("button", { name: /Show Net Worth breakdown/i })).toBeInTheDocument();

    // Safe to Spend S-tier flips to formula breakdown and back
    fireEvent.click(within(safeCard).getByRole("button", { name: /Toggle Safe to Spend breakdown/i }));
    expect(within(safeCard).getByText("Cycle budget")).toBeInTheDocument();
    expect(within(safeCard).getByText("Spent")).toBeInTheDocument();
    fireEvent.click(within(safeCard).getByRole("button", { name: /Back to Safe to Spend summary/i }));
    expect(within(safeCard).getByRole("button", { name: /Toggle Safe to Spend breakdown/i })).toBeInTheDocument();

    // Spending Trend S-tier switches to Prior period and back
    fireEvent.click(within(trendCard).getByRole("button", { name: /Switch between this period and prior period/i }));
    expect(within(trendCard).getByText(/Prior period/i)).toBeInTheDocument();
    fireEvent.click(within(trendCard).getByRole("button", { name: /Switch between this period and prior period/i }));
    expect(within(trendCard).getByText(/vs same day last period/i)).toBeInTheDocument();

    // Cycle Recap S-tier avoids unreadable -6629% label, flips breakdown, steps back to October, and jumps dashboard period
    expect(within(recapCard).getByText("Deficit cycle")).toBeInTheDocument();
    fireEvent.click(within(recapCard).getByRole("button", { name: /Toggle Cycle Recap breakdown/i }));
    expect(within(recapCard).getByText("Income")).toBeInTheDocument();
    expect(within(recapCard).getByText("Spent")).toBeInTheDocument();
    fireEvent.click(within(recapCard).getByRole("button", { name: /Back to Cycle Recap summary/i }));

    fireEvent.click(within(recapCard).getByRole("button", { name: /Previous recap cycle/i }));
    expect(within(recapCard).getByText(/October 2026/i)).toBeInTheDocument();
    fireEvent.click(within(recapCard).getByRole("button", { name: /View October 2026 on dashboard/i }));
    expect(screen.getByRole("button", { name: /Select budget cycle: October 2026/i })).toBeInTheDocument();
  }, 15000);

  it("expands '+N more' categories inline inside the card and toggles back with Show fewer", () => {
    const categories = Array.from({ length: 8 }, (_, idx) => ({
      id: `cat-${idx + 1}`,
      name: `Category ${idx + 1}`,
      type: "expense",
      color: "#5B8CFF",
    }));
    const transactions = categories.map((cat, idx) => ({
      id: `tx-${idx + 1}`,
      accountId: "acc-1",
      categoryId: cat.id,
      amount: -(90000 - idx * 10000),
      type: "expense",
      merchant: `Merchant ${idx + 1}`,
      date: "2026-12-03T10:00:00Z",
    }));

    const { container } = render(
      <PreferencesProvider initialPreferences={{ currency: "NPR", numberFormatting: "indian" }}>
        <DashboardClient
          user={{ id: "user-1", email: "test@example.com" }}
          initialBreakpoint="desktop"
          accounts={[{ id: "acc-1", name: "Main Checking", type: "checking", balance: 500000, isArchived: false }]}
          categories={categories}
          transactions={transactions}
        />
      </PreferencesProvider>
    );

    const categoryCard = container.querySelector('[data-widget-type="category-spending"]') as HTMLElement;
    expect(within(categoryCard).queryByText("Category 8")).not.toBeInTheDocument();

    const expandBtn = within(categoryCard).getByRole("button", { name: /\+\d+ more categories/i });
    fireEvent.click(expandBtn);

    expect(within(categoryCard).getByText("Category 8")).toBeInTheDocument();
    const collapseBtn = within(categoryCard).getByRole("button", { name: /Show fewer/i });
    fireEvent.click(collapseBtn);

    expect(within(categoryCard).queryByText("Category 8")).not.toBeInTheDocument();
    expect(within(categoryCard).getByRole("button", { name: /\+\d+ more categories/i })).toBeInTheDocument();
  }, 15000);
});
