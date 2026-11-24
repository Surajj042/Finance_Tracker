import { describe, it, expect } from "vitest";
import "@testing-library/jest-dom/vitest";
import React from "react";
import { render, screen } from "@testing-library/react";
import { CurrencyInput } from "./currency-input";
import { Input } from "./input";
import { PreferencesProvider } from "@/components/providers/preferences-provider";

describe("CurrencyInput and Input prefix", () => {
  it("renders with default currency symbol and calculates safe padding preventing collision", () => {
    render(
      <PreferencesProvider initialPreferences={{ currency: "NPR" }}>
        <CurrencyInput name="amount" placeholder="0.00" />
      </PreferencesProvider>
    );

    expect(screen.getByText("Rs.")).toBeInTheDocument();
    const input = screen.getByPlaceholderText("0.00");
    expect(input).toHaveAttribute("name", "amount");
    expect(input).toHaveAttribute("type", "number");
    expect(input).toHaveClass("font-numbers");
    
    // For 3-character prefix "Rs.", padding must be at least 50px (well above 28px pl-7)
    const paddingLeft = parseInt(input.style.paddingLeft, 10);
    expect(paddingLeft).toBeGreaterThanOrEqual(50);
  });

  it("calculates proportional padding for single-character currency like USD", () => {
    render(
      <PreferencesProvider initialPreferences={{ currency: "USD" }}>
        <CurrencyInput name="amount" placeholder="0.00" />
      </PreferencesProvider>
    );

    expect(screen.getByText("$")).toBeInTheDocument();
    const input = screen.getByPlaceholderText("0.00");
    const paddingLeft = parseInt(input.style.paddingLeft, 10);
    expect(paddingLeft).toBe(34);
  });

  it("Input component directly supports prefix prop with pointer-events-none adornment", () => {
    render(<Input prefix="CA$" placeholder="Amount" />);

    const symbol = screen.getByText("CA$");
    expect(symbol).toBeInTheDocument();
    expect(symbol).toHaveClass("pointer-events-none");
    expect(symbol).toHaveAttribute("aria-hidden", "true");

    const input = screen.getByPlaceholderText("Amount");
    const paddingLeft = parseInt(input.style.paddingLeft, 10);
    expect(paddingLeft).toBeGreaterThanOrEqual(50);
  });
});
