import { describe, it, expect } from 'vitest';
import { toMinorUnits, fromMinorUnits, calculateTransactionAmount, calculateTransferAmount } from './financial';
import { TransactionSchema, TransferSchema, AccountSchema, BudgetSchema, GoalSchema } from './schemas';

describe('Financial Calculations', () => {
  it('toMinorUnits correctly converts major units to minor units without floating point errors', () => {
    expect(toMinorUnits(10.99)).toBe(1099);
    expect(toMinorUnits(0.1)).toBe(10);
    expect(toMinorUnits(0.2)).toBe(20);
    expect(toMinorUnits(0.3)).toBe(30); // 0.1 + 0.2 is often 0.30000000000000004 in JS
    expect(toMinorUnits(19.99)).toBe(1999);
    // Epsilon precision test: 1.005 * 100 is 100.49999999999999 in raw IEEE 754 float
    expect(toMinorUnits(1.005)).toBe(101);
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

describe('Validation Schemas & Boundary Protection', () => {
  it('TransactionSchema rejects negative amounts and amounts exceeding $20M integer limits', () => {
    const validUuid = '123e4567-e89b-12d3-a456-426614174000';
    // Negative rejected
    expect(TransactionSchema.safeParse({
      amount: -10,
      type: 'expense',
      accountId: validUuid,
      date: '2026-10-09'
    }).success).toBe(false);

    // Overflow rejected (> $20M)
    expect(TransactionSchema.safeParse({
      amount: 25_000_000,
      type: 'expense',
      accountId: validUuid,
      date: '2026-10-09'
    }).success).toBe(false);

    // Finite / NaN rejected
    expect(TransactionSchema.safeParse({
      amount: Infinity,
      type: 'expense',
      accountId: validUuid,
      date: '2026-10-09'
    }).success).toBe(false);

    // Normal amount passes
    expect(TransactionSchema.safeParse({
      amount: 150.75,
      type: 'expense',
      accountId: validUuid,
      merchant: 'Coffee Shop',
      date: '2026-10-09'
    }).success).toBe(true);
  });

  it('TransferSchema guards against amounts exceeding $20M', () => {
    const validUuid = '123e4567-e89b-12d3-a456-426614174000';
    expect(TransferSchema.safeParse({
      amount: 30_000_000,
      sourceAccountId: validUuid,
      destinationAccountId: validUuid,
      date: '2026-10-09'
    }).success).toBe(false);

    expect(TransferSchema.safeParse({
      amount: 500,
      sourceAccountId: validUuid,
      destinationAccountId: validUuid,
      date: '2026-10-09'
    }).success).toBe(true);
  });

  it('BudgetSchema and GoalSchema validate boundaries correctly', () => {
    const validUuid = '123e4567-e89b-12d3-a456-426614174000';
    
    // Budget
    expect(BudgetSchema.safeParse({
      categoryId: validUuid,
      amount: 25_000_000
    }).success).toBe(false);

    expect(BudgetSchema.safeParse({
      categoryId: validUuid,
      amount: 500
    }).success).toBe(true);

    // Goal
    expect(GoalSchema.safeParse({
      name: 'Emergency Fund',
      targetAmount: 50_000_000,
      categoryId: validUuid
    }).success).toBe(false);

    expect(GoalSchema.safeParse({
      name: 'Emergency Fund',
      targetAmount: 10_000,
      categoryId: validUuid
    }).success).toBe(true);

    // Account
    expect(AccountSchema.safeParse({
      name: 'Main Checking',
      type: 'checking',
      balance: 25_000_000
    }).success).toBe(false);

    expect(AccountSchema.safeParse({
      name: 'Main Checking',
      type: 'checking',
      balance: 1000
    }).success).toBe(true);
  });
});
