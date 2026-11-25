import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import "@testing-library/jest-dom/vitest";
import React, { useState } from "react";
import { render, screen, fireEvent, act } from "@testing-library/react";
import { TransactionTable } from "./transaction-table";

vi.mock("next/image", () => ({
  default: (props: React.ImgHTMLAttributes<HTMLImageElement>) => <img {...props} alt={props.alt || ""} />,
}));

vi.mock("@/components/providers/preferences-provider", () => ({
  usePreferences: () => ({
    preferences: {
      currency: "USD",
      numberFormatting: "en-US",
      decimalPrecision: 2,
    },
  }),
}));

const sampleTransactions = [
  {
    id: "tx-1",
    merchant: "Coffee Shop",
    categoryId: "cat-1",
    category: "Food",
    account: "Checking",
    accountId: "acc-1",
    amount: -12.5,
    type: "expense",
    date: "Nov 24, 2026",
    time: "09:00 AM",
    dateStr: "2026-11-24T09:00:00.000Z",
    isIncome: false,
    isTransfer: false,
  },
  {
    id: "tx-2",
    merchant: "Bookstore",
    categoryId: "cat-1",
    category: "Food",
    account: "Checking",
    accountId: "acc-1",
    amount: -30,
    type: "expense",
    date: "Nov 23, 2026",
    time: "02:00 PM",
    dateStr: "2026-11-23T14:00:00.000Z",
    isIncome: false,
    isTransfer: false,
  },
];

const sampleCategories = [{ id: "cat-1", name: "Food", icon: "Tag", type: "expense" }];

function TableHarness({ onSelectTransaction }: { onSelectTransaction: (tx: any) => void }) {
  const [selectedIds, setSelectedIds] = useState<Set<string>>(() => new Set());

  const toggleSelect = (id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const toggleSelectAll = () => {
    setSelectedIds((prev) =>
      sampleTransactions.every((t) => prev.has(t.id))
        ? new Set()
        : new Set(sampleTransactions.map((t) => t.id))
    );
  };

  return (
    <TransactionTable
      transactions={sampleTransactions}
      categories={sampleCategories}
      searchQuery=""
      onSelectTransaction={onSelectTransaction}
      selectedIds={selectedIds}
      onToggleSelect={toggleSelect}
      onToggleSelectAll={toggleSelectAll}
    />
  );
}

describe("TransactionTable long-press multi-select", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("opens edit on a normal short click without entering selection mode", () => {
    const onSelect = vi.fn();
    render(<TableHarness onSelectTransaction={onSelect} />);

    const row = screen.getAllByText("Coffee Shop")[0].closest("tr")!;
    fireEvent.pointerDown(row, { pointerType: "mouse", button: 0, clientX: 10, clientY: 10 });
    act(() => {
      vi.advanceTimersByTime(100);
    });
    fireEvent.pointerUp(row);
    fireEvent.click(row);

    expect(onSelect).toHaveBeenCalledTimes(1);
    expect(onSelect).toHaveBeenCalledWith(expect.objectContaining({ id: "tx-1" }));
    expect(row).toHaveAttribute("data-selected", "false");
  });

  it("selects multiple records after holding one record and clicking others", () => {
    const onSelect = vi.fn();
    render(<TableHarness onSelectTransaction={onSelect} />);

    const row1 = screen.getAllByText("Coffee Shop")[0].closest("tr")!;
    const row2 = screen.getAllByText("Bookstore")[0].closest("tr")!;

    fireEvent.pointerDown(row1, { pointerType: "touch", clientX: 20, clientY: 20 });
    act(() => {
      vi.advanceTimersByTime(450);
    });
    fireEvent.pointerUp(row1);
    fireEvent.click(row1);

    expect(onSelect).not.toHaveBeenCalled();
    expect(row1).toHaveAttribute("data-selected", "true");
    expect(row2).toHaveAttribute("data-selected", "false");

    fireEvent.pointerDown(row2, { pointerType: "touch", clientX: 20, clientY: 80 });
    fireEvent.pointerUp(row2);
    fireEvent.click(row2);

    expect(onSelect).not.toHaveBeenCalled();
    expect(row1).toHaveAttribute("data-selected", "true");
    expect(row2).toHaveAttribute("data-selected", "true");
  });

  it("cancels hold selection when pointer moves beyond scroll threshold", () => {
    const onSelect = vi.fn();
    render(<TableHarness onSelectTransaction={onSelect} />);

    const row1 = screen.getAllByText("Coffee Shop")[0].closest("tr")!;
    fireEvent.pointerDown(row1, { pointerType: "touch", clientX: 20, clientY: 20 });
    fireEvent.pointerMove(row1, { pointerType: "touch", clientX: 20, clientY: 40 });
    act(() => {
      vi.advanceTimersByTime(500);
    });

    expect(row1).toHaveAttribute("data-selected", "false");
  });
});
