/**
 * Multi-Currency and Number Formatting Engine for FinSpace
 */

export interface CurrencyConfig {
  code: string;
  symbol: string;
  name: string;
  position: 'before' | 'after';
  space: boolean;
  defaultDecimals: number;
}

export const DEFAULT_CURRENCY = 'NPR';

export const SUPPORTED_CURRENCIES: Record<string, CurrencyConfig> = {
  USD: { code: 'USD', symbol: '$', name: 'US Dollar', position: 'before', space: false, defaultDecimals: 2 },
  EUR: { code: 'EUR', symbol: '€', name: 'Euro', position: 'before', space: false, defaultDecimals: 2 },
  GBP: { code: 'GBP', symbol: '£', name: 'British Pound', position: 'before', space: false, defaultDecimals: 2 },
  JPY: { code: 'JPY', symbol: '¥', name: 'Japanese Yen', position: 'before', space: false, defaultDecimals: 0 },
  NPR: { code: 'NPR', symbol: 'Rs.', name: 'Nepalese Rupee', position: 'before', space: true, defaultDecimals: 2 },
  INR: { code: 'INR', symbol: '₹', name: 'Indian Rupee', position: 'before', space: false, defaultDecimals: 2 },
  CAD: { code: 'CAD', symbol: 'CA$', name: 'Canadian Dollar', position: 'before', space: false, defaultDecimals: 2 },
  AUD: { code: 'AUD', symbol: 'A$', name: 'Australian Dollar', position: 'before', space: false, defaultDecimals: 2 },
};

export const MASKED_MONEY_INLINE = '••••';
export const MASKED_MONEY_DISPLAY = '••••••';

export interface FormatMoneyOptions {
  currency?: string;
  numberFormatting?: 'comma' | 'period' | 'space' | 'indian' | string;
  decimalPrecision?: number | string;
  showSign?: boolean;
  absolute?: boolean;
  privacy?: boolean;
}

/**
 * Returns currency symbol for a given currency code. Defaults to Rs. (NPR) when omitted.
 */
export function getCurrencySymbol(currencyCode: string = DEFAULT_CURRENCY): string {
  const normalized = currencyCode?.toUpperCase() || DEFAULT_CURRENCY;
  return SUPPORTED_CURRENCIES[normalized]?.symbol || '$';
}

/**
 * Formats chart Y-axis values compactly (`$75k`, `Rs. 1.2M`) so narrow phone
 * charts don't clip tick labels against the left SVG boundary.
 */
export function formatCompactAxisTick(value: number, currencySymbol: string): string {
  if (!Number.isFinite(value)) return '';
  const sign = value < 0 ? '-' : '';
  const abs = Math.abs(value);
  const sep = currencySymbol.length > 1 ? ' ' : '';
  let formatted: string;
  if (abs >= 1_000_000) {
    const m = abs / 1_000_000;
    formatted = `${Number.isInteger(m) ? m : Number(m.toFixed(1))}M`;
  } else if (abs >= 1_000) {
    const k = abs / 1_000;
    formatted = `${Number.isInteger(k) ? k : Number(k.toFixed(1))}k`;
  } else {
    formatted = `${Math.round(abs)}`;
  }
  return `${sign}${currencySymbol}${sep}${formatted}`;
}

/**
 * Formats a raw number according to number formatting rule and decimal precision.
 */
function formatNumberPart(
  value: number,
  formatRule: string = 'comma',
  decimals: number = 2
): string {
  const fixedStr = Math.abs(value).toFixed(decimals);
  const [integerPart, decimalPart] = fixedStr.split('.');

  let formattedInteger: string;

  if (formatRule === 'indian') {
    // Indian Numbering System: e.g. 12,34,567
    const lastThree = integerPart.slice(-3);
    const otherNumbers = integerPart.slice(0, -3);
    if (otherNumbers !== '') {
      formattedInteger = otherNumbers.replace(/\B(?=(\d{2})+(?!\d))/g, ',') + ',' + lastThree;
    } else {
      formattedInteger = lastThree;
    }
  } else if (formatRule === 'period') {
    // European style: dots for thousands, comma for decimal
    formattedInteger = integerPart.replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  } else if (formatRule === 'space') {
    // International space style: e.g. 1 234 567
    formattedInteger = integerPart.replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
  } else {
    // Standard US comma style: e.g. 1,234,567
    formattedInteger = integerPart.replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  }

  if (decimals === 0 || !decimalPart) {
    return formattedInteger;
  }

  const decimalSeparator = formatRule === 'period' ? ',' : '.';
  return `${formattedInteger}${decimalSeparator}${decimalPart}`;
}

/**
 * Primary formatting function accepting minor units (integer cents).
 */
export function formatMoney(
  cents: number,
  options: FormatMoneyOptions = {}
): string {
  if (options.privacy) {
    return MASKED_MONEY_INLINE;
  }

  const safeCents = Number.isFinite(cents) ? cents : 0;

  const {
    currency = DEFAULT_CURRENCY,
    numberFormatting = 'comma',
    decimalPrecision,
    showSign = false,
    absolute = false
  } = options;

  const config = SUPPORTED_CURRENCIES[currency.toUpperCase()] || SUPPORTED_CURRENCIES[DEFAULT_CURRENCY];
  const decimals = decimalPrecision !== undefined 
    ? Number(decimalPrecision) 
    : config.defaultDecimals;

  const majorUnits = safeCents / 100;
  const absValue = Math.abs(majorUnits);
  const numPart = formatNumberPart(absValue, numberFormatting, decimals);

  const symbol = config.symbol;
  const space = config.space ? ' ' : '';
  const renderedAmount = config.position === 'after'
    ? `${numPart}${space}${symbol}`
    : `${symbol}${space}${numPart}`;

  if (absolute) {
    return renderedAmount;
  }

  if (showSign) {
    const sign = majorUnits >= 0 ? '+' : '-';
    return `${sign}${renderedAmount}`;
  }

  return majorUnits < 0 ? `-${renderedAmount}` : renderedAmount;
}

/**
 * Redacts monetary amounts inside freeform prose (AI insights, forecast narratives,
 * anomaly explanations, chat responses) while keeping percentages, dates, and small counts intact.
 */
export function redactMonetaryText(text: string): string {
  if (!text) return text;
  return text
    // Currency symbol + number (e.g. $185.00, -$47.06, Rs. 1,234.56, रू 500, ₹12,34,567)
    .replace(
      /(?:[+-]\s*)?(?:CA\$|A\$|Rs\.?|रू|[$€£¥₹])\s*\d[\d,]*(?:\.\d+)?/gi,
      MASKED_MONEY_INLINE
    )
    // ISO currency code paired with a number (e.g. USD 1,234.56 or 1,234.56 NPR)
    .replace(
      /\b(?:USD|EUR|GBP|JPY|NPR|INR|CAD|AUD)\s+\d[\d,]*(?:\.\d+)?\b/gi,
      MASKED_MONEY_INLINE
    )
    .replace(
      /\b\d[\d,]*(?:\.\d+)?\s+(?:USD|EUR|GBP|JPY|NPR|INR|CAD|AUD)\b/gi,
      MASKED_MONEY_INLINE
    )
    // Comma-grouped monetary totals without currency prefix (e.g. 5,200 or 12,34,567.89)
    .replace(/(?<![\w.-])[+-]?\d{1,3}(?:,\d{2,3})+(?:\.\d+)?(?![%\wx])/g, MASKED_MONEY_INLINE)
    // Bare 2-decimal monetary figures (e.g. 450.00 in anomaly explanations), excluding % or x ratios
    .replace(/(?<![\w.-])[+-]?\d+\.\d{2}(?![%\dx])/g, MASKED_MONEY_INLINE);
}
