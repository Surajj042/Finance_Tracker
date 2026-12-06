import { describe, it, expect, vi, beforeEach } from "vitest";
import "@testing-library/jest-dom/vitest";
import React from "react";
import { render, screen } from "@testing-library/react";
import { AiReportsSection } from "./ai-reports-section";

vi.mock("@/app/(workspace)/dashboard/actions/ai-actions", () => ({
  getAiReports: vi.fn().mockResolvedValue({ reports: [] }),
  generateAiReport: vi.fn().mockResolvedValue({
    id: "test-report-1",
    title: "Executive Report",
    periodType: "monthly",
    periodStart: "2026-10-01",
    periodEnd: "2026-10-31",
    content: "Summary of finances",
    metrics: {},
    aiGenerated: false,
    createdAt: "2026-11-22T07:42:22.000Z",
  }),
  getAiReport: vi.fn(),
  exportAiReport: vi.fn(),
}));

describe("AiReportsSection Alignment", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("aligns the period select trigger and generate button with matching h-10 and rounded-xl", async () => {
    render(<AiReportsSection />);

    const periodTrigger = await screen.findByRole("combobox");
    const generateBtn = screen.getByRole("button", { name: /generate report/i });

    // Verify both trigger and button have matching 40px height and rounded-xl radius
    expect(periodTrigger.className).toContain("h-10");
    expect(periodTrigger.className).toContain("rounded-xl");

    expect(generateBtn.className).toContain("h-10");
    expect(generateBtn.className).toContain("rounded-xl");
  });

  it("renders with matching layout classes and controls", async () => {
    const { container } = render(<AiReportsSection />);

    // Container has sm:items-end for uniform baseline/bottom alignment
    const controlsRow = container.querySelector(".sm\\:items-end");
    expect(controlsRow).toBeInTheDocument();
    expect(controlsRow).toHaveClass("flex");
    expect(controlsRow).toHaveClass("gap-3");

    const trigger = screen.getByRole("combobox");
    expect(trigger).toHaveClass("h-10");
    expect(trigger).toHaveClass("rounded-xl");

    const generateBtn = screen.getByRole("button", { name: /generate report/i });
    expect(generateBtn).toHaveClass("h-10");
    expect(generateBtn).toHaveClass("rounded-xl");
  });
});
