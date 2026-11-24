import { describe, it, expect } from "vitest";
import "@testing-library/jest-dom/vitest";
import React from "react";
import { render, screen } from "@testing-library/react";
import {
  Select,
  SelectTrigger,
  SelectValue,
  SelectContent,
  SelectItem,
} from "./select";

describe("Select Component", () => {
  it("automatically resolves human-readable item label in SelectValue without requiring items prop", () => {
    render(
      <Select defaultValue="overview">
        <SelectTrigger aria-label="Landing Tab">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value="overview">Overview (Customizable Widgets)</SelectItem>
          <SelectItem value="ledger">Transactions Ledger</SelectItem>
        </SelectContent>
      </Select>
    );

    // Instead of raw "overview", SelectValue should display the full label
    expect(screen.getByText("Overview (Customizable Widgets)")).toBeInTheDocument();
  });

  it("renders trigger with accessible styling classes and custom placeholder when empty", () => {
    render(
      <Select>
        <SelectTrigger aria-label="Pick an option">
          <SelectValue placeholder="Choose an option" />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value="opt1">Option 1</SelectItem>
        </SelectContent>
      </Select>
    );

    expect(screen.getByText("Choose an option")).toBeInTheDocument();
    const trigger = screen.getByRole("combobox");
    expect(trigger).toHaveClass("w-full");
    expect(trigger).toHaveClass("rounded-xl");
  });
});
