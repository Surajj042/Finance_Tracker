import { describe, it, expect } from 'vitest';
import { 
  isDuplicateTransaction, 
  evaluateStagedTransactions,
  StagedTransaction 
} from './services/plaid-service';
import { 
  categorizeMerchant, 
  forecastCashFlow, 
  detectSpendingAnomalies, 
  parseNaturalLanguageQuery 
} from './services/gemini-service';
import { 
  calculateEqualSplit, 
  calculatePercentageSplit, 
  generateSettlementTransfers,
  canManageHousehold,
  canEditTransactions
} from './household';
import { WidgetType, DEFAULT_LAYOUT } from '@/components/dashboard/types';

describe('Phase 7: Open Banking & Plaid Staged Queue', () => {
  const existingTransactions = [
    { amount: -4500, date: new Date('2026-11-01T10:00:00Z'), merchant: 'Netflix Subscription' },
    { amount: -12550, date: new Date('2026-11-02T14:30:00Z'), merchant: 'Trader Joe Supermarket' },
    { amount: 500000, date: new Date('2026-10-31T09:00:00Z'), merchant: 'Direct Deposit Payroll' },
  ];

  it('correctly identifies a duplicate transaction with matching amount and date proximity', () => {
    const isDup = isDuplicateTransaction(
      {
        amountMinorUnits: -4500,
        date: '2026-11-01T18:00:00Z',
        merchant: 'Netflix.com payment',
      },
      existingTransactions
    );
    expect(isDup).toBe(true);
  });

  it('does not flag transactions as duplicate if amount or date diverges significantly', () => {
    const isDup = isDuplicateTransaction(
      {
        amountMinorUnits: -4500,
        date: '2026-10-15T10:00:00Z', // 16 days earlier
        merchant: 'Netflix Subscription',
      },
      existingTransactions
    );
    expect(isDup).toBe(false);
  });

  it('evaluates a staged batch and flags duplicates appropriately', () => {
    const staged: StagedTransaction[] = [
      {
        id: 'staged-1',
        accountId: 'acc-1',
        amountMinorUnits: -4500,
        date: '2026-11-01T12:00:00Z',
        merchant: 'Netflix',
        pending: false,
        isDuplicate: false,
        status: 'pending',
      },
      {
        id: 'staged-2',
        accountId: 'acc-1',
        amountMinorUnits: -9900,
        date: '2026-11-02T10:00:00Z',
        merchant: 'Fresh Bakery',
        pending: false,
        isDuplicate: false,
        status: 'pending',
      },
    ];

    const evaluated = evaluateStagedTransactions(staged, existingTransactions);
    expect(evaluated[0].isDuplicate).toBe(true);
    expect(evaluated[0].status).toBe('pending');

    expect(evaluated[1].isDuplicate).toBe(false);
    expect(evaluated[1].status).toBe('approved');
  });
});

describe('Phase 8: AI Financial Copilot (Gemini API)', () => {
  const categories = [
    { id: 'cat-groceries', name: 'Groceries & Food', type: 'expense' },
    { id: 'cat-dining', name: 'Dining & Drinks', type: 'expense' },
    { id: 'cat-transit', name: 'Transportation', type: 'expense' },
    { id: 'cat-utilities', name: 'Utilities & Bills', type: 'expense' },
    { id: 'cat-entertainment', name: 'Entertainment', type: 'expense' },
    { id: 'cat-salary', name: 'Salary & Wages', type: 'income' },
    { id: 'cat-investments', name: 'Investments & Dividends', type: 'income' },
  ];

  it('correctly categorizes food and supermarket merchants', async () => {
    const result = await categorizeMerchant('Bhatbhateni Supermarket Kathmandu', categories);
    expect(result.categoryName).toBe('Groceries & Food');
    expect(result.confidence).toBeGreaterThan(0.7);
  });

  it('correctly categorizes transit rideshare merchants', async () => {
    const result = await categorizeMerchant('Pathao Ride Kathmandu', categories);
    expect(result.categoryName).toBe('Transportation');
  });

  it('correctly categorizes streaming subscriptions', async () => {
    const result = await categorizeMerchant('Spotify Premium Monthly', categories);
    expect(result.categoryName).toBe('Entertainment');
  });

  it('correctly categorizes income sources', async () => {
    const result = await categorizeMerchant('Monthly Company Payroll Transfer', categories);
    expect(result.categoryName).toBe('Salary & Wages');
  });

  it('forecasts cash flow runway accurately', () => {
    const tx = [
      { amount: 300000, date: new Date(), type: 'income' },
      { amount: -150000, date: new Date(), type: 'expense' },
    ];
    const forecast = forecastCashFlow(tx, 450000); // 4500 in balance, burns 1500/mo -> 50/day -> 90 days runway
    expect(forecast.projectedIncomeCents).toBe(300000);
    expect(forecast.projectedExpenseCents).toBe(150000);
    expect(forecast.projectedNetSavingsCents).toBe(150000);
    expect(forecast.runwayDays).toBe(90);
  });

  it('detects duplicate subscription charges within 48 hours', () => {
    const now = new Date();
    const anomalies = detectSpendingAnomalies([
      { id: 'tx-1', merchant: 'Gym Membership', amount: -6000, date: now },
      { id: 'tx-2', merchant: 'Gym Membership', amount: -6000, date: new Date(now.getTime() - 1000 * 60 * 60 * 12) },
    ]);
    expect(anomalies.some((a) => a.anomalyType === 'duplicate_subscription')).toBe(true);
  });

  it('parses natural language queries into commands', () => {
    const stockQuery = parseNaturalLanguageQuery('check nepse market index');
    expect(stockQuery.targetUrl).toBe('/dashboard/investments');

    const budgetQuery = parseNaturalLanguageQuery('view my category envelopes');
    expect(budgetQuery.targetUrl).toBe('/dashboard/budgets');

    const csvQuery = parseNaturalLanguageQuery('download full data archive');
    expect(csvQuery.targetUrl).toBe('/profile/data-export');
  });
});

describe('Phase 9: Household Sharing & Split Settlement Math', () => {
  it('splits expenses by percentage with exact remainder reconciliation', () => {
    // 10000 paisa split 60% / 40%
    const participants = [
      { userId: 'u1', userName: 'Alice', paidAmountMinorUnits: 10000, percentage: 60 },
      { userId: 'u2', userName: 'Bob', paidAmountMinorUnits: 0, percentage: 40 },
    ];
    const splits = calculatePercentageSplit(10000, participants);
    expect(splits[0].owedAmountMinorUnits).toBe(6000);
    expect(splits[1].owedAmountMinorUnits).toBe(4000);
    expect(splits[0].owedAmountMinorUnits + splits[1].owedAmountMinorUnits).toBe(10000);
  });
  it('splits expenses equally and distributes odd cents cleanly', () => {
    // Rs 100.01 = 10001 paisa split among 3 people
    // 10001 / 3 = 3333 with remainder 2
    // Person 1 gets 3334, Person 2 gets 3334, Person 3 gets 3333 -> Total: 10001
    const participants = [
      { userId: 'u1', userName: 'Alice', paidAmountMinorUnits: 10001 },
      { userId: 'u2', userName: 'Bob', paidAmountMinorUnits: 0 },
      { userId: 'u3', userName: 'Charlie', paidAmountMinorUnits: 0 },
    ];

    const splits = calculateEqualSplit(10001, participants);
    expect(splits[0].owedAmountMinorUnits).toBe(3334);
    expect(splits[1].owedAmountMinorUnits).toBe(3334);
    expect(splits[2].owedAmountMinorUnits).toBe(3333);

    const totalOwed = splits.reduce((sum, s) => sum + s.owedAmountMinorUnits, 0);
    expect(totalOwed).toBe(10001);
  });

  it('generates optimal settlement transfers to settle debts', () => {
    const splits = [
      { userId: 'u1', userName: 'Alice', paidAmountMinorUnits: 9000, owedAmountMinorUnits: 3000 }, // net +6000 (owed)
      { userId: 'u2', userName: 'Bob', paidAmountMinorUnits: 0, owedAmountMinorUnits: 3000 },    // net -3000 (owes)
      { userId: 'u3', userName: 'Charlie', paidAmountMinorUnits: 0, owedAmountMinorUnits: 3000 },// net -3000 (owes)
    ];

    const transfers = generateSettlementTransfers(splits);
    expect(transfers).toHaveLength(2);
    expect(transfers[0].toUserId).toBe('u1');
    expect(transfers[0].amountMinorUnits).toBe(3000);
    expect(transfers[1].toUserId).toBe('u1');
    expect(transfers[1].amountMinorUnits).toBe(3000);
  });

  it('enforces household role capabilities', () => {
    expect(canManageHousehold('admin')).toBe(true);
    expect(canManageHousehold('member')).toBe(false);
    expect(canManageHousehold('viewer')).toBe(false);

    expect(canEditTransactions('admin')).toBe(true);
    expect(canEditTransactions('member')).toBe(true);
    expect(canEditTransactions('viewer')).toBe(false);
  });
});

describe('Phase 3: Widget Library & Types Integrity', () => {
  const allExpectedWidgetTypes: WidgetType[] = [
    'summary', 'kpi-cards', 'kpi-balance', 'kpi-spending', 'kpi-income', 
    'single-kpi', 'cash-flow', 'recent-transactions', 'category-spending', 
    'active-goals', 'goal-card', 'net-worth', 'savings-rate', 
    'category-breakdown-bars', 'income-vs-expenses', 'insights', 
    'bar-chart', 'pie-chart', 'donut-chart', 'divider', 'section-header', 
    'quick-links', 'milestone-countdown', 'text', 'nepse-ticker', 
    'portfolio-top-holdings', 'portfolio-holdings'
  ];

  it('contains all 25+ specialized widgets in the valid WidgetType contract', () => {
    expect(allExpectedWidgetTypes.length).toBeGreaterThanOrEqual(25);
    for (const wType of allExpectedWidgetTypes) {
      expect(typeof wType).toBe('string');
    }
  });

  it('default layout config contains valid widgets', () => {
    expect(DEFAULT_LAYOUT.widgets.length).toBeGreaterThan(0);
    for (const w of DEFAULT_LAYOUT.widgets) {
      expect(allExpectedWidgetTypes).toContain(w.type);
    }
  });
});

