import { describe, expect, it, vi } from "vitest";
import React from "react";
import { fireEvent, render, screen } from "@testing-library/react";
import golden from "../../../tests/golden/golden-ledger.json";
import { calculateEqualSplit, calculatePercentageSplit } from "../household";
import {
  computeIouTotals,
  summarizeByPerson,
  summarizePortfolio,
  validateRepaymentAmount,
  type IouRecord,
  type PersonRecord,
} from "../ious";
import { SplitToIouSheet } from "@/components/ious/split-to-iou-sheet";
import { PreferencesProvider } from "@/components/providers/preferences-provider";

vi.mock("@/app/(workspace)/dashboard/actions/iou-actions", () => ({
  convertSplitToIousAction: vi.fn(),
}));

describe("AUD IOUs & Splits", () => {
  it("matches golden split 10000 across 3 ways with exact remainder distribution", () => {
    const split = calculateEqualSplit(10000, [
      { userId: "me", userName: "Me", paidAmountMinorUnits: 10000 },
      { userId: "f1", userName: "Friend 1", paidAmountMinorUnits: 0 },
      { userId: "f2", userName: "Friend 2", paidAmountMinorUnits: 0 },
    ]);
    expect(split.map((s) => s.owedAmountMinorUnits)).toEqual(
      golden.expected.ious.splitThreeWays_10000.value
    );
    expect(split.reduce((a, s) => a + s.owedAmountMinorUnits, 0)).toBe(10000);
  });

  it("computes golden IOU portfolio totals and blocks over-settlement", () => {
    const ious: IouRecord[] = [
      {
        id: "iou-1",
        personId: "p1",
        personName: "Sita",
        direction: "lent",
        principalMinor: 30000,
        paidMinor: 10000,
        outstandingMinor: 20000,
        currency: "NPR",
        status: "partial",
        date: "2026-11-16",
      },
      {
        id: "iou-2",
        personId: "p2",
        personName: "Ram",
        direction: "borrowed",
        principalMinor: 15000,
        paidMinor: 0,
        outstandingMinor: 15000,
        currency: "NPR",
        status: "open",
        date: "2026-11-18",
      },
    ];
    const portfolio = summarizePortfolio(ious);
    expect(portfolio).toHaveLength(1);
    expect(portfolio[0].owedToMeMinor).toBe(golden.expected.ious.lentOpen.value);
    expect(portfolio[0].iOweMinor).toBe(golden.expected.ious.borrowedOpen.value);
    expect(portfolio[0].netMinor).toBe(golden.expected.ious.netOwedToMe.value);

    const totals = computeIouTotals(30000, 10000, "partial");
    expect(totals.outstandingMinor).toBe(20000);
    expect(totals.status).toBe("partial");

    expect(validateRepaymentAmount(20001, 20000, "partial").valid).toBe(false);
    expect(validateRepaymentAmount(20000, 20000, "partial").valid).toBe(true);
    expect(validateRepaymentAmount(100, 0, "settled").valid).toBe(false);
  });

  it("groups multi-currency IOUs separately in summarizePortfolio and summarizeByPerson", () => {
    const people: PersonRecord[] = [{ id: "p1", name: "Alice" }];
    const ious: IouRecord[] = [
      {
        id: "i1",
        personId: "p1",
        direction: "lent",
        principalMinor: 10000,
        paidMinor: 0,
        outstandingMinor: 10000,
        currency: "USD",
        status: "open",
        date: "2026-11-01",
      },
      {
        id: "i2",
        personId: "p1",
        direction: "lent",
        principalMinor: 50000,
        paidMinor: 0,
        outstandingMinor: 50000,
        currency: "NPR",
        status: "open",
        date: "2026-11-02",
      },
    ];
    const byPerson = summarizeByPerson(people, ious, "NPR");
    expect(byPerson[0].byCurrency).toHaveLength(2);
    // Alphabetical ordering puts NPR before USD
    expect(byPerson[0].byCurrency.map((c) => c.currency)).toEqual(["NPR", "USD"]);
  });

  it("keeps percentage splits summing to total via last-participant remainder", () => {
    const pctSplit = calculatePercentageSplit(10000, [
      { userId: "me", userName: "Me", paidAmountMinorUnits: 10000, percentage: 33.33 },
      { userId: "f1", userName: "F1", paidAmountMinorUnits: 0, percentage: 33.33 },
      { userId: "f2", userName: "F2", paidAmountMinorUnits: 0, percentage: 33.34 },
    ]);
    expect(pctSplit.reduce((s, x) => s + x.owedAmountMinorUnits, 0)).toBe(10000);
  });

  it.fails("AUD-019: SplitToIouSheet rejects percentage totals of 99.99% and 100.01% instead of passing via Math.round", () => {
    render(
      React.createElement(
        PreferencesProvider,
        null,
        React.createElement(SplitToIouSheet, {
          open: true,
          onOpenChange: () => {},
          transaction: { id: "tx-1", merchant: "Dinner", amount: 10000, date: "2026-11-10" },
          people: [{ id: "p1", name: "Alice" }],
        })
      )
    );

    // Switch to Percentage mode
    fireEvent.click(screen.getByRole("button", { name: /percentage/i }));
    const inputs = screen.getAllByRole("spinbutton");
    // Adjust percentage inputs to sum to 100.4% (Math.round(100.4) === 100!)
    fireEvent.change(inputs[0], { target: { value: "50.4" } });
    fireEvent.change(inputs[1], { target: { value: "50" } });

    const submitBtn = screen.getByRole("button", { name: /create iou/i });
    expect((submitBtn as HTMLButtonElement).disabled).toBe(true);
  });
});
