import { describe, expect, it, vi, beforeEach } from "vitest";
import React from "react";
import { render, screen } from "@testing-library/react";
import { PreferencesProvider } from "@/components/providers/preferences-provider";

const mockGetDashboardData = vi.fn();
const mockApiGet = vi.fn();
const mockApiPost = vi.fn();
const mockGetAnomalies = vi.fn();

vi.mock("next/navigation", () => ({
  redirect: vi.fn((url: string) => {
    throw new Error(`NEXT_REDIRECT:${url}`);
  }),
  useRouter: () => ({ push: vi.fn(), refresh: vi.fn(), replace: vi.fn() }),
  useSearchParams: () => new URLSearchParams(),
  usePathname: () => "/dashboard",
}));

vi.mock("next/image", () => ({
  default: ({ fill: _f, priority: _p, ...rest }: Record<string, unknown>) =>
    React.createElement("img", rest),
}));

vi.mock("@/utils/supabase/server", () => ({
  getCurrentUser: vi.fn(async () => ({ id: "user-1", email: "user@example.com" })),
}));

vi.mock("@/lib/api/server", () => ({
  apiGet: (...args: unknown[]) => mockApiGet(...args),
  apiPost: (...args: unknown[]) => mockApiPost(...args),
  getDashboardData: (...args: unknown[]) => mockGetDashboardData(...args),
  getDashboardDevice: vi.fn(async () => "desktop"),
}));

vi.mock("@/app/(workspace)/dashboard/actions/ai-actions", () => ({
  getAnomalies: (...args: unknown[]) => mockGetAnomalies(...args),
}));

vi.mock("@/components/layout/nav-shell", () => ({
  useNavPlacement: () => ({ navPlacement: "sidebar", setNavPlacement: vi.fn() }),
  useNavUser: () => ({ id: "user-1", email: "user@example.com", name: "Audit User" }),
  useQuickActions: () => ({ openQuickAdd: vi.fn(), openScanReceipt: vi.fn() }),
}));

vi.mock("@/components/layout/global-search", () => ({
  GlobalSearch: () => null,
}));

vi.mock("@/components/notifications/NotificationDropdown", () => ({
  NotificationDropdown: () => null,
}));

vi.mock("@/components/layout/ProfileDropdown", () => ({
  ProfileDropdown: () => null,
}));

vi.mock("@/components/layout/privacy-toggle", () => ({
  PrivacyToggle: () => null,
}));

describe("AUD-009: Server pages surface partial-load alert banner instead of silent empty fallbacks", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockGetDashboardData.mockResolvedValue({
      accounts: [],
      categories: [],
      transactions: [],
      goals: [],
      profile: { preferences: {} },
      layout: { version: 2, widgets: [] },
      layoutTablet: null,
      layoutMobile: null,
      holdings: [],
      aggregates: { monthlyFlows: [], investmentFlows: [], dailyFlows: [], earliestTransactionDate: null },
      presets: [],
    });
    mockApiPost.mockResolvedValue([]);
    mockGetAnomalies.mockResolvedValue({ anomalies: [] });
  });

  it("AUD-009: IousPage surfaces an alert when /ious fails instead of showing silent Rs. 0 empty state", async () => {
    mockApiGet.mockRejectedValue(new Error("503 Service Unavailable"));
    const IousPage = (await import("@/app/(workspace)/dashboard/ious/page")).default;
    const node = await IousPage();
    render(React.createElement(PreferencesProvider, null, node));

    const alert = screen.getByRole("alert");
    expect(alert.textContent?.toLowerCase()).toContain("ious");
  });

  it("AUD-009: PlanningPage (/dashboard/budgets) surfaces an alert when /profile fails", async () => {
    mockApiGet.mockImplementation(async (path: string) => {
      if (path === "/profile") throw new Error("503 Service Unavailable");
      return [];
    });
    const PlanningPage = (await import("@/app/(workspace)/dashboard/budgets/page")).default;
    const node = await PlanningPage();
    render(React.createElement(PreferencesProvider, null, node));

    const alert = screen.getByRole("alert");
    expect(alert.textContent?.toLowerCase()).toContain("profile");
  });

  it("AUD-009: DashboardPage surfaces an alert when /budgets, /recurring, or /ious fail", async () => {
    mockApiGet.mockRejectedValue(new Error("503 Service Unavailable"));
    const DashboardPage = (await import("@/app/(workspace)/dashboard/page")).default;
    const node = await DashboardPage({ searchParams: Promise.resolve({}) });
    render(React.createElement(PreferencesProvider, null, node));

    const alert = screen.getByRole("alert");
    expect(alert.textContent?.toLowerCase()).toContain("budgets");
    expect(alert.textContent?.toLowerCase()).toContain("recurring");
    expect(alert.textContent?.toLowerCase()).toContain("ious");
  });

  it("AUD-009: TransactionsPage surfaces an alert when /ious or anomalies fail", async () => {
    mockApiGet.mockImplementation(async (path: string) => {
      if (path === "/ious") throw new Error("503 Service Unavailable");
      return [];
    });
    mockGetAnomalies.mockRejectedValue(new Error("503 Service Unavailable"));
    const TransactionsPage = (await import("@/app/(workspace)/dashboard/transactions/page")).default;
    const node = await TransactionsPage();
    render(React.createElement(PreferencesProvider, null, node));

    const alert = screen.getByRole("alert");
    expect(alert.textContent?.toLowerCase()).toContain("ious");
    expect(alert.textContent?.toLowerCase()).toContain("anomalies");
  });
});
