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

export interface FormatMoneyOptions {
  currency?: string;
  numberFormatting?: 'comma' | 'period' | 'space' | 'indian' | string;
  decimalPrecision?: number | string;
  showSign?: boolean;
  absolute?: boolean;
}

/**
 * Returns currency symbol for a given currency code. Defaults to '$'.
 */
export function getCurrencySymbol(currencyCode: string = 'USD'): string {
  const normalized = currencyCode?.toUpperCase() || 'USD';
  return SUPPORTED_CURRENCIES[normalized]?.symbol || '$';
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
  const {
    currency = 'USD',
    numberFormatting = 'comma',
    decimalPrecision,
    showSign = false,
    absolute = false
  } = options;

  const config = SUPPORTED_CURRENCIES[currency.toUpperCase()] || SUPPORTED_CURRENCIES.USD;
  const decimals = decimalPrecision !== undefined 
    ? Number(decimalPrecision) 
    : config.defaultDecimals;

  const majorUnits = cents / 100;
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
