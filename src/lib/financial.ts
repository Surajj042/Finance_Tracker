export function toMinorUnits(amount: number): number {
  return Math.round(amount * 100);
}

export function fromMinorUnits(amount: number): number {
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
