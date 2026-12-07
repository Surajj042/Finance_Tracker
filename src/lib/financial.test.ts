import { describe, it, expect } from 'vitest';
import { 
  toMinorUnits, 
  fromMinorUnits, 
  parseUserAmount,
  calculateTransactionAmount, 
  calculateTransferAmount,
  calculateSavingsRate,
  calculateBudgetRemaining,
  calculateGoalProgress,
  calculateNextRecurringDate,
  getUTCMonthRange,
  dateOnlyToLocalNoonISO,
  parseDateInput,
} from './financial';
import { TransactionSchema, TransferSchema, AccountSchema, BudgetSchema, GoalSchema } from './schemas';

describe('Financial Calculations - Minor Unit Math', () => {
  it('toMinorUnits correctly converts major units to minor units without floating point errors', () => {
    expect(toMinorUnits(10.99)).toBe(1099);
    expect(toMinorUnits(0.1)).toBe(10);
    expect(toMinorUnits(0.2)).toBe(20);
    expect(toMinorUnits(0.1 + 0.2)).toBe(30); // 0.1 + 0.2 is 0.30000000000000004 in raw IEEE 754
    expect(toMinorUnits(19.99)).toBe(1999);
    // Epsilon precision test: 1.005 * 100 is 100.49999999999999 in raw IEEE 754 float
    expect(toMinorUnits(1.005)).toBe(101);
    expect(toMinorUnits(1.004)).toBe(100);
    expect(toMinorUnits(-1.005)).toBe(-101);
    expect(toMinorUnits(0)).toBe(0);
    expect(toMinorUnits(NaN)).toBe(0);
    expect(toMinorUnits(Infinity)).toBe(0);
  });

  it('fromMinorUnits correctly converts minor units to major units', () => {
    expect(fromMinorUnits(1099)).toBe(10.99);
    expect(fromMinorUnits(30)).toBe(0.3);
    expect(fromMinorUnits(0)).toBe(0);
    expect(fromMinorUnits(-500)).toBe(-5.0);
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

describe('User Input Parsing (parseUserAmount)', () => {
  it('parses standard numbers and strings', () => {
    expect(parseUserAmount(1234.56)).toBe(1234.56);
    expect(parseUserAmount("1234.56")).toBe(1234.56);
    expect(parseUserAmount("500")).toBe(500);
  });

  it('parses thousands separators with commas correctly without cutting off digits', () => {
    expect(parseUserAmount("1,234.56")).toBe(1234.56);
    expect(parseUserAmount("12,34,567.89")).toBe(1234567.89); // Indian/Nepali lakh
    expect(parseUserAmount("25,000")).toBe(25000);
  });

  it('strips currency symbols cleanly', () => {
    expect(parseUserAmount("$1,500.00")).toBe(1500.00);
    expect(parseUserAmount("Rs. 50,000")).toBe(50000);
    expect(parseUserAmount("Rs 1,000")).toBe(1000);
    expect(parseUserAmount("€99.99")).toBe(99.99);
    expect(parseUserAmount("₹15,000")).toBe(15000);
    expect(parseUserAmount("£250.50")).toBe(250.50);
  });

  it('parses European comma decimals', () => {
    expect(parseUserAmount("1.234,56")).toBe(1234.56);
    expect(parseUserAmount("123,45")).toBe(123.45);
  });

  it('handles empty, null, and whitespace inputs safely', () => {
    expect(parseUserAmount("")).toBe(0);
    expect(parseUserAmount("   ")).toBe(0);
    expect(parseUserAmount(null)).toBe(0);
    expect(parseUserAmount(undefined)).toBe(0);
  });
});

describe('Savings Rate & Budget Calculations', () => {
  it('calculateSavingsRate computes correct percentage and handles zero/negative income', () => {
    // Normal: $5,000 income, $3,000 expenses -> 40.0%
    expect(calculateSavingsRate(500000, 300000)).toBe(40.0);
    // Zero income -> 0%
    expect(calculateSavingsRate(0, 100000)).toBe(0);
    // Negative cash flow (expenses > income) clamped to 0%
    expect(calculateSavingsRate(200000, 300000, true)).toBe(0);
    // Unclamped negative savings rate
    expect(calculateSavingsRate(200000, 300000, false)).toBe(-50.0);
    // NaN / Infinity protection
    expect(calculateSavingsRate(-100, 200)).toBe(0);
  });

  it('calculateBudgetRemaining computes exact integer balances and overspend flags', () => {
    // Budget $1,000, Spent $650 -> Remaining $350, 65% spent
    const b1 = calculateBudgetRemaining(100000, 65000);
    expect(b1.remainingCents).toBe(35000);
    expect(b1.overspentCents).toBe(0);
    expect(b1.percentSpent).toBe(65);
    expect(b1.isOverBudget).toBe(false);

    // Over budget: Budget $500, Spent $600 -> Remaining -$100, Overspent $100, 120% spent, isOverBudget true
    const b2 = calculateBudgetRemaining(50000, 60000);
    expect(b2.remainingCents).toBe(-10000);
    expect(b2.overspentCents).toBe(10000);
    expect(b2.percentSpent).toBe(120);
    expect(b2.isOverBudget).toBe(true);

    // Zero budget
    const b3 = calculateBudgetRemaining(0, 10000);
    expect(b3.remainingCents).toBe(-10000);
    expect(b3.overspentCents).toBe(10000);
    expect(b3.percentSpent).toBe(0);
    expect(b3.isOverBudget).toBe(true);
  });

  it('calculateGoalProgress computes exact milestone status', () => {
    // Target $10,000, Current $4,500 -> 45%, remaining $5,500, not completed
    const g1 = calculateGoalProgress(1000000, 450000);
    expect(g1.percent).toBe(45);
    expect(g1.remainingCents).toBe(550000);
    expect(g1.isCompleted).toBe(false);

    // Goal met: Target $5,000, Current $5,000
    const g2 = calculateGoalProgress(500000, 500000);
    expect(g2.percent).toBe(100);
    expect(g2.remainingCents).toBe(0);
    expect(g2.isCompleted).toBe(true);

    // Goal exceeded: Target $5,000, Current $6,000 -> clamped at 100%, remaining 0, isCompleted true
    const g3 = calculateGoalProgress(500000, 600000);
    expect(g3.percent).toBe(100);
    expect(g3.remainingCents).toBe(0);
    expect(g3.isCompleted).toBe(true);
  });
});

describe('Date Boundaries & Recurring Schedule Calculations', () => {
  it('calculateNextRecurringDate advances daily, weekly, monthly and yearly correctly', () => {
    const base = new Date(Date.UTC(2026, 0, 15)); // 2026-01-15

    const daily = calculateNextRecurringDate(base, 'daily');
    expect(daily.toISOString()).toBe('2026-01-16T00:00:00.000Z');

    const weekly = calculateNextRecurringDate(base, 'weekly');
    expect(weekly.toISOString()).toBe('2026-01-22T00:00:00.000Z');

    const monthly = calculateNextRecurringDate(base, 'monthly');
    expect(monthly.toISOString()).toBe('2026-02-15T00:00:00.000Z');

    const yearly = calculateNextRecurringDate(base, 'yearly');
    expect(yearly.toISOString()).toBe('2027-01-15T00:00:00.000Z');
  });

  it('calculateNextRecurringDate preserves month-end anchor days (Jan 31 -> Feb 28 -> Mar 31)', () => {
    const anchor = new Date(Date.UTC(2026, 0, 31)); // Jan 31, 2026

    // From Jan 31 -> Feb 28 (2026 non-leap year)
    const feb = calculateNextRecurringDate(anchor, 'monthly', anchor);
    expect(feb.getUTCFullYear()).toBe(2026);
    expect(feb.getUTCMonth()).toBe(1); // Feb
    expect(feb.getUTCDate()).toBe(28);

    // From Feb 28 -> Mar 31 (recovers day 31 from anchor!)
    const mar = calculateNextRecurringDate(feb, 'monthly', anchor);
    expect(mar.getUTCFullYear()).toBe(2026);
    expect(mar.getUTCMonth()).toBe(2); // Mar
    expect(mar.getUTCDate()).toBe(31);

    // From Mar 31 -> Apr 30 (30 days in April)
    const apr = calculateNextRecurringDate(mar, 'monthly', anchor);
    expect(apr.getUTCFullYear()).toBe(2026);
    expect(apr.getUTCMonth()).toBe(3); // Apr
    expect(apr.getUTCDate()).toBe(30);

    // From Apr 30 -> May 31 (recovers day 31!)
    const may = calculateNextRecurringDate(apr, 'monthly', anchor);
    expect(may.getUTCFullYear()).toBe(2026);
    expect(may.getUTCMonth()).toBe(4); // May
    expect(may.getUTCDate()).toBe(31);
  });

  it('calculateNextRecurringDate handles leap year Feb 29 cleanly', () => {
    const leapAnchor = new Date(Date.UTC(2024, 1, 29)); // Feb 29, 2024 (leap year)
    
    // In 2025 (non-leap year), it becomes Feb 28, not Mar 1
    const nextYear = calculateNextRecurringDate(leapAnchor, 'yearly', leapAnchor);
    expect(nextYear.getUTCFullYear()).toBe(2025);
    expect(nextYear.getUTCMonth()).toBe(1); // Feb
    expect(nextYear.getUTCDate()).toBe(28);

    // In 2028 (leap year), it lands back on Feb 29!
    const year2027 = new Date(Date.UTC(2027, 1, 28));
    const leap2028 = calculateNextRecurringDate(year2027, 'yearly', leapAnchor);
    expect(leap2028.getUTCFullYear()).toBe(2028);
    expect(leap2028.getUTCMonth()).toBe(1); // Feb
    expect(leap2028.getUTCDate()).toBe(29);
  });

  it('getUTCMonthRange produces exact start and end timestamps', () => {
    // November 2026 (month index 10)
    const { start, end } = getUTCMonthRange(2026, 10);
    expect(start.toISOString()).toBe('2026-11-01T00:00:00.000Z');
    expect(end.toISOString()).toBe('2026-11-30T23:59:59.999Z');

    // February 2024 (leap year, month index 1)
    const leapFeb = getUTCMonthRange(2024, 1);
    expect(leapFeb.start.toISOString()).toBe('2024-02-01T00:00:00.000Z');
    expect(leapFeb.end.toISOString()).toBe('2024-02-29T23:59:59.999Z');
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

    // Normal amount passes with merchant
    expect(TransactionSchema.safeParse({
      amount: 150.75,
      type: 'expense',
      accountId: validUuid,
      merchant: 'Coffee Shop',
      date: '2026-10-09'
    }).success).toBe(true);

    // Merchant / payee is optional — passes without merchant
    expect(TransactionSchema.safeParse({
      amount: 150.75,
      type: 'expense',
      accountId: validUuid,
      date: '2026-10-09'
    }).success).toBe(true);
  });

  it('TransferSchema guards against amounts exceeding $20M and identical accounts', () => {
    const sourceUuid = '123e4567-e89b-12d3-a456-426614174000';
    const destUuid = '987e6543-e21b-12d3-a456-426614174999';

    // Amount exceeding limit
    expect(TransferSchema.safeParse({
      amount: 30_000_000,
      sourceAccountId: sourceUuid,
      destinationAccountId: destUuid,
      date: '2026-10-09'
    }).success).toBe(false);

    // Same source and destination account
    expect(TransferSchema.safeParse({
      amount: 500,
      sourceAccountId: sourceUuid,
      destinationAccountId: sourceUuid,
      date: '2026-10-09'
    }).success).toBe(false);

    // Valid transfer
    expect(TransferSchema.safeParse({
      amount: 500,
      sourceAccountId: sourceUuid,
      destinationAccountId: destUuid,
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


describe('Date-only parsing', () => {
  it('anchors calendar dates at local noon so the same day renders everywhere', () => {
    const iso = dateOnlyToLocalNoonISO('2026-11-12');
    const parsed = new Date(iso);
    expect(parsed.getFullYear()).toBe(2026);
    expect(parsed.getMonth()).toBe(10);
    expect(parsed.getDate()).toBe(12);
    expect(parsed.getHours()).toBe(12);
  });

  it('passes non-calendar strings through untouched', () => {
    expect(dateOnlyToLocalNoonISO('2026-11-12T08:30:00.000Z')).toBe('2026-11-12T08:30:00.000Z');
  });

  it('parseDateInput still anchors server-side calendar strings at 12:00 UTC', () => {
    expect(parseDateInput('2026-11-12').toISOString()).toBe('2026-11-12T12:00:00.000Z');
    expect(parseDateInput('11/12/2026').toISOString()).toBe('2026-11-12T12:00:00.000Z');
  });
});
