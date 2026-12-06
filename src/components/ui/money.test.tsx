import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import "@testing-library/jest-dom/vitest";
import React from "react";
import { render, screen, fireEvent, act } from "@testing-library/react";
import { Money } from "./money";
import { CurrencyInput } from "./currency-input";
import { PreferencesProvider } from "@/components/providers/preferences-provider";

vi.mock("@/app/(workspace)/profile/actions", () => ({
  persistPrivacyPreferences: vi.fn().mockResolvedValue({ success: true }),
}));

describe("Money privacy-aware component", () => {
  beforeEach(() => {
    localStorage.clear();
    sessionStorage.clear();
    document.cookie = "finspace_ui_prefs=; Max-Age=0; path=/";
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("renders real money values when privacy mode is OFF", () => {
    const { container } = render(
      <PreferencesProvider initialPreferences={{ currency: "USD", privacyMask: false }}>
        <Money cents={125075} />
        <Money major={42.5} sign="+" variant="display" />
      </PreferencesProvider>
    );

    expect(container.textContent).toContain("$1,250.75");
    expect(container.textContent).toContain("+$42.50");
    expect(screen.queryByText("amount hidden")).not.toBeInTheDocument();
  });

  it("masks DOM text, applies blur for display figures, and exposes 'amount hidden' for screen readers when ON", () => {
    const { container } = render(
      <PreferencesProvider
        initialPreferences={{
          currency: "USD",
          privacyMask: true,
          privacy: { privacyMask: true, startInPrivacyMode: false, inactivityMinutes: 0, peekOnHold: true, blurCharts: false },
        }}
      >
        <div data-testid="inline-wrap">
          <Money cents={987654} sign="-" />
        </div>
        <div data-testid="display-wrap">
          <Money cents={1234500} variant="display" />
        </div>
      </PreferencesProvider>
    );

    expect(container.textContent).not.toContain("9,876");
    expect(container.textContent).not.toContain("12,345");
    expect(container.innerHTML).not.toContain("9876");
    expect(container.innerHTML).not.toContain("12345");

    const hiddenLabels = screen.getAllByText("amount hidden");
    expect(hiddenLabels).toHaveLength(2);
    hiddenLabels.forEach((el) => expect(el).toHaveClass("sr-only"));

    const inlineGlyph = screen.getByTestId("inline-wrap").querySelector('[aria-hidden="true"]');
    expect(inlineGlyph).toHaveTextContent("••••");

    const displayGlyph = screen.getByTestId("display-wrap").querySelector('[aria-hidden="true"]');
    expect(displayGlyph).toHaveTextContent("••••••");
    expect(displayGlyph).toHaveClass("blur-[6px]");
    expect(displayGlyph).toHaveClass("motion-reduce:transition-none");
  });

  it("supports hover-intent peek for 3 seconds when peekOnHold is enabled and re-masks afterwards", () => {
    const { container } = render(
      <PreferencesProvider
        initialPreferences={{
          currency: "USD",
          privacyMask: true,
          privacy: { privacyMask: true, startInPrivacyMode: false, inactivityMinutes: 0, peekOnHold: true, blurCharts: false },
        }}
      >
        <Money cents={54321} />
      </PreferencesProvider>
    );

    const maskedEl = container.querySelector('[data-privacy-masked="true"]')!;
    expect(maskedEl).toBeInTheDocument();

    fireEvent.mouseEnter(maskedEl);
    act(() => {
      vi.advanceTimersByTime(210);
    });
    expect(container.textContent).toContain("$543.21");

    act(() => {
      vi.advanceTimersByTime(3000);
    });
    expect(container.textContent).not.toContain("543.21");
    expect(container.querySelector('[data-privacy-masked="true"]')).toBeInTheDocument();
  });

  it("supports touch hold peek and respects peekOnHold: false", () => {
    const { container, rerender } = render(
      <PreferencesProvider
        initialPreferences={{
          currency: "USD",
          privacyMask: true,
          privacy: { privacyMask: true, startInPrivacyMode: false, inactivityMinutes: 0, peekOnHold: true, blurCharts: false },
        }}
      >
        <Money cents={77700} />
      </PreferencesProvider>
    );

    const maskedEl = container.querySelector('[data-privacy-masked="true"]')!;
    fireEvent.pointerDown(maskedEl, { pointerType: "touch" });
    act(() => {
      vi.advanceTimersByTime(360);
    });
    expect(container.textContent).toContain("$777.00");

    fireEvent.pointerUp(maskedEl, { pointerType: "touch" });
    act(() => {
      vi.advanceTimersByTime(3000);
    });
    expect(container.textContent).not.toContain("777.00");

    rerender(
      <PreferencesProvider
        initialPreferences={{
          currency: "USD",
          privacyMask: true,
          privacy: { privacyMask: true, startInPrivacyMode: false, inactivityMinutes: 0, peekOnHold: false, blurCharts: false },
        }}
      >
        <Money cents={77700} />
      </PreferencesProvider>
    );

    const blockedEl = container.querySelector('[data-privacy-masked="true"]')!;
    fireEvent.mouseEnter(blockedEl);
    act(() => {
      vi.advanceTimersByTime(500);
    });
    expect(container.textContent).not.toContain("777.00");
  });

  it("CurrencyInput shows digits while typing and masks on blur when privacy mode is ON while preserving FormData", () => {
    const { container } = render(
      <PreferencesProvider
        initialPreferences={{
          currency: "USD",
          privacyMask: true,
          privacy: { privacyMask: true, startInPrivacyMode: false, inactivityMinutes: 0, peekOnHold: true, blurCharts: false },
        }}
      >
        <form data-testid="money-form">
          <CurrencyInput name="amount" defaultValue="425.50" />
        </form>
      </PreferencesProvider>
    );

    const visibleInput = container.querySelector('input[type="text"]') as HTMLInputElement;
    expect(visibleInput).toBeInTheDocument();
    expect(visibleInput.value).toBe("••••");
    expect(visibleInput.readOnly).toBe(true);

    const hiddenInput = container.querySelector('input[type="hidden"][name="amount"]') as HTMLInputElement;
    expect(hiddenInput.value).toBe("425.50");

    fireEvent.focus(visibleInput);
    const activeInput = container.querySelector('input[name="amount"][type="number"]') as HTMLInputElement;
    expect(activeInput).toBeInTheDocument();
    expect(activeInput.value).toBe("425.50");

    fireEvent.change(activeInput, { target: { value: "880.25" } });
    expect(activeInput.value).toBe("880.25");

    fireEvent.blur(activeInput);
    const remaskedInput = container.querySelector('input[type="text"]') as HTMLInputElement;
    expect(remaskedInput.value).toBe("••••");
    expect((container.querySelector('input[type="hidden"][name="amount"]') as HTMLInputElement).value).toBe("880.25");
  });
});
