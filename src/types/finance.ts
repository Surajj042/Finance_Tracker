/**
 * Entity types — JSON shapes returned by the FastAPI backend (camelCase,
 * dates as ISO strings). Mirrors the pre-migration Drizzle types so the UI
 * keeps working unchanged. Amounts are integer minor units.
 */

export interface Profile {
  id: string
  email: string
  currency: string
  themePreference: string
  fullName?: string | null
  avatarUrl?: string | null
  phone?: string | null
  country?: string | null
  timezone?: string | null
  bio?: string | null
  preferences: Record<string, unknown>
  createdAt: string
  updatedAt: string
}

export interface Account {
  id: string
  userId: string
  name: string
  type: string
  balance: number
  currency?: string
  institution?: string | null
  creditLimit?: number | null
  isArchived: boolean
  plaidItemId?: string | null
  plaidAccountId?: string | null
  createdAt: string
  updatedAt: string
}

export interface Category {
  id: string
  userId: string
  name: string
  type: 'income' | 'expense' | 'transfer' | string
  icon?: string | null
  color?: string | null
  createdAt: string
}

export interface Transaction {
  id: string
  userId: string
  accountId: string
  categoryId?: string | null
  amount: number // signed minor units
  type: 'income' | 'expense' | 'transfer' | string
  date: string
  merchant?: string | null
  notes?: string | null
  status: string
  transferGroupId?: string | null
  recurringId?: string | null
  plaidTransactionId?: string | null
  createdAt: string
  updatedAt: string
  account?: { id: string; name: string; type: string } | null
  category?: { id: string; name: string; type: string; icon?: string | null; color?: string | null } | null
}

export interface Budget {
  id: string
  userId: string
  categoryId: string
  amount: number
  period: 'monthly' | 'weekly' | string
  createdAt: string
  updatedAt: string
  spent?: number
}

export interface SavingsGoal {
  id: string
  userId: string
  categoryId?: string | null
  name: string
  description?: string | null
  targetAmount: number
  currentAmount: number
  deadline?: string | null
  status: 'active' | 'paused' | 'archived' | 'completed' | string
  createdAt: string
  updatedAt: string
}

export interface RecurringTransaction {
  id: string
  userId: string
  accountId: string
  categoryId?: string | null
  amount: number
  type: string
  frequency: 'daily' | 'weekly' | 'monthly' | 'yearly' | string
  startDate: string
  endDate?: string | null
  nextDate: string
  status: string
  merchant?: string | null
  notes?: string | null
  createdAt: string
  updatedAt: string
}

export interface RecurringExecution {
  id: string
  recurringId: string
  status: string
  errorMessage?: string | null
  executedAt: string
  scheduledFor: string
}

export interface Portfolio {
  id: string
  userId: string
  name: string
  description?: string | null
  isDefault: boolean
  createdAt: string
  updatedAt: string
}

export interface PortfolioHolding {
  id: string
  portfolioId: string
  userId: string
  symbol: string
  companyName: string
  sector?: string | null
  quantity: number
  avgBuyPrice: number
  totalInvested: number
  broker?: string | null
  notes?: string | null
  createdAt: string
  updatedAt: string
}

export interface PortfolioTransaction {
  id: string
  holdingId?: string | null
  portfolioId: string
  userId: string
  type: 'buy' | 'sell' | string
  symbol: string
  quantity: number
  price: number
  fees: number
  totalAmount: number
  realizedPnl: number
  transactionDate: string
  notes?: string | null
  createdAt: string
}

export interface PortfolioSnapshot {
  id: string
  portfolioId: string
  userId: string
  date: string
  totalInvested: number
  currentValue: number
  unrealizedPnl: number
  realizedPnl: number
  createdAt: string
}

export interface Watchlist {
  id: string
  userId: string
  name: string
  description?: string | null
  createdAt: string
  updatedAt: string
}

export interface WatchlistItem {
  id: string
  watchlistId: string
  userId: string
  symbol: string
  companyName?: string | null
  sector?: string | null
  targetBuyPrice?: number | null
  targetSellPrice?: number | null
  addedAt: string
}

export interface MonthlyFlow {
  year: number
  month: number // 0-11
  incomeCents: number
  expenseCents: number
}

export interface DailyFlow {
  date: string // YYYY-MM-DD
  incomeCents: number
  expenseCents: number
}

export interface DailyBreakdownFlow extends DailyFlow {
  accountId: string | null
  categoryId: string | null
}

export interface MonthlyBreakdownFlow extends MonthlyFlow {
  accountId: string | null
  categoryId: string | null
}

export interface DashboardAggregates {
  monthlyFlows: MonthlyFlow[]
  investmentFlows: MonthlyFlow[]
  dailyFlows: DailyFlow[]
  monthlyBreakdowns?: MonthlyBreakdownFlow[]
  dailyBreakdowns?: DailyBreakdownFlow[]
  accountEarliestDates?: Record<string, string>
  dailyWindowStart?: string | null
  fxRates?: Record<string, number>
  earliestTransactionDate: string | null
}

/** Combined payload of GET /api/v1/dashboard/data */
export interface DashboardData {
  accounts: Account[]
  categories: Category[]
  transactions: Transaction[]
  goals: SavingsGoal[]
  profile: Profile | null
  layout: DashboardLayoutPayload | null
  /** Tablet-specific saved layout (null until the user customizes on a tablet). */
  layoutTablet?: DashboardLayoutPayload | null
  /** Phone-specific saved layout (null until the user customizes on a phone). */
  layoutMobile?: DashboardLayoutPayload | null
  holdings: PortfolioHolding[]
  aggregates: DashboardAggregates
  presets?: import('@/lib/presets').PresetItem[]
}

export interface DashboardLayoutPayload {
  version?: number
  items?: unknown[]
  widgets?: unknown[]
  [key: string]: unknown
}

export interface ReportData {
  yearlyData: { 
    month: string; 
    year?: number;
    period?: string;
    income: number; 
    expense: number; 
    netSavings?: number;
    netWorth: number; 
    savingsRate: number 
  }[]
  categoryRankings: { category: string; amount: number; percentage: number; trend: string }[]
  insights: { text: string; positive: boolean }[]
  keyMetrics: {
    netIncome: number
    netIncomeTrend: number
    totalSpending: number
    expenseTrend: number
    savingsRate: number
    savingsRateTrend: number
    avgSpending: number
    avgSpendingTrend: number
    nwChange: number
    nwTrend: number
  }
  isCustomCycle?: boolean
  cycleStartDay?: number
  activeCycleLabel?: string
}
