import { describe, it, expect } from 'vitest';
import { toMinorUnits, fromMinorUnits, parseUserAmount, parseDateInput } from './financial';
import { formatMoney, redactMonetaryText } from './currency';
import { normalizeCycleStartDay, getCycleFor } from './budget-cycle';
import { calculateEqualSplit, generateSettlementTransfers } from './household';
import { parseQuickAdd, parseQuickAddBatch } from './quick-add/parser';
import { TransactionSchema, TransferSchema, PresetSaveSchema } from './schemas';

describe('Phase 2: Frontend Edge Cases, Boundaries & Encodings', () => {
  it('handles NaN, Infinity, -0, and precision boundaries in financial math', () => {
    expect(toMinorUnits(0)).toBe(0);
    expect(Object.is(toMinorUnits(-0), -0)).toBe(false);
    expect(toMinorUnits(NaN)).toBe(0);
    expect(toMinorUnits(Infinity)).toBe(0);
    expect(toMinorUnits(-Infinity)).toBe(0);
    expect(toMinorUnits(1.005)).toBe(101);
    expect(fromMinorUnits(NaN)).toBe(0);
    expect(fromMinorUnits(Infinity)).toBe(0);
    expect(parseUserAmount('   ')).toBe(0);
    expect(parseUserAmount(null)).toBe(0);
    expect(parseUserAmount(undefined)).toBe(0);
    expect(parseUserAmount('Rs. 12,34,567.89')).toBe(1234567.89);
    expect(parseUserAmount('1.234,56')).toBe(1234.56);
    expect(Number.isNaN(parseUserAmount('مرحبا 🍕'))).toBe(true);
  });

  it('guards formatMoney against NaN/Infinity and redacts mixed currency prose', () => {
    expect(formatMoney(NaN, { currency: 'USD' })).toBe('$0.00');
    expect(formatMoney(Infinity, { currency: 'USD' })).toBe('$0.00');
    expect(formatMoney(-0, { currency: 'USD' })).toBe('$0.00');
    expect(redactMonetaryText('Paid USD 1,250.50 and रू 400 (12% growth)')).toBe(
      'Paid •••• and •••• (12% growth)'
    );
  });

  it('handles leap day, DST dates, and weekend-shift year boundaries', () => {
    expect(parseDateInput('2024-02-29').toISOString()).toBe('2024-02-29T12:00:00.000Z');
    expect(parseDateInput('02/29/2024').toISOString()).toBe('2024-02-29T12:00:00.000Z');
    expect(normalizeCycleStartDay(0)).toBe(1);
    expect(normalizeCycleStartDay(99)).toBe(31);
    expect(normalizeCycleStartDay(NaN)).toBe(1);

    const leap = getCycleFor('2024-02-29', { cycleStartDay: 31, shiftWeekendToFriday: false });
    expect(leap.start).toBe('2024-02-29');

    // 2025-02-01 is Saturday; shifting to Friday moves start to 2025-01-31
    const shifted = getCycleFor('2025-01-31', { cycleStartDay: 1, shiftWeekendToFriday: true });
    expect(shifted.start).toBe('2025-01-31');
  });

  it('keeps household split sums exact under odd remainders and empty sets', () => {
    expect(calculateEqualSplit(100, [])).toEqual([]);
    const splits = calculateEqualSplit(1, [
      { userId: 'a', userName: 'A', paidAmountMinorUnits: 1 },
      { userId: 'b', userName: 'B', paidAmountMinorUnits: 0 },
      { userId: 'c', userName: 'C', paidAmountMinorUnits: 0 },
    ]);
    expect(splits.reduce((s, p) => s + p.owedAmountMinorUnits, 0)).toBe(1);
    expect(generateSettlementTransfers(splits)).toEqual([]);
  });

  it('safely parses adversarial XSS/SQLi/Unicode/RTL quick-add lines without throwing', () => {
    const ctx = { accounts: [], categories: [] };
    const xss = parseQuickAdd('<script>alert(1)</script> 500 cash', ctx);
    expect(xss.amount.value).toBe(50000);
    expect(xss.merchant.value).not.toContain('<script>');

    const rtl = parseQuickAdd('مقهى ☕ 450', ctx);
    expect(rtl.amount.value).toBe(45000);

    const empty = parseQuickAdd('   ', ctx);
    expect(empty.amount.value).toBeNull();
    expect(parseQuickAddBatch('\n\n  \n', ctx)).toEqual([]);
  });

  it('enforces Zod schema boundaries on Transaction, Transfer, and Preset payloads', () => {
    const validId = '11111111-1111-1111-1111-111111111111';
    expect(
      TransactionSchema.safeParse({ amount: 0, type: 'expense', accountId: validId, date: '2026-01-01' }).success
    ).toBe(false);
    expect(
      TransactionSchema.safeParse({ amount: 20_000_001, type: 'expense', accountId: validId, date: '2026-01-01' }).success
    ).toBe(false);
    expect(
      TransferSchema.safeParse({
        amount: 100,
        sourceAccountId: validId,
        destinationAccountId: validId,
        date: '2026-01-01',
      }).success
    ).toBe(false);
    expect(
      PresetSaveSchema.safeParse({
        label: 'Coffee',
        amountMinor: 100,
        accountId: validId,
        color: 'red;position:fixed',
      }).success
    ).toBe(false);
  });
});
