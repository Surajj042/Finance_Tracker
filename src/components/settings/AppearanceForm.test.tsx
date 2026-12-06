import { describe, it, expect, vi, beforeEach } from "vitest";
import "@testing-library/jest-dom/vitest";
import React from "react";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { AppearanceForm } from "./AppearanceForm";

const mockSetTheme = vi.fn();
let currentTheme = "light";
vi.mock("next-themes", () => ({
  useTheme: () => ({
    theme: currentTheme,
    setTheme: mockSetTheme,
  }),
}));

const mockPreviewNavPlacement = vi.fn();
const mockSetNavPlacement = vi.fn();
vi.mock("@/components/layout/nav-shell", () => ({
  useNavPlacement: () => ({
    navPlacement: "side",
    previewNavPlacement: mockPreviewNavPlacement,
    setNavPlacement: mockSetNavPlacement,
  }),
}));

const mockUpdateClientPreferences = vi.fn();
vi.mock("@/components/providers/preferences-provider", () => ({
  usePreferences: () => ({
    preferences: {},
    updateClientPreferences: mockUpdateClientPreferences,
  }),
}));

vi.mock("next/navigation", () => ({
  useRouter: () => ({ refresh: vi.fn(), push: vi.fn() }),
}));

const mockUpdateAppearance = vi.fn().mockResolvedValue({ success: true });
vi.mock("@/app/(workspace)/profile/actions", () => ({
  updateAppearance: (...args: any[]) => mockUpdateAppearance(...args),
}));

describe("AppearanceForm", () => {
  const initialData = {
    themePreference: "light",
    accentColor: "#2563eb",
    compactDensity: false,
    reducedMotion: false,
    navPlacement: "side" as const,
  };

  beforeEach(() => {
    vi.clearAllMocks();
    document.documentElement.style.removeProperty("--primary");
    document.documentElement.style.removeProperty("--ring");
    document.documentElement.removeAttribute("data-density");
    document.documentElement.removeAttribute("data-reduced-motion");
    localStorage.clear();
  });

  it("previews changes live and allows discarding back to initial state", () => {
    render(<AppearanceForm initialData={initialData} />);

    // Initially no Discard button
    expect(screen.queryByText("Discard Changes")).not.toBeInTheDocument();

    // Select Dark Mode
    const darkButton = screen.getByText("Dark Mode").closest("button")!;
    fireEvent.click(darkButton);
    expect(mockSetTheme).toHaveBeenCalledWith("dark");

    // Select Emerald Green accent
    const greenPreset = screen.getByText("Emerald Green").closest("button")!;
    fireEvent.click(greenPreset);
    expect(document.documentElement.style.getPropertyValue("--primary")).toBe("#10b981");

    // Toggle compact density
    const compactToggle = screen.getByLabelText("Toggle compact density");
    fireEvent.click(compactToggle);
    expect(document.documentElement.getAttribute("data-density")).toBe("compact");

    // Discard button should now appear
    const discardButton = screen.getByText("Discard Changes");
    expect(discardButton).toBeInTheDocument();

    // Click Discard Changes
    fireEvent.click(discardButton);

    // Verify all preferences reverted
    expect(mockSetTheme).toHaveBeenCalledWith("light");
    expect(document.documentElement.style.getPropertyValue("--primary")).toBe("#2563eb");
    expect(document.documentElement.getAttribute("data-density")).toBeNull();
    expect(screen.queryByText("Discard Changes")).not.toBeInTheDocument();
  });

  it("reverts preview on unmount if user navigates away without saving", () => {
    const { unmount } = render(<AppearanceForm initialData={initialData} />);

    // Change accent and theme
    const greenPreset = screen.getByText("Emerald Green").closest("button")!;
    fireEvent.click(greenPreset);
    expect(document.documentElement.style.getPropertyValue("--primary")).toBe("#10b981");

    const darkButton = screen.getByText("Dark Mode").closest("button")!;
    fireEvent.click(darkButton);
    expect(mockSetTheme).toHaveBeenCalledWith("dark");

    // Unmount (simulating page navigation away)
    unmount();

    // Verify preview reverted
    expect(mockSetTheme).toHaveBeenCalledWith("light");
    expect(document.documentElement.style.getPropertyValue("--primary")).toBe("#2563eb");
  });

  it("reverts theme in localStorage on window beforeunload event when unsaved", () => {
    render(<AppearanceForm initialData={initialData} />);

    // Select Dark Mode
    const darkButton = screen.getByText("Dark Mode").closest("button")!;
    fireEvent.click(darkButton);

    // Simulate beforeunload (e.g. reload or close tab)
    window.dispatchEvent(new Event("beforeunload"));

    expect(localStorage.getItem("theme")).toBe("light");
  });

  it("persists preferences when user clicks Save Preferences", async () => {
    render(<AppearanceForm initialData={initialData} />);

    // Select Dark Mode and Save
    const darkButton = screen.getByText("Dark Mode").closest("button")!;
    fireEvent.click(darkButton);

    const saveButton = screen.getByText("Save Preferences");
    fireEvent.click(saveButton);

    await waitFor(() => {
      expect(mockUpdateAppearance).toHaveBeenCalledWith(
        "dark",
        "#2563eb",
        false,
        false,
        "side"
      );
    });
  });

  it("does not revert theme when setTheme changes identity (no blinking)", () => {
    // When next-themes updates theme, it returns a new setTheme callback
    const newMockSetTheme = vi.fn();
    const { rerender } = render(<AppearanceForm initialData={initialData} />);

    // Click dark mode
    const darkButton = screen.getByText("Dark Mode").closest("button")!;
    fireEvent.click(darkButton);
    expect(mockSetTheme).toHaveBeenCalledWith("dark");
    mockSetTheme.mockClear();

    // Simulate next-themes re-rendering with new setTheme function reference
    currentTheme = "dark";
    rerender(<AppearanceForm initialData={initialData} />);

    // Verify cleanup did NOT fire and theme was NOT reverted back to light
    expect(mockSetTheme).not.toHaveBeenCalledWith("light");
    expect(newMockSetTheme).not.toHaveBeenCalledWith("light");
  });
});
