import { profiles, accounts, categories, transactions, budgets, savingsGoals, recurringTransactions, recurringExecutions } from '@/db/schema'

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
