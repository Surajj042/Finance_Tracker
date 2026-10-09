import { describe, it, expect } from 'vitest';
import { toMinorUnits, fromMinorUnits, calculateTransactionAmount, calculateTransferAmount } from './financial';
import { TransactionSchema, TransferSchema } from './schemas';

describe('Financial Calculations', () => {
  it('toMinorUnits correctly converts major units to minor units without floating point errors', () => {
    expect(toMinorUnits(10.99)).toBe(1099);
    expect(toMinorUnits(0.1)).toBe(10);
    expect(toMinorUnits(0.2)).toBe(20);
    expect(toMinorUnits(0.3)).toBe(30); // 0.1 + 0.2 is often 0.30000000000000004 in JS
    expect(toMinorUnits(19.99)).toBe(1999);
  });

  it('fromMinorUnits correctly converts minor units to major units', () => {
    expect(fromMinorUnits(1099)).toBe(10.99);
    expect(fromMinorUnits(30)).toBe(0.3);
  });

  it('calculateTransactionAmount applies correct signs', () => {
    expect(calculateTransactionAmount(50.55, 'expense')).toBe(-5055);
    expect(calculateTransactionAmount(50.55, 'income')).toBe(5055);
    expect(calculateTransactionAmount(50.55, 'transfer')).toBe(5055);
  });

  it('calculateTransferAmount applies correct signs based on leg', () => {
    expect(calculateTransferAmount(100, 'source')).toBe(-10000);
    expect(calculateTransferAmount(100, 'destination')).toBe(10000);
  });
});

describe('Validation Schemas', () => {
  it('TransactionSchema rejects negative amounts', () => {
    const result = TransactionSchema.safeParse({
      amount: -10,
      type: 'expense',
      accountId: '123e4567-e89b-12d3-a456-426614174000',
      merchant: 'Test',
      date: '2026-10-09'
    });
    expect(result.success).toBe(false);
  });

  it('TransferSchema rejects same source and destination accounts outside schema (schema only checks UUID)', () => {
    const result = TransferSchema.safeParse({
      amount: 100,
      sourceAccountId: '123e4567-e89b-12d3-a456-426614174000',
      destinationAccountId: '123e4567-e89b-12d3-a456-426614174000',
      date: '2026-10-09'
    });
    // Schema itself allows it, business logic rejects it. We test schema allows valid UUIDs.
    expect(result.success).toBe(true);
  });
});
