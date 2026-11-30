import { describe, it, expect } from 'vitest';
import {
  calculateEqualSplit,
  calculatePercentageSplit,
  generateSettlementTransfers,
  canManageHousehold,
  canEditTransactions
} from './household';
import { DEFAULT_LAYOUT, DEFAULT_LAYOUT_MOBILE } from '@/components/dashboard/types';

/**
 * Phase 7 (Open Banking) and Phase 8 (AI Copilot) logic migrated to the
 * FastAPI backend - covered by backend/tests (parity + service suites).
 * This suite covers the client-side Phase 9 helpers.
 */

describe('Phase 9: Household Split & Settlement Engine', () => {
  it('splits an amount equally with exact remainder distribution', () => {
    // 10001 paisa among 3 people: remainder 2 -> 3334 + 3334 + 3333
    const splits = calculateEqualSplit(10001, [
      { userId: 'a', userName: 'A', paidAmountMinorUnits: 10001 },
      { userId: 'b', userName: 'B', paidAmountMinorUnits: 0 },
      { userId: 'c', userName: 'C', paidAmountMinorUnits: 0 },
    ]);
    const total = splits.reduce((sum, s) => sum + s.owedAmountMinorUnits, 0);
    expect(total).toBe(10001);
    expect(splits[0].owedAmountMinorUnits).toBe(3334);
    expect(splits[1].owedAmountMinorUnits).toBe(3334);
    expect(splits[2].owedAmountMinorUnits).toBe(3333);
  });

  it('keeps the last participant exact for percentage splits', () => {
    const splits = calculatePercentageSplit(10000, [
      { userId: 'a', userName: 'A', paidAmountMinorUnits: 7000, percentage: 70 },
      { userId: 'b', userName: 'B', paidAmountMinorUnits: 3000, percentage: 30 },
    ]);
    const total = splits.reduce((sum, s) => sum + s.owedAmountMinorUnits, 0);
    expect(total).toBe(10000);
    expect(splits[0].owedAmountMinorUnits).toBe(7000);
    expect(splits[1].owedAmountMinorUnits).toBe(3000);
  });

  it('generates minimal settlement transfers between creditors and debtors', () => {
    const splits = [
      { userId: 'a', userName: 'A', paidAmountMinorUnits: 9000, owedAmountMinorUnits: 3000 },
      { userId: 'b', userName: 'B', paidAmountMinorUnits: 0, owedAmountMinorUnits: 3000 },
      { userId: 'c', userName: 'C', paidAmountMinorUnits: 0, owedAmountMinorUnits: 3000 },
    ];
    const transfers = generateSettlementTransfers(splits);
    expect(transfers).toHaveLength(2);
    expect(transfers[0].fromUserId).toBe('b');
    expect(transfers[0].toUserId).toBe('a');
    const total = transfers.reduce((sum, t) => sum + t.amountMinorUnits, 0);
    expect(total).toBe(6000);
  });

  it('enforces household role permissions', () => {
    expect(canManageHousehold('admin')).toBe(true);
    expect(canManageHousehold('member')).toBe(false);
    expect(canManageHousehold('viewer')).toBe(false);
    expect(canEditTransactions('admin')).toBe(true);
    expect(canEditTransactions('member')).toBe(true);
    expect(canEditTransactions('viewer')).toBe(false);
  });
});

describe('Phase 9: Widget Contract Stability', () => {
  it('exposes the default dashboard layout with valid widget configs', () => {
    expect(Array.isArray(DEFAULT_LAYOUT.widgets)).toBe(true);
    expect(DEFAULT_LAYOUT.widgets.length).toBeGreaterThan(0);
    for (const widget of DEFAULT_LAYOUT.widgets) {
      expect(widget.id).toBeTruthy();
      expect(typeof widget.type).toBe('string');
      expect(['small', 'medium', 'large', 'full']).toContain(widget.size);
    }
  });

  it('keeps quick-add, one-tap-presets, and cycle-progress out of default layouts', () => {
    const optionalTypes = new Set(['quick-add', 'one-tap-presets', 'cycle-progress']);
    for (const layout of [DEFAULT_LAYOUT, DEFAULT_LAYOUT_MOBILE]) {
      for (const widget of layout.widgets) {
        expect(optionalTypes.has(widget.type)).toBe(false);
      }
    }
  });
});
