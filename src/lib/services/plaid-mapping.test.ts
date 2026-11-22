import { describe, expect, it } from "vitest";
import { mapPlaidTransactionToLedger } from "./plaid-service";

describe("mapPlaidTransactionToLedger", () => {
  it("maps Plaid outflows to negative expense amounts", () => {
    const row = mapPlaidTransactionToLedger("user-1", "account-1", {
      transaction_id: "plaid-tx-1",
      account_id: "plaid-acc-1",
      amount: 12.34,
      date: "2026-11-12",
      name: "Coffee Shop",
      merchant_name: "Coffee Shop",
      pending: false,
    });

    expect(row.amount).toBe(-1234);
    expect(row.type).toBe("expense");
    expect(row.plaidTransactionId).toBe("plaid-tx-1");
    expect(row.date.toISOString()).toBe("2026-11-12T12:00:00.000Z");
  });

  it("maps Plaid inflows to positive income amounts and falls back to name", () => {
    const row = mapPlaidTransactionToLedger("user-1", "account-1", {
      transaction_id: "plaid-tx-2",
      account_id: "plaid-acc-1",
      amount: -50,
      date: "2026-11-13",
      name: "Payroll",
      merchant_name: null,
      pending: false,
    });

    expect(row.amount).toBe(5000);
    expect(row.type).toBe("income");
    expect(row.merchant).toBe("Payroll");
  });
});
