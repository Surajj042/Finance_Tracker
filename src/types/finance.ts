import { 
  profiles, accounts, categories, transactions, budgets, savingsGoals, 
  recurringTransactions, recurringExecutions, portfolios, portfolioHoldings, 
  portfolioTransactions, portfolioSnapshots, watchlists, watchlistItems 
} from '@/db/schema'

export type Profile = typeof profiles.$inferSelect
export type Account = typeof accounts.$inferSelect
export type Category = typeof categories.$inferSelect
export type Transaction = typeof transactions.$inferSelect
export type TransactionWithRelations = typeof transactions.$inferSelect & {
  account?: Account
  category?: Category
}
export type Budget = typeof budgets.$inferSelect & { spent?: number }
export type SavingsGoal = typeof savingsGoals.$inferSelect
export type RecurringTransaction = typeof recurringTransactions.$inferSelect
export type RecurringExecution = typeof recurringExecutions.$inferSelect
export type Portfolio = typeof portfolios.$inferSelect
export type PortfolioHolding = typeof portfolioHoldings.$inferSelect
export type PortfolioTransaction = typeof portfolioTransactions.$inferSelect
export type PortfolioSnapshot = typeof portfolioSnapshots.$inferSelect
export type Watchlist = typeof watchlists.$inferSelect
export type WatchlistItem = typeof watchlistItems.$inferSelect
