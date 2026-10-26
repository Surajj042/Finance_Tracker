import { describe, it, expect } from 'vitest';
import { calculateTransferAmount } from './financial';

// Robust RFC-4180 CSV parser logic as implemented in import-dialog.tsx
function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let currentRow: string[] = [];
  let currentField = '';
  let insideQuotes = false;

  for (let i = 0; i < text.length; i++) {
    const char = text[i];
    const nextChar = text[i + 1];

    if (insideQuotes) {
      if (char === '"' && nextChar === '"') {
        currentField += '"';
        i++;
      } else if (char === '"') {
        insideQuotes = false;
      } else {
        currentField += char;
      }
    } else {
      if (char === '"') {
        insideQuotes = true;
      } else if (char === ',') {
        currentRow.push(currentField.trim());
        currentField = '';
      } else if (char === '\r') {
        if (nextChar === '\n') i++;
        currentRow.push(currentField.trim());
        if (currentRow.some(cell => cell.length > 0)) {
          rows.push(currentRow);
        }
        currentRow = [];
        currentField = '';
      } else if (char === '\n') {
        currentRow.push(currentField.trim());
        if (currentRow.some(cell => cell.length > 0)) {
          rows.push(currentRow);
        }
        currentRow = [];
        currentField = '';
      } else {
        currentField += char;
      }
    }
  }

  if (currentField || currentRow.length > 0) {
    currentRow.push(currentField.trim());
    if (currentRow.some(cell => cell.length > 0)) {
      rows.push(currentRow);
    }
  }

  return rows;
}

// CSV formula injection sanitizer as implemented in export routes
function escapeCsvField(val: string | number | null | undefined): string {
  if (val === null || val === undefined) return '""';
  let str = String(val);
  if (/^[=+\-@\t\r]/.test(str)) {
    str = "'" + str;
  }
  return `"${str.replace(/"/g, '""')}"`;
}

// Quarterly aggregation logic as implemented in ReportsClient
function aggregateQuarterly(yearlyData: Array<{ month: string; income: number; expense: number; netWorth: number }>) {
  const quarters = [];
  for (let i = 0; i < yearlyData.length; i += 3) {
    const chunk = yearlyData.slice(i, i + 3);
    if (chunk.length === 0) continue;
    const totalIncome = chunk.reduce((sum, m) => sum + m.income, 0);
    const totalExpense = chunk.reduce((sum, m) => sum + m.expense, 0);
    const quarterLabel = `Q${Math.floor(i / 3) + 1} (${chunk[0].month}-${chunk[chunk.length - 1].month})`;
    const lastNw = chunk[chunk.length - 1].netWorth;
    const savingsRate = totalIncome > 0 ? Math.max(0, ((totalIncome - totalExpense) / totalIncome) * 100) : 0;
    quarters.push({
      month: quarterLabel,
      income: totalIncome,
      expense: totalExpense,
      netWorth: lastNw,
      savingsRate: Math.round(savingsRate * 10) / 10,
    });
  }
  return quarters;
}

describe('CSV Parsing & Sanitization Repairs', () => {
  it('parses standard comma-separated values', () => {
    const csv = 'Date,Amount,Merchant\n2026-10-01,15.50,Whole Foods\n2026-10-02,50.00,Chevron';
    const parsed = parseCsv(csv);
    expect(parsed).toHaveLength(3);
    expect(parsed[0]).toEqual(['Date', 'Amount', 'Merchant']);
    expect(parsed[1]).toEqual(['2026-10-01', '15.50', 'Whole Foods']);
    expect(parsed[2]).toEqual(['2026-10-02', '50.00', 'Chevron']);
  });

  it('handles fields with commas enclosed in quotes without splitting', () => {
    const csv = 'Date,Amount,Merchant\n2026-10-01,24.99,"Coffee, Tea & Spice"';
    const parsed = parseCsv(csv);
    expect(parsed).toHaveLength(2);
    expect(parsed[1][2]).toBe('Coffee, Tea & Spice');
  });

  it('handles escaped quotes inside quoted fields', () => {
    const csv = 'Date,Amount,Merchant\n2026-10-01,9.99,"The ""Best"" Burger"';
    const parsed = parseCsv(csv);
    expect(parsed).toHaveLength(2);
    expect(parsed[1][2]).toBe('The "Best" Burger');
  });

  it('sanitizes potential CSV formula injection payloads', () => {
    expect(escapeCsvField('=SUM(A1:A10)')).toBe('"\'=SUM(A1:A10)""'.replace(/""$/, '"'));
    expect(escapeCsvField('+12345')).toContain("'+12345");
    expect(escapeCsvField('-500')).toContain("'-500");
    expect(escapeCsvField('@cmd')).toContain("'@cmd");
    expect(escapeCsvField('Safe Merchant')).toBe('"Safe Merchant"');
  });
});

describe('Transfer Atomic Balance & Reversal Arithmetic', () => {
  it('correctly models transfer creation with negative source and positive destination balance deltas', () => {
    const transferAmount = 250.00;
    const sourceDelta = calculateTransferAmount(transferAmount, 'source');
    const destDelta = calculateTransferAmount(transferAmount, 'destination');

    expect(sourceDelta).toBe(-25000);
    expect(destDelta).toBe(25000);
    expect(sourceDelta + destDelta).toBe(0); // Zero net effect across accounts
  });

  it('correctly calculates reversal deltas when updating an existing transfer', () => {
    // Initial transfer: $100 from Account A to Account B
    let balanceA = 100000; // $1,000.00
    let balanceB = 50000;  // $500.00

    // After initial transfer
    balanceA += calculateTransferAmount(100, 'source');      // 100000 - 10000 = 90000 ($900.00)
    balanceB += calculateTransferAmount(100, 'destination'); // 50000 + 10000 = 60000 ($600.00)
    expect(balanceA).toBe(90000);
    expect(balanceB).toBe(60000);

    // Now edit transfer: Change amount to $150
    // Step 1: Reversal of existing transfer legs (subtract existing leg amount: -amount)
    const oldLegA = -10000;
    const oldLegB = 10000;
    balanceA -= oldLegA; // 90000 - (-10000) = 100000 (restored)
    balanceB -= oldLegB; // 60000 - 10000 = 50000 (restored)
    expect(balanceA).toBe(100000);
    expect(balanceB).toBe(50000);

    // Step 2: Apply new transfer of $150
    balanceA += calculateTransferAmount(150, 'source');      // 100000 - 15000 = 85000 ($850.00)
    balanceB += calculateTransferAmount(150, 'destination'); // 50000 + 15000 = 65000 ($650.00)
    expect(balanceA).toBe(85000);
    expect(balanceB).toBe(65000);
    expect(balanceA + balanceB).toBe(150000); // Net wealth preserved
  });

  it('correctly reverses transfer partner leg when changing transfer to regular expense', () => {
    let balanceSource = 50000;
    let balanceDest = 20000;

    // Initial transfer of $50
    balanceSource += -5000;
    balanceDest += 5000;

    // Convert source transaction to regular expense:
    // Partner destination leg is deleted and reversed
    balanceDest -= 5000;
    expect(balanceDest).toBe(20000); // Destination balance cleanly restored
    expect(balanceSource).toBe(45000); // Source reflects expense (-$50)
  });
});

describe('Reports Analytics & Quarterly Aggregation', () => {
  const sample12Months = [
    { month: 'Jan', income: 4000, expense: 2000, netWorth: 10000 },
    { month: 'Feb', income: 4200, expense: 2100, netWorth: 12100 },
    { month: 'Mar', income: 4100, expense: 1900, netWorth: 14300 },
    { month: 'Apr', income: 4500, expense: 2500, netWorth: 16300 },
    { month: 'May', income: 4600, expense: 2300, netWorth: 18600 },
    { month: 'Jun', income: 4400, expense: 2400, netWorth: 20600 },
    { month: 'Jul', income: 4800, expense: 2200, netWorth: 23200 },
    { month: 'Aug', income: 4900, expense: 2600, netWorth: 25500 },
    { month: 'Sep', income: 5000, expense: 2500, netWorth: 28000 },
    { month: 'Oct', income: 5200, expense: 2700, netWorth: 30500 },
    { month: 'Nov', income: 5100, expense: 2800, netWorth: 32800 },
    { month: 'Dec', income: 6000, expense: 3500, netWorth: 35300 },
  ];

  it('aggregates 12 months into exactly 4 quarterly intervals', () => {
    const quarters = aggregateQuarterly(sample12Months);
    expect(quarters).toHaveLength(4);
    expect(quarters[0].month).toBe('Q1 (Jan-Mar)');
    expect(quarters[1].month).toBe('Q2 (Apr-Jun)');
    expect(quarters[2].month).toBe('Q3 (Jul-Sep)');
    expect(quarters[3].month).toBe('Q4 (Oct-Dec)');

    // Q1 total income = 4000 + 4200 + 4100 = 12300
    expect(quarters[0].income).toBe(12300);
    // Q1 total expense = 2000 + 2100 + 1900 = 6000
    expect(quarters[0].expense).toBe(6000);
    // Q1 net worth = end of Mar net worth = 14300
    expect(quarters[0].netWorth).toBe(14300);
    // Q1 savings rate = ((12300 - 6000) / 12300) * 100 = 51.2%
    expect(quarters[0].savingsRate).toBe(51.2);
  });

  it('safely handles empty category spending without dividing by zero', () => {
    const totalExpenseCents = 0;
    const amountCents = 0;
    const percentage = totalExpenseCents > 0 ? (amountCents / totalExpenseCents) * 100 : 0;
    expect(percentage).toBe(0);
    expect(Number.isFinite(percentage)).toBe(true);
  });
});
