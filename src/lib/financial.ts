export function toMinorUnits(amount: number): number {
  if (!Number.isFinite(amount)) return 0;
  // Use Number.EPSILON to guarantee clean floating-point rounding (e.g. 1.005 * 100)
  const sign = amount < 0 ? -1 : 1;
  return sign * Math.round((Math.abs(amount) + Number.EPSILON) * 100);
}

export function fromMinorUnits(amount: number): number {
  if (!Number.isFinite(amount)) return 0;
  return amount / 100;
}

export function calculateTransactionAmount(amount: number, type: 'income' | 'expense' | 'transfer'): number {
  const minorUnits = toMinorUnits(amount);
  if (type === 'expense') {
    return -Math.abs(minorUnits);
  } else if (type === 'income') {
    return Math.abs(minorUnits);
  }
  return minorUnits;
}

export function calculateTransferAmount(amount: number, leg: 'source' | 'destination'): number {
  const minorUnits = toMinorUnits(amount);
  return leg === 'source' ? -Math.abs(minorUnits) : Math.abs(minorUnits);
}
