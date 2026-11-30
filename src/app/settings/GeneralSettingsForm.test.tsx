import { describe, it, expect, vi, beforeEach } from "vitest";
import "@testing-library/jest-dom/vitest";
import React from "react";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { GeneralSettingsForm } from "./GeneralSettingsForm";

const mockSetTheme = vi.fn();
const mockSetNavPlacement = vi.fn();
const mockSetPrivacyMode = vi.fn();
const mockUpdatePrivacySettings = vi.fn();
const mockUpdateAppearance = vi.fn().mockResolvedValue({ success: true });
const mockSetNavPlacementAction = vi.fn().mockResolvedValue({ success: true });
const mockUpdateFinancialPreferences = vi.fn().mockResolvedValue({ success: true });
const mockUpdatePreferences = vi.fn().mockResolvedValue({ success: true });
const mockSignOutOtherSessions = vi.fn().mockResolvedValue({ success: true, message: "Signed out" });

vi.mock("next-themes", () => ({
  useTheme: () => ({ theme: "dark", setTheme: mockSetTheme }),
}));

vi.mock("@/components/layout/nav-shell", () => ({
  useNavPlacement: () => ({ navPlacement: "side", setNavPlacement: mockSetNavPlacement }),
}));

vi.mock("@/components/providers/preferences-provider", () => ({
  usePreferences: () => ({ updateClientPreferences: vi.fn() }),
}));

vi.mock("@/hooks/use-privacy", () => ({
  usePrivacy: () => ({
    isPrivacyMode: false,
    settings: { startInPrivacyMode: false, peekOnHold: false },
    setPrivacyMode: mockSetPrivacyMode,
    updatePrivacySettings: mockUpdatePrivacySettings,
  }),
}));

vi.mock("@/app/profile/actions", () => ({
  updateAppearance: (...args: unknown[]) => mockUpdateAppearance(...args),
  setNavPlacementAction: (...args: unknown[]) => mockSetNavPlacementAction(...args),
  updateFinancialPreferences: (...args: unknown[]) => mockUpdateFinancialPreferences(...args),
  updatePreferences: (...args: unknown[]) => mockUpdatePreferences(...args),
  signOutOtherSessions: (...args: unknown[]) => mockSignOutOtherSessions(...args),
}));

const BASE_DATA = {
  fullName: "Suraj Gurung",
  email: "suraj@example.com",
  avatarUrl: "",
  themePreference: "dark",
  accentColor: "#5B8CFF",
  compactDensity: false,
  reducedMotion: false,
  navPlacement: "side" as const,
  defaultLandingPage: "overview",
  currency: "NPR",
  numberFormatting: "indian",
  decimalPrecision: "2",
  fiscalYearStart: "1",
  defaultReportingPeriod: "month",
  budgetWarningThreshold: 80,
  budgetCycle: { cycleStartDay: 25, shiftWeekendToFriday: false },
};

describe("GeneralSettingsForm", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    document.documentElement.removeAttribute("data-density");
    document.documentElement.removeAttribute("data-reduced-motion");
  });

  it("renders profile, interface toggles, privacy switches, budget threshold, and backup actions", async () => {
    render(<GeneralSettingsForm initialData={BASE_DATA} />);

    expect(screen.getByText("Suraj Gurung")).toBeInTheDocument();
    expect(screen.getByText("suraj@example.com")).toBeInTheDocument();
    expect(screen.getByText(/Custom Payday Cycle \(Starts Day 25\)/i)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Export CSV/i })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /JSON Archive/i })).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Light" }));
    expect(mockSetTheme).toHaveBeenCalledWith("light");
    await waitFor(() =>
      expect(mockUpdateAppearance).toHaveBeenCalledWith("light", "#5B8CFF", false, false, "side")
    );

    fireEvent.click(screen.getByRole("button", { name: "Top Bar" }));
    expect(mockSetNavPlacement).toHaveBeenCalledWith("top", true);
    await waitFor(() => expect(mockSetNavPlacementAction).toHaveBeenCalledWith("top"));

    fireEvent.click(screen.getByRole("switch", { name: "Compact Density" }));
    expect(document.documentElement.getAttribute("data-density")).toBe("compact");

    fireEvent.click(screen.getByRole("switch", { name: "Hide amounts right now" }));
    expect(mockSetPrivacyMode).toHaveBeenCalledWith(true, { persistDb: true });

    fireEvent.click(screen.getByRole("switch", { name: "Tap or Hover to Peek" }));
    expect(mockUpdatePrivacySettings).toHaveBeenCalledWith(
      { peekOnHold: true },
      { persistDb: true }
    );

    fireEvent.click(screen.getByRole("button", { name: "90%" }));
    await waitFor(() =>
      expect(mockUpdateFinancialPreferences).toHaveBeenCalledWith(
        "NPR",
        "indian",
        "2",
        "1",
        "month",
        90,
        { cycleStartDay: 25, shiftWeekendToFriday: false }
      )
    );
  });
});
