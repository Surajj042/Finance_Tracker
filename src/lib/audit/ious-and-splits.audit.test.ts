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
import { IousClient } from "@/app/(workspace)/dashboard/ious/ious-client";
import { PreferencesProvider } from "@/components/providers/preferences-provider";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), refresh: vi.fn(), replace: vi.fn() }),
  usePathname: () => "/dashboard/ious",
}));

vi.mock("@/components/layout/nav-shell", () => ({
  useNavPlacement: () => ({ navPlacement: "side" }),
  useNavUser: () => ({ email: "user@example.com" }),
  useQuickActions: () => ({ openAddTransaction: vi.fn(), openAddGoal: vi.fn() }),
}));

vi.mock("@/components/layout/global-search", () => ({ GlobalSearch: () => null }));
vi.mock("@/components/layout/privacy-toggle", () => ({ PrivacyToggle: () => null }));
vi.mock("@/components/notifications/NotificationDropdown", () => ({ NotificationDropdown: () => null }));
vi.mock("@/components/layout/ProfileDropdown", () => ({ ProfileDropdown: () => null }));

vi.mock("@/app/(workspace)/dashboard/actions/iou-actions", () => ({
  createIouAction: vi.fn(),
  recordIouPaymentAction: vi.fn(),
  forgiveIouAction: vi.fn(),
  snoozeIouAction: vi.fn(),
  deleteIouAction: vi.fn().mockResolvedValue(undefined),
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
        person: { id: "p1", name: "Sita", avatarColor: "#5B8CFF" },
        direction: "lent",
        principalMinor: 30000,
        paidMinor: 10000,
        outstandingMinor: 20000,
        currency: "NPR",
        status: "partial",
        date: "2026-11-16",
        payments: [],
      },
      {
        id: "iou-2",
        personId: "p2",
        person: { id: "p2", name: "Ram", avatarColor: "#38BDF8" },
        direction: "borrowed",
        principalMinor: 15000,
        paidMinor: 0,
        outstandingMinor: 15000,
        currency: "NPR",
        status: "open",
        date: "2026-11-18",
        payments: [],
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
    const people: PersonRecord[] = [{ id: "p1", name: "Alice", avatarColor: "#5B8CFF" }];
    const ious: IouRecord[] = [
      {
        id: "i1",
        personId: "p1",
        person: { id: "p1", name: "Alice", avatarColor: "#5B8CFF" },
        direction: "lent",
        principalMinor: 10000,
        paidMinor: 0,
        outstandingMinor: 10000,
        currency: "USD",
        status: "open",
        date: "2026-11-01",
        payments: [],
      },
      {
        id: "i2",
        personId: "p1",
        person: { id: "p1", name: "Alice", avatarColor: "#5B8CFF" },
        direction: "lent",
        principalMinor: 50000,
        paidMinor: 0,
        outstandingMinor: 50000,
        currency: "NPR",
        status: "open",
        date: "2026-11-02",
        payments: [],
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

  it("AUD-019: SplitToIouSheet rejects percentage totals of 99.99% and 100.01% instead of passing via Math.round", () => {
    render(
      React.createElement(
        PreferencesProvider,
        null,
        React.createElement(SplitToIouSheet, {
          open: true,
          onOpenChange: () => {},
          transaction: { id: "tx-1", merchant: "Dinner", amount: 10000, date: "2026-11-10" },
          people: [{ id: "p1", name: "Alice", avatarColor: "#5B8CFF" }],
        })
      )
    );

    // Switch to Percentage mode
    fireEvent.click(screen.getByRole("button", { name: /percentage/i }));
    const inputs = screen.getAllByRole("spinbutton");
    const submitBtn = screen.getByRole("button", { name: /create 1 iou/i }) as HTMLButtonElement;

    // 100.4% (formerly passed via Math.round(100.4) === 100)
    fireEvent.change(inputs[0], { target: { value: "50.4" } });
    fireEvent.change(inputs[1], { target: { value: "50" } });
    expect(submitBtn.disabled).toBe(true);

    // 99.99% and 100.01% must also be rejected
    fireEvent.change(inputs[0], { target: { value: "49.99" } });
    fireEvent.change(inputs[1], { target: { value: "50" } });
    expect(submitBtn.disabled).toBe(true);

    fireEvent.change(inputs[0], { target: { value: "50.01" } });
    fireEvent.change(inputs[1], { target: { value: "50" } });
    expect(submitBtn.disabled).toBe(true);

    // Exact 100% passes
    fireEvent.change(inputs[0], { target: { value: "50" } });
    fireEvent.change(inputs[1], { target: { value: "50" } });
    expect(submitBtn.disabled).toBe(false);
  });

  it("AUD-013: IousClient ranks multi-currency persons by converted base value rather than raw minor units", () => {
    const AnyPreferencesProvider = PreferencesProvider as React.ComponentType<any>;
    const AnyIousClient = IousClient as unknown as React.ComponentType<Record<string, unknown>>;
    render(
      React.createElement(
        AnyPreferencesProvider,
        { initialPreferences: { currency: "NPR" } },
        React.createElement(AnyIousClient, {
          initialPeople: [
            { id: "alice", name: "Alice" },
            { id: "bob", name: "Bob" },
          ],
          initialIous: [
            {
              id: "i-usd",
              personId: "alice",
              person: { id: "alice", name: "Alice" },
              direction: "lent",
              principalMinor: 5000, // USD 50.00 == NPR 6,750.00
              paidMinor: 0,
              outstandingMinor: 5000,
              currency: "USD",
              status: "open",
              date: "2026-11-10",
              payments: [],
            },
            {
              id: "i-npr",
              personId: "bob",
              person: { id: "bob", name: "Bob" },
              direction: "lent",
              principalMinor: 200000, // NPR 2,000.00
              paidMinor: 0,
              outstandingMinor: 200000,
              currency: "NPR",
              status: "open",
              date: "2026-11-10",
              payments: [],
            },
          ],
          accounts: [],
          categories: [],
          fxRates: { NPR: 1, USD: 135 },
        })
      )
    );

    const cards = Array.from(document.querySelectorAll('[data-testid^="person-card-"]')).map((el) =>
      el.getAttribute("data-testid")
    );
    expect(cards).toEqual(["person-card-alice", "person-card-bob"]);
  });
});
