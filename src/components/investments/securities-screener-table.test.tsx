import { describe, it, expect } from "vitest";
import "@testing-library/jest-dom/vitest";
import React from "react";
import { render, screen, fireEvent } from "@testing-library/react";
import { SecuritiesScreenerTable } from "./securities-screener-table";
import { StockPrice } from "@/types/nepse";

const mockStocks: StockPrice[] = Array.from({ length: 30 }, (_, i) => ({
  symbol: `SYM${String(i + 1).padStart(2, "0")}`,
  companyName: `Company ${i + 1}`,
  ltp: (i + 1) * 100,
  pointChange: (i % 2 === 0 ? 1 : -1) * (i + 1),
  percentageChange: (i % 2 === 0 ? 1 : -1) * ((i + 1) * 0.5),
  open: 100,
  high: 110,
  low: 95,
  previousClose: 100,
  volume: (30 - i) * 1000,
  turnover: 500000,
  transactions: 100,
  sector: i % 2 === 0 ? "Commercial Banks" : "Hydropower",
}));

describe("SecuritiesScreenerTable", () => {
  it("renders only initial 20 securities when more than 20 are provided", () => {
    render(<SecuritiesScreenerTable stocks={mockStocks} />);
    
    // Check initial 20 rows are displayed
    expect(screen.getAllByText("SYM01").length).toBeGreaterThan(0);
    expect(screen.getAllByText("SYM20").length).toBeGreaterThan(0);
    expect(screen.queryByText("SYM21")).not.toBeInTheDocument();

    // Check footer message
    expect(screen.getAllByText(/Showing/).length).toBeGreaterThan(0);
    expect(screen.getAllByText("Load All 30 Securities")[0]).toBeInTheDocument();
  });

  it("loads all securities when 'Load All' button is clicked and allows toggling back", () => {
    render(<SecuritiesScreenerTable stocks={mockStocks} />);
    
    const loadAllButton = screen.getAllByText("Load All 30 Securities")[0];
    fireEvent.click(loadAllButton);

    // Now all 30 should be visible
    expect(screen.getAllByText("SYM21").length).toBeGreaterThan(0);
    expect(screen.getAllByText("SYM30").length).toBeGreaterThan(0);
    expect(screen.getAllByText("Show Top 20 Only")[0]).toBeInTheDocument();

    // Toggle back
    fireEvent.click(screen.getAllByText("Show Top 20 Only")[0]);
    expect(screen.queryByText("SYM21")).not.toBeInTheDocument();
    expect(screen.getAllByText("Load All 30 Securities")[0]).toBeInTheDocument();
  });

  it("toggles sorting when clicking on column headings", () => {
    render(<SecuritiesScreenerTable stocks={mockStocks} />);

    // Click on LTP (NPR) heading: 1st click should sort descending (highest LTP first: SYM30 with LTP 3000)
    const ltpButton = screen.getAllByText("LTP (NPR)")[0];
    fireEvent.click(ltpButton);

    // In descending order, SYM30 has highest LTP (3000)
    expect(screen.getAllByText("SYM30").length).toBeGreaterThan(0);

    // 2nd click on LTP (NPR) should sort ascending (lowest LTP first: SYM01 with LTP 100)
    fireEvent.click(ltpButton);
    expect(screen.getAllByText("SYM01").length).toBeGreaterThan(0);
  });

  it("filters securities via search query", () => {
    render(<SecuritiesScreenerTable stocks={mockStocks} />);

    const searchInput = screen.getAllByPlaceholderText("Search symbol or name...").at(-1)!;
    fireEvent.change(searchInput, { target: { value: "SYM15" } });

    expect(screen.getAllByText("SYM15").length).toBeGreaterThan(0);
    expect(screen.queryAllByText("SYM01").length).toBe(0);
    expect(screen.queryAllByText("SYM20").length).toBe(0);
  });

  it("filters securities via sector selection", () => {
    render(<SecuritiesScreenerTable stocks={mockStocks} />);

    const select = screen.getAllByRole("combobox").at(-1)!;
    fireEvent.change(select, { target: { value: "Hydropower" } });

    // Only odd indexed stocks are Hydropower (SYM02, SYM04, etc.)
    expect(screen.getAllByText("SYM02").length).toBeGreaterThan(0);
    expect(screen.queryAllByText("SYM01").length).toBe(0); // Commercial Banks
  });
});
