import { describe, it, expect } from "vitest";
import {
  buildPersonTimeline,
  buildReminderMessage,
  buildShareUrls,
  computeIouTotals,
  getDueBadge,
  isIouTransactionType,
  summarizeByPerson,
  summarizePortfolio,
  validateRepaymentAmount,
  type IouRecord,
  type PersonRecord,
} from "./ious";

const ram: PersonRecord = {
  id: "p1",
  name: "Ram",
  contact: "+977-9800000001",
  avatarColor: "#5B8CFF",
};

const sita: PersonRecord = {
  id: "p2",
  name: "Sita",
  contact: null,
  avatarColor: "#38BDF8",
};

describe("IOU & Lending pure math, validation, reminders, and multi-currency summaries", () => {
  it("computes outstanding balance and status transitions for lent/partial/settled", () => {
    // Lend 5,000 -> open
    expect(computeIouTotals(500000, 0)).toEqual({
      principalMinor: 500000,
      paidMinor: 0,
      outstandingMinor: 500000,
      status: "open",
      progressPct: 0,
    });

    // Receive 2,000 -> 3,000 outstanding, partial (40%)
    expect(computeIouTotals(500000, 200000)).toEqual({
      principalMinor: 500000,
      paidMinor: 200000,
      outstandingMinor: 300000,
      status: "partial",
      progressPct: 40,
    });

    // Receive remaining 3,000 -> 0 outstanding, settled (100%)
    expect(computeIouTotals(500000, 500000)).toEqual({
      principalMinor: 500000,
      paidMinor: 500000,
      outstandingMinor: 0,
      status: "settled",
      progressPct: 100,
    });
  });

  it("enforces overpayment guard and closed status checks", () => {
    expect(validateRepaymentAmount(0, 300000, "partial").valid).toBe(false);
    expect(validateRepaymentAmount(-100, 300000, "partial").valid).toBe(false);
    expect(validateRepaymentAmount(300001, 300000, "partial")).toEqual({
      valid: false,
      error: "Repayment cannot exceed the remaining outstanding balance.",
    });
    expect(validateRepaymentAmount(300000, 300000, "partial")).toEqual({
      valid: true,
    });
    expect(validateRepaymentAmount(100, 0, "settled").valid).toBe(false);
    expect(validateRepaymentAmount(100, 300000, "forgiven").valid).toBe(false);
  });

  it("identifies IOU cash transaction types strictly for spending exclusion", () => {
    expect(isIouTransactionType("iou_lend")).toBe(true);
    expect(isIouTransactionType("iou_borrow")).toBe(true);
    expect(isIouTransactionType("iou_repayment")).toBe(true);
    expect(isIouTransactionType("expense")).toBe(false);
    expect(isIouTransactionType("income")).toBe(false);
    expect(isIouTransactionType("transfer")).toBe(false);
  });

  it("summarizes multi-currency IOUs cleanly without cross-currency mixing", () => {
    const ious: IouRecord[] = [
      {
        id: "i1",
        personId: "p1",
        person: ram,
        direction: "lent",
        principalMinor: 500000,
        paidMinor: 250000,
        outstandingMinor: 250000,
        currency: "NPR",
        date: "2026-11-20T12:00:00Z",
        status: "partial",
        payments: [],
      },
      {
        id: "i2",
        personId: "p2",
        person: sita,
        direction: "borrowed",
        principalMinor: 4000,
        paidMinor: 0,
        outstandingMinor: 4000,
        currency: "USD",
        date: "2026-11-22T12:00:00Z",
        status: "open",
        payments: [],
      },
      {
        id: "i3",
        personId: "p2",
        person: sita,
        direction: "lent",
        principalMinor: 10000,
        paidMinor: 10000,
        outstandingMinor: 0,
        currency: "USD",
        date: "2026-11-01T12:00:00Z",
        status: "settled",
        payments: [],
      },
    ];

    expect(summarizePortfolio(ious)).toEqual([
      { currency: "NPR", owedToMeMinor: 250000, iOweMinor: 0, netMinor: 250000 },
      { currency: "USD", owedToMeMinor: 0, iOweMinor: 4000, netMinor: -4000 },
    ]);

    const perPerson = summarizeByPerson([ram, sita], ious, "USD");
    expect(perPerson[0].primaryCurrency).toBe("NPR");
    expect(perPerson[0].primaryNetMinor).toBe(250000);
    expect(perPerson[1].primaryCurrency).toBe("USD");
    expect(perPerson[1].primaryNetMinor).toBe(-4000);
  });

  it("computes due-soon, overdue, and snoozed badges accurately", () => {
    expect(
      getDueBadge({ status: "open", dueDate: "2026-11-24", snoozedUntil: null }, "2026-11-26")
    ).toEqual({ kind: "overdue", daysOverdue: 2, label: "2 days overdue" });

    expect(
      getDueBadge({ status: "open", dueDate: "2026-11-26", snoozedUntil: null }, "2026-11-26")
    ).toEqual({ kind: "due_today", label: "Due today" });

    expect(
      getDueBadge({ status: "partial", dueDate: "2026-11-28", snoozedUntil: null }, "2026-11-26")
    ).toEqual({ kind: "due_soon", daysUntil: 2, label: "Due in 2 days" });

    expect(
      getDueBadge(
        { status: "open", dueDate: "2026-11-24", snoozedUntil: "2026-11-29" },
        "2026-11-26"
      )
    ).toEqual({ kind: "snoozed", label: "Snoozed until 2026-11-29" });
  });

  it("builds friendly and neutral reminder messages and share URLs", () => {
    const friendly = buildReminderMessage({
      personName: "Ram",
      amountMinor: 250000,
      currency: "NPR",
      direction: "lent",
      note: "Lunch",
      tone: "friendly",
    });
    expect(friendly).toContain("Hey Ram!");
    expect(friendly).toContain("Rs. 2,500.00");
    expect(friendly).toContain('for "Lunch"');

    const neutral = buildReminderMessage({
      personName: "Ram",
      amountMinor: 250000,
      currency: "NPR",
      direction: "lent",
      tone: "neutral",
    });
    expect(neutral).toContain("Hi Ram,");
    expect(neutral).toContain("Rs. 2,500.00");

    const urls = buildShareUrls({ contact: ram.contact, message: friendly });
    expect(urls.smsHref.startsWith("sms:+9779800000001?body=")).toBe(true);
    expect(urls.whatsappHref.startsWith("https://wa.me/9779800000001?text=")).toBe(true);
  });

  it("builds chronological per-person timeline including partial repayments", () => {
    const ious: IouRecord[] = [
      {
        id: "i1",
        personId: "p1",
        person: ram,
        direction: "lent",
        principalMinor: 500000,
        paidMinor: 200000,
        outstandingMinor: 300000,
        currency: "NPR",
        date: "2026-11-20T10:00:00Z",
        status: "partial",
        payments: [
          {
            id: "pay1",
            iouId: "i1",
            amountMinor: 200000,
            date: "2026-11-24T10:00:00Z",
            note: "Bank transfer",
          },
        ],
      },
    ];
    const events = buildPersonTimeline(ious);
    expect(events).toHaveLength(2);
    expect(events[0].kind).toBe("payment");
    expect(events[1].kind).toBe("created");
  });
});
