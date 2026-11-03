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
    expect(screen.getByText("SYM01")).toBeInTheDocument();
    expect(screen.getByText("SYM20")).toBeInTheDocument();
    expect(screen.queryByText("SYM21")).not.toBeInTheDocument();

    // Check footer message
    expect(screen.getByText(/Showing/)).toBeInTheDocument();
    expect(screen.getByText("Load All 30 Securities")).toBeInTheDocument();
  });

  it("loads all securities when 'Load All' button is clicked and allows toggling back", () => {
    render(<SecuritiesScreenerTable stocks={mockStocks} />);
    
    const loadAllButton = screen.getByText("Load All 30 Securities");
    fireEvent.click(loadAllButton);

    // Now all 30 should be visible
    expect(screen.getByText("SYM21")).toBeInTheDocument();
    expect(screen.getByText("SYM30")).toBeInTheDocument();
    expect(screen.getByText("Show Top 20 Only")).toBeInTheDocument();

    // Toggle back
    fireEvent.click(screen.getByText("Show Top 20 Only"));
    expect(screen.queryByText("SYM21")).not.toBeInTheDocument();
    expect(screen.getByText("Load All 30 Securities")).toBeInTheDocument();
  });

  it("toggles sorting when clicking on column headings", () => {
    render(<SecuritiesScreenerTable stocks={mockStocks} />);

    // Click on LTP (NPR) heading: 1st click should sort descending (highest LTP first: SYM30 with LTP 3000)
    const ltpButton = screen.getByText("LTP (NPR)");
    fireEvent.click(ltpButton);

    // In descending order, SYM30 has highest LTP (3000)
    expect(screen.getByText("SYM30")).toBeInTheDocument();

    // 2nd click on LTP (NPR) should sort ascending (lowest LTP first: SYM01 with LTP 100)
    fireEvent.click(ltpButton);
    expect(screen.getByText("SYM01")).toBeInTheDocument();
  });

  it("filters securities via search query", () => {
    render(<SecuritiesScreenerTable stocks={mockStocks} />);

    const searchInput = screen.getByPlaceholderText("Search symbol or name...");
    fireEvent.change(searchInput, { target: { value: "SYM15" } });

    expect(screen.getByText("SYM15")).toBeInTheDocument();
    expect(screen.queryByText("SYM01")).not.toBeInTheDocument();
    expect(screen.queryByText("SYM20")).not.toBeInTheDocument();
  });

  it("filters securities via sector selection", () => {
    render(<SecuritiesScreenerTable stocks={mockStocks} />);

    const select = screen.getByRole("combobox");
    fireEvent.change(select, { target: { value: "Hydropower" } });

    // Only odd indexed stocks are Hydropower (SYM02, SYM04, etc.)
    expect(screen.getByText("SYM02")).toBeInTheDocument();
    expect(screen.queryByText("SYM01")).not.toBeInTheDocument(); // Commercial Banks
  });
});
