import { describe, it, expect } from 'vitest';
import { 
  resolveTransactionKind, 
  formatTransactionAmount, 
  getTransactionColors, 
  getTransactionCategoryName, 
  getTransactionIcon,
  filterCategoriesByType,
  resolveCategoryIdForType,
} from './transaction-utils';
import { ArrowRightLeft, Car } from 'lucide-react';

describe('Transaction Utilities', () => {
  it('resolves category names from both string and embedded-object shapes', () => {
    // FastAPI embeds the category relation as an object on raw transactions.
    const rawApiTx = { amount: -2500, type: 'expense', categoryId: 'cat-1', category: { id: 'cat-1', name: 'Groceries & Food' } };
    expect(getTransactionCategoryName(rawApiTx)).toBe('Groceries & Food');

    // Mapped pages pass a plain string.
    const mappedTx = { amount: -2500, type: 'expense', category: 'Groceries & Food' };
    expect(getTransactionCategoryName(mappedTx)).toBe('Groceries & Food');

    // Uncategorized/missing falls through to the generic labels.
    expect(getTransactionCategoryName({ amount: -2500, type: 'expense', category: null })).toBe('General');
    expect(getTransactionCategoryName({ amount: -2500, type: 'expense', category: { name: null } })).toBe('General');
  });

  it('correctly resolves transfer deduction and transfer income', () => {
    // Transfer deduction (outgoing leg)
    expect(resolveTransactionKind({ amount: -100000, type: 'transfer' })).toBe('transfer-deduction');
    expect(resolveTransactionKind({ amount: -1000, isTransfer: true })).toBe('transfer-deduction');

    // Transfer income (incoming leg)
    expect(resolveTransactionKind({ amount: 100000, type: 'transfer' })).toBe('transfer-income');
    expect(resolveTransactionKind({ amount: 1000, isTransfer: true })).toBe('transfer-income');
  });

  it('correctly resolves standard income and expense', () => {
    expect(resolveTransactionKind({ amount: 990000, type: 'income' })).toBe('income');
    expect(resolveTransactionKind({ amount: -5000, type: 'expense' })).toBe('expense');
  });

  it('formats transfer deduction to orange color scheme and negative sign', () => {
    const tx = { amount: -100000, type: 'transfer' };
    const amount = formatTransactionAmount(tx, { isMinorUnits: true });
    expect(amount.formatted).toBe('-Rs. 1,000.00');
    expect(amount.sign).toBe('-');

    const colors = getTransactionColors(tx);
    expect(colors.text).toContain('text-orange-500');
    expect(colors.iconBg).toContain('text-orange-500');
  });

  it('formats transfer income to emerald color scheme and positive sign', () => {
    const tx = { amount: 100000, type: 'transfer' };
    const amount = formatTransactionAmount(tx, { isMinorUnits: true });
    expect(amount.formatted).toBe('+Rs. 1,000.00');
    expect(amount.sign).toBe('+');

    const colors = getTransactionColors(tx);
    expect(colors.text).toContain('text-emerald-500');
  });

  it('formats standard expense with negative sign and rose color scheme', () => {
    const tx = { amount: -100000, type: 'expense' };
    const amount = formatTransactionAmount(tx, { isMinorUnits: true });
    expect(amount.formatted).toBe('-Rs. 1,000.00');

    const colors = getTransactionColors(tx);
    expect(colors.text).toContain('text-rose-500');
  });

  it('resolves category name for transfers as "Transfer"', () => {
    const transferTx = { amount: -100000, type: 'transfer', categoryId: null };
    expect(getTransactionCategoryName(transferTx)).toBe('Transfer');
  });

  it('resolves category name from categories list for regular transactions', () => {
    const categories = [{ id: 'cat-1', name: 'Petrol', icon: 'Car' }];
    const tx = { amount: -5000, type: 'expense', categoryId: 'cat-1' };
    expect(getTransactionCategoryName(tx, categories)).toBe('Petrol');
    expect(getTransactionIcon(tx, categories)).toBe(Car);
  });

  it('resolves transfer icon to ArrowRightLeft', () => {
    const transferTx = { amount: -100000, type: 'transfer' };
    expect(getTransactionIcon(transferTx)).toBe(ArrowRightLeft);
  });

  it('filters categories strictly by transaction type and resolves valid defaults', () => {
    const categories = [
      { id: 'inc-1', name: 'Salary', type: 'income' },
      { id: 'exp-1', name: 'Food', type: 'expense' },
      { id: 'tr-1', name: 'Transfer', type: 'transfer' },
    ];

    expect(filterCategoriesByType(categories, 'expense').map((c) => c.id)).toEqual(['exp-1']);
    expect(filterCategoriesByType(categories, 'income').map((c) => c.id)).toEqual(['inc-1']);
    expect(filterCategoriesByType(categories, 'transfer').map((c) => c.id)).toEqual(['tr-1']);

    expect(resolveCategoryIdForType(categories, 'income', 'exp-1')).toBe('inc-1');
    expect(resolveCategoryIdForType(categories, 'expense', 'exp-1')).toBe('exp-1');
    expect(resolveCategoryIdForType(categories, 'transfer', 'inc-1')).toBe('tr-1');
  });

  it('resolves custom transfer category name when assigned', () => {
    const categories = [{ id: 'tr-1', name: 'Account Transfer', type: 'transfer' }];
    const tx = { amount: -10000, type: 'transfer', categoryId: 'tr-1' };
    expect(getTransactionCategoryName(tx, categories)).toBe('Account Transfer');
  });
});
