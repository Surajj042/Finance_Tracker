import { describe, it, expect } from 'vitest';
import { formatMoney, getCurrencySymbol } from './currency';

describe('Currency and Number Formatting', () => {
  it('formats standard USD correctly', () => {
    expect(formatMoney(123456, { currency: 'USD' })).toBe('$1,234.56');
    expect(formatMoney(-123456, { currency: 'USD' })).toBe('-$1,234.56');
    expect(formatMoney(123456, { currency: 'USD', showSign: true })).toBe('+$1,234.56');
  });

  it('formats EUR and GBP correctly', () => {
    expect(formatMoney(250000, { currency: 'EUR' })).toBe('€2,500.00');
    expect(formatMoney(9999, { currency: 'GBP' })).toBe('£99.99');
  });

  it('formats NPR and INR with proper symbols and spacing', () => {
    expect(formatMoney(50000, { currency: 'NPR' })).toBe('Rs. 500.00');
    expect(formatMoney(50000, { currency: 'INR' })).toBe('₹500.00');
  });

  it('formats JPY with 0 decimal places by default', () => {
    expect(formatMoney(500000, { currency: 'JPY' })).toBe('¥5,000');
  });

  it('handles custom number formatting styles', () => {
    // European style (period thousands, comma decimal)
    expect(formatMoney(123456789, { currency: 'EUR', numberFormatting: 'period' })).toBe('€1.234.567,89');

    // Space style
    expect(formatMoney(123456789, { currency: 'USD', numberFormatting: 'space' })).toBe('$1 234 567.89');

    // Indian style (lakhs & crores)
    expect(formatMoney(123456789, { currency: 'INR', numberFormatting: 'indian' })).toBe('₹12,34,567.89');
  });

  it('handles decimal precision override', () => {
    expect(formatMoney(123456, { currency: 'USD', decimalPrecision: 0 })).toBe('$1,235');
    expect(formatMoney(123400, { currency: 'USD', decimalPrecision: 0 })).toBe('$1,234');
  });

  it('returns currency symbol', () => {
    expect(getCurrencySymbol('USD')).toBe('$');
    expect(getCurrencySymbol('EUR')).toBe('€');
    expect(getCurrencySymbol('NPR')).toBe('Rs.');
    expect(getCurrencySymbol('INR')).toBe('₹');
    expect(getCurrencySymbol('unknown')).toBe('$');
  });
});
