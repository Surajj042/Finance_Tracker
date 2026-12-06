import { describe, it, expect, vi, beforeEach } from "vitest";
import "@testing-library/jest-dom/vitest";
import React from "react";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { GlobalSearch } from "./global-search";

const mockQuickSave = vi.fn().mockResolvedValue({ ids: ["tx-cmdk-1"] });
const mockDeleteTx = vi.fn().mockResolvedValue(undefined);
const mockRefresh = vi.fn();

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), refresh: mockRefresh }),
}));

vi.mock("next-themes", () => ({
  useTheme: () => ({ theme: "dark", setTheme: vi.fn() }),
}));

vi.mock("@/components/layout/nav-shell", () => ({
  useNavPlacement: () => ({ navPlacement: "side", setNavPlacement: vi.fn() }),
  useQuickActions: () => ({
    openAddTransaction: vi.fn(),
    openAddGoal: vi.fn(),
    accounts: [{ id: "acc-1", name: "Cash", type: "cash" }],
    categories: [{ id: "cat-food", name: "Food", type: "expense" }],
  }),
}));

vi.mock("@/hooks/use-privacy", () => ({
  usePrivacy: () => ({ isPrivacyMode: false, togglePrivacyMode: vi.fn() }),
}));

vi.mock("@/components/providers/preferences-provider", () => ({
  usePreferences: () => ({ preferences: { currency: "USD" } }),
}));

vi.mock("@/components/presets/presets-context", () => ({
  useNavPresets: () => ({ presets: [], triggerLogPreset: vi.fn() }),
}));

vi.mock("@/app/(workspace)/dashboard/actions", () => ({
  quickSaveTransactions: (...args: unknown[]) => mockQuickSave(...args),
  deleteTransactions: (...args: unknown[]) => mockDeleteTx(...args),
}));

vi.mock("@/app/(workspace)/profile/actions", () => ({
  setNavPlacementAction: vi.fn(),
}));

vi.mock("@/components/ui/dialog", () => ({
  Dialog: ({ open, children }: { open: boolean; children: React.ReactNode }) =>
    open ? <div data-testid="global-search-dialog">{children}</div> : null,
  DialogContent: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
  DialogTitle: ({ children }: { children: React.ReactNode }) => <h2>{children}</h2>,
}));

describe("GlobalSearch Quick Add (Cmd+K)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
  });

  it("parses a natural-language transaction in Cmd+K and saves on Enter", async () => {
    render(<GlobalSearch />);

    fireEvent.click(screen.getAllByRole("button", { name: /Search navigation and actions/i })[0]);
    const input = screen.getByPlaceholderText(/Search sections, actions, or type/i);

    fireEvent.change(input, { target: { value: "coffee 12.50" } });

    expect(screen.getByText(/⚡ Quick add: Coffee/i)).toBeInTheDocument();

    fireEvent.keyDown(input, { key: "Enter" });

    await waitFor(() => expect(mockQuickSave).toHaveBeenCalledTimes(1));
    expect(mockQuickSave).toHaveBeenCalledWith([
      expect.objectContaining({
        amountCents: 1250,
        type: "expense",
        accountId: "acc-1",
        merchant: "Coffee",
        currency: "USD",
      }),
    ]);
    await waitFor(() => expect(mockRefresh).toHaveBeenCalled());
  });
});
