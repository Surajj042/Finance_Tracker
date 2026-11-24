import { describe, it, expect, vi } from "vitest";
import "@testing-library/jest-dom/vitest";
import React from "react";
import { render, screen } from "@testing-library/react";
import { DashboardPreferencesForm } from "./DashboardPreferencesForm";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ refresh: vi.fn(), push: vi.fn() }),
}));

vi.mock("../actions", () => ({
  updatePreferences: vi.fn(),
  resetDashboardLayout: vi.fn(),
}));

describe("DashboardPreferencesForm", () => {
  const initialData = {
    defaultLandingPage: "overview",
    defaultDateRange: "this-month",
    defaultAccountFilter: "all",
  };

  it("Open Dashboard Editor link routes to /dashboard?edit=true", () => {
    render(<DashboardPreferencesForm initialData={initialData} hasCustomLayout={false} />);

    const editorLink = screen.getByRole("link", { name: /Open Dashboard Editor/i });
    expect(editorLink).toBeInTheDocument();
    expect(editorLink).toHaveAttribute("href", "/dashboard?edit=true");
  });
});
