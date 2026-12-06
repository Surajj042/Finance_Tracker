import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import "@testing-library/jest-dom/vitest";
import React from "react";
import { render, screen, fireEvent, waitFor, act } from "@testing-library/react";
import { PresetsProvider } from "./presets-context";
import { PresetStrip } from "./preset-strip";
import { ManagePresetsClient } from "./manage-presets-client";
import { TransactionTable } from "@/components/transactions/transaction-table";
import { buildSearchItems } from "@/components/layout/global-search-registry";
import type { PresetItem } from "@/lib/presets";

const mockRefresh = vi.fn();
const mockLogPreset = vi.fn();
const mockUndoPresetLog = vi.fn();
const mockSavePreset = vi.fn();
const mockReorderPresets = vi.fn();
const mockDeletePreset = vi.fn();
const mockDismissSuggestion = vi.fn();
const mockToastSuccess = vi.fn();
const mockToastError = vi.fn();
let mockPrivacyMode = false;

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), refresh: mockRefresh }),
  usePathname: () => "/dashboard",
}));

vi.mock("next/image", () => ({
  default: (props: React.ImgHTMLAttributes<HTMLImageElement>) => <img {...props} alt={props.alt || ""} />,
}));

vi.mock("@/components/providers/preferences-provider", () => ({
  usePreferences: () => ({
    preferences: { currency: "NPR", numberFormatting: "comma", decimalPrecision: 2 },
    isPrivacyMode: mockPrivacyMode,
    privacySettings: { peekOnHold: false, privacyMask: mockPrivacyMode },
  }),
}));

vi.mock("@/components/layout/nav-shell", () => ({
  useNavPlacement: () => ({ navPlacement: "side" }),
  useNavUser: () => null,
  useQuickActions: () => ({ openAddTransaction: vi.fn(), openAddGoal: vi.fn() }),
}));

vi.mock("@/components/layout/top-nav", () => ({ TopNav: () => <div /> }));
vi.mock("@/components/layout/global-search", () => ({ GlobalSearch: () => <div /> }));
vi.mock("@/components/layout/privacy-toggle", () => ({ PrivacyToggle: () => <div /> }));
vi.mock("@/components/notifications/NotificationDropdown", () => ({ NotificationDropdown: () => <div /> }));
vi.mock("@/components/layout/ProfileDropdown", () => ({ ProfileDropdown: () => <div /> }));

vi.mock("@/app/(workspace)/dashboard/actions", () => ({
  logPresetAction: (...args: unknown[]) => mockLogPreset(...args),
  undoPresetLogAction: (...args: unknown[]) => mockUndoPresetLog(...args),
  savePresetAction: (...args: unknown[]) => mockSavePreset(...args),
  reorderPresetsAction: (...args: unknown[]) => mockReorderPresets(...args),
  deletePresetAction: (...args: unknown[]) => mockDeletePreset(...args),
  dismissPresetSuggestionAction: (...args: unknown[]) => mockDismissSuggestion(...args),
}));

vi.mock("sonner", () => ({
  toast: {
    success: (...args: unknown[]) => mockToastSuccess(...args),
    error: (...args: unknown[]) => mockToastError(...args),
    info: vi.fn(),
  },
}));

const ACCOUNTS = [{ id: "acc-cash", name: "Cash", type: "cash" }];
const CATEGORIES = [
  { id: "cat-coffee", name: "Dining & Drinks", type: "expense", color: "#F59E0B", icon: "Coffee" },
  { id: "cat-bus", name: "Transportation", type: "expense", color: "#3B82F6", icon: "Car" },
];

const makePreset = (idx: number, overrides: Partial<PresetItem> = {}): PresetItem => ({
  id: `00000000-0000-0000-0000-00000000000${idx}`,
  label: `Preset ${idx}`,
  amountMinor: 12000,
  currency: "NPR",
  type: "expense",
  categoryId: CATEGORIES[0].id,
  accountId: ACCOUNTS[0].id,
  merchant: `Preset ${idx}`,
  notes: null,
  tags: [],
  icon: "☕",
  color: "#F59E0B",
  sortOrder: idx - 1,
  pinned: true,
  useCount: 0,
  todayCount: 0,
  lastUsedAt: null,
  account: { id: ACCOUNTS[0].id, name: "Cash", type: "cash" },
  category: CATEGORIES[0],
  ...overrides,
});

describe("One-Tap Presets UI", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockPrivacyMode = false;
    localStorage.clear();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("renders 'Pin your first preset' empty state with example row", () => {
    render(
      <PresetsProvider initialPresets={[]}>
        <PresetStrip accounts={ACCOUNTS} categories={CATEGORIES} transactions={[]} />
      </PresetsProvider>
    );

    expect(screen.getByTestId("preset-empty-state")).toBeInTheDocument();
    expect(screen.getByText(/Pin your first preset/i)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Use Example/i })).toBeInTheDocument();
  });

  it("logs in one tap, enforces 1.5s cooldown, shows x1 today badge, and Undo restores exact state", async () => {
    vi.useFakeTimers();
    const coffee = makePreset(1, { label: "Coffee", amountMinor: 12000, useCount: 2, todayCount: 0 });
    const updatedCoffee: PresetItem = {
      ...coffee,
      useCount: 3,
      todayCount: 1,
      lastUsedAt: "2026-11-26T18:00:00",
    };

    mockLogPreset.mockResolvedValue({
      transaction: { id: "tx-created-1" },
      preset: updatedCoffee,
      previousUseCount: 2,
      previousLastUsedAt: null,
    });
    mockUndoPresetLog.mockResolvedValue(coffee);

    render(
      <PresetsProvider initialPresets={[coffee]}>
        <PresetStrip accounts={ACCOUNTS} categories={CATEGORIES} transactions={[]} />
      </PresetsProvider>
    );

    const tile = screen.getByTestId(`preset-tile-${coffee.id}`);
    await act(async () => {
      fireEvent.click(tile);
      await Promise.resolve();
    });

    expect(mockLogPreset).toHaveBeenCalledTimes(1);
    expect(screen.getByText("Logged")).toBeInTheDocument();
    expect(screen.getByTestId(`preset-today-badge-${coffee.id}`)).toHaveTextContent("x1 today");

    // Second tap within 1.5s cooldown is ignored (prevents double-logging)
    await act(async () => {
      fireEvent.click(tile);
    });
    expect(mockLogPreset).toHaveBeenCalledTimes(1);

    // Undo toast invoked -> restores original count & removes badge
    expect(mockToastSuccess).toHaveBeenCalledTimes(1);
    const toastOpts = mockToastSuccess.mock.calls[0][1];
    expect(toastOpts.description).toContain("120.00");

    await act(async () => {
      await toastOpts.action.onClick();
    });
    expect(mockUndoPresetLog).toHaveBeenCalledWith(coffee.id, "tx-created-1", 2, null);
    expect(screen.queryByTestId(`preset-today-badge-${coffee.id}`)).not.toBeInTheDocument();

    // Advance past 1.5s cooldown -> green Logged clears
    act(() => {
      vi.advanceTimersByTime(1600);
    });
    expect(screen.getByText("Coffee")).toBeInTheDocument();
  });

  it("masks preset amount when Privacy Mode is ON", () => {
    mockPrivacyMode = true;
    const coffee = makePreset(1, { label: "Coffee", amountMinor: 12000 });
    render(
      <PresetsProvider initialPresets={[coffee]}>
        <PresetStrip accounts={ACCOUNTS} categories={CATEGORIES} transactions={[]} />
      </PresetsProvider>
    );

    const tile = screen.getByTestId(`preset-tile-${coffee.id}`);
    expect(tile).toHaveTextContent("••••");
    expect(tile.textContent).not.toContain("120");
  });

  it("surfaces dismissible suggestion banner when >=4 recurring transactions exist", async () => {
    const recentTx = Array.from({ length: 4 }, () => ({
      merchant: "Morning Coffee",
      amount: -12000,
      type: "expense",
      date: new Date().toISOString(),
      categoryId: CATEGORIES[0].id,
      category: CATEGORIES[0],
      accountId: ACCOUNTS[0].id,
      account: ACCOUNTS[0],
      transferGroupId: null,
    }));

    mockDismissSuggestion.mockResolvedValue(undefined);

    render(
      <PresetsProvider initialPresets={[]}>
        <PresetStrip accounts={ACCOUNTS} categories={CATEGORIES} transactions={recentTx} />
      </PresetsProvider>
    );

    const banner = screen.getByTestId("preset-suggestion-banner");
    expect(banner).toHaveTextContent("Morning Coffee");
    expect(banner).toHaveTextContent("4x");

    fireEvent.click(screen.getByRole("button", { name: /Dismiss preset suggestion/i }));
    await waitFor(() =>
      expect(screen.queryByTestId("preset-suggestion-banner")).not.toBeInTheDocument()
    );
  });

  it("enforces max 5 pinned presets and supports keyboard Up/Down reordering on Manage Presets", async () => {
    const fivePinned = [1, 2, 3, 4, 5].map((n) => makePreset(n, { label: `Pinned ${n}` }));
    const sixthUnpinned = makePreset(6, { label: "Extra 6", pinned: false, sortOrder: 5 });

    mockReorderPresets.mockResolvedValue([fivePinned[1], fivePinned[0], ...fivePinned.slice(2), sixthUnpinned]);

    render(
      <PresetsProvider initialPresets={[...fivePinned, sixthUnpinned]}>
        <ManagePresetsClient
          initialPresets={[...fivePinned, sixthUnpinned]}
          accounts={ACCOUNTS}
          categories={CATEGORIES}
        />
      </PresetsProvider>
    );

    // Try pinning the 6th when 5 are pinned -> blocked with friendly toast
    fireEvent.click(screen.getByRole("button", { name: "Pin Extra 6" }));
    expect(mockToastError).toHaveBeenCalledWith(expect.stringMatching(/up to 5/i));
    expect(mockSavePreset).not.toHaveBeenCalled();

    // Move Pinned 1 down via keyboard-accessible Down arrow
    fireEvent.click(screen.getByRole("button", { name: "Move Pinned 1 down" }));
    await waitFor(() => expect(mockReorderPresets).toHaveBeenCalledTimes(1));
    expect(mockReorderPresets.mock.calls[0][0].slice(0, 2)).toEqual([
      fivePinned[1].id,
      fivePinned[0].id,
    ]);
  });

  it("adds 'Log: <preset>' items to the command palette registry", () => {
    const onLogPreset = vi.fn();
    const coffee = makePreset(1, { label: "Coffee" });
    const items = buildSearchItems({
      theme: "dark",
      setTheme: vi.fn(),
      navPlacement: "side",
      setNavPlacement: vi.fn(),
      openAddTransaction: vi.fn(),
      openAddGoal: vi.fn(),
      presets: [coffee],
      onLogPreset,
      handleClose: vi.fn(),
      router: { push: vi.fn(), refresh: vi.fn() },
    });

    const logItem = items.find((i) => i.title === "Log: Coffee");
    expect(logItem).toBeDefined();
    logItem?.action?.();
    expect(onLogPreset).toHaveBeenCalledWith(coffee);
  });

  it("supports 'Make preset from this transaction' from TransactionTable row menu without editing row", async () => {
    const onSelect = vi.fn();
    const onMakePreset = vi.fn();
    const tx = {
      id: "tx-99",
      merchant: "Parking Lot",
      categoryId: CATEGORIES[1].id,
      category: "Transportation",
      account: "Cash",
      accountId: ACCOUNTS[0].id,
      amount: -50,
      type: "expense",
      date: "Nov 26, 2026",
      time: "10:00 AM",
      isIncome: false,
      isTransfer: false,
    };

    render(
      <TransactionTable
        transactions={[tx]}
        categories={CATEGORIES}
        searchQuery=""
        onSelectTransaction={onSelect}
        onMakePreset={onMakePreset}
      />
    );

    const actionBtn = screen.getAllByRole("button", { name: /Actions for Parking Lot/i })[0];
    fireEvent.click(actionBtn);
    const makeBtn = await screen.findByText(/Make preset from this transaction/i);
    fireEvent.click(makeBtn);

    expect(onMakePreset).toHaveBeenCalledWith(tx);
    expect(onSelect).not.toHaveBeenCalled();
  });
});
