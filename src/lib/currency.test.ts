import { describe, it, expect } from 'vitest';
import { formatCompactAxisTick, formatMoney, getCurrencySymbol, MASKED_MONEY_INLINE, redactMonetaryText } from './currency';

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

  it('masks formatted money when privacy mode is enabled', () => {
    expect(formatMoney(123456, { currency: 'USD', privacy: true })).toBe(MASKED_MONEY_INLINE);
    expect(formatMoney(-990000, { currency: 'NPR', showSign: true, privacy: true })).toBe(MASKED_MONEY_INLINE);
  });

  it('redacts monetary amounts in prose while keeping percentages and counts', () => {
    const prose = 'Possible duplicate charge: $450.00 at Starbucks (15% above 2,400 average) within 24 hours.';
    const redacted = redactMonetaryText(prose);
    expect(redacted).not.toContain('450');
    expect(redacted).not.toContain('2,400');
    expect(redacted).toContain('15%');
    expect(redacted).toContain('24 hours');
    expect(redactMonetaryText('Total Rs. 12,34,567.89 saved across 3 goals (75.5%)')).toBe(
      'Total •••• saved across 3 goals (75.5%)'
    );
  });

  it('formats chart Y-axis ticks compactly for narrow viewports', () => {
    expect(formatCompactAxisTick(0, '$')).toBe('$0');
    expect(formatCompactAxisTick(75000, 'Rs.')).toBe('Rs. 75k');
    expect(formatCompactAxisTick(-1500, '$')).toBe('-$1.5k');
    expect(formatCompactAxisTick(2400000, 'Rs.')).toBe('Rs. 2.4M');
  });
});
