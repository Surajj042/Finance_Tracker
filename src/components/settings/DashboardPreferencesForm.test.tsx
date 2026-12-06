import { describe, it, expect, vi, beforeEach } from "vitest";
import "@testing-library/jest-dom/vitest";
import React from "react";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { DashboardPreferencesForm } from "./DashboardPreferencesForm";
import { resolveLandingPath } from "@/lib/landing";

const mockRefresh = vi.fn();

vi.mock("next/navigation", () => ({
  useRouter: () => ({ refresh: mockRefresh, push: vi.fn() }),
}));

const mockUpdatePreferences = vi.fn().mockResolvedValue({ success: true });
const mockResetDashboardLayout = vi.fn().mockResolvedValue({ success: true });

vi.mock("@/app/(workspace)/profile/actions", () => ({
  updatePreferences: (...args: unknown[]) => mockUpdatePreferences(...args),
  resetDashboardLayout: (...args: unknown[]) => mockResetDashboardLayout(...args),
}));

vi.mock("sonner", () => ({
  toast: {
    success: vi.fn(),
    error: vi.fn(),
  },
}));

describe("resolveLandingPath", () => {
  it("maps every supported landing option and falls back to /dashboard", () => {
    expect(resolveLandingPath("transactions")).toBe("/dashboard/transactions");
    expect(resolveLandingPath("budgets")).toBe("/dashboard/budgets");
    expect(resolveLandingPath("investments")).toBe("/dashboard/investments");
    expect(resolveLandingPath("overview")).toBe("/dashboard");
    expect(resolveLandingPath(undefined)).toBe("/dashboard");
  });
});

describe("DashboardPreferencesForm", () => {
  const initialData = {
    defaultLandingPage: "overview",
    defaultDateRange: "this-month",
    defaultAccountFilter: "all",
  };

  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("Open Dashboard Editor link routes to /dashboard?edit=true", () => {
    render(<DashboardPreferencesForm initialData={initialData} hasCustomLayout={false} />);

    const editorLink = screen.getByRole("link", { name: /Open Dashboard Editor/i });
    expect(editorLink).toBeInTheDocument();
    expect(editorLink).toHaveAttribute("href", "/dashboard?edit=true");
  });

  it("resets customized grid state and saves preferences", async () => {
    render(
      <DashboardPreferencesForm
        initialData={{ ...initialData, defaultLandingPage: "transactions" }}
        hasCustomLayout={true}
      />
    );

    expect(screen.getByText("Customized Arrangement")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /Reset Grid/i }));

    await waitFor(() => {
      expect(mockResetDashboardLayout).toHaveBeenCalledTimes(1);
      expect(screen.getByText("Default Order")).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole("button", { name: /Save Preferences/i }));

    await waitFor(() => {
      expect(mockUpdatePreferences).toHaveBeenCalledWith({
        defaultLandingPage: "transactions",
        defaultDateRange: "this-month",
        defaultAccountFilter: "all",
      });
    });
  });
});
