import { pgTable, uuid, text, integer, bigint, timestamp, boolean, jsonb, index, uniqueIndex } from "drizzle-orm/pg-core";

// Users profile table extending Supabase Auth
export const profiles = pgTable("profiles", {
  id: uuid("id").primaryKey(), // References auth.users(id)
  email: text("email").notNull(),
  currency: text("currency").default("USD").notNull(),
  themePreference: text("theme_preference").default("system").notNull(),
  
  // Personal Info
  fullName: text("full_name"),
  avatarUrl: text("avatar_url"),
  phone: text("phone"),
  country: text("country").default("us"),
  timezone: text("timezone").default("UTC"),
  bio: text("bio"),
  
  // Preferences
  preferences: jsonb("preferences").default({}).notNull(),

  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at").defaultNow().notNull(),
});

export const plaidItems = pgTable("plaid_items", {
  id: uuid("id").primaryKey().defaultRandom(),
  userId: uuid("user_id").notNull().references(() => profiles.id, { onDelete: 'cascade' }),
  itemId: text("item_id").notNull(),
  institutionId: text("institution_id"),
  institutionName: text("institution_name"),
  accessTokenEncrypted: text("access_token_encrypted").notNull(),
  transactionsCursor: text("transactions_cursor"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at").defaultNow().notNull(),
}, (table) => [
  uniqueIndex("plaid_items_user_item_key").on(table.userId, table.itemId),
  index("plaid_items_user_id_idx").on(table.userId),
]);

export const accounts = pgTable("accounts", {
  id: uuid("id").primaryKey().defaultRandom(),
  userId: uuid("user_id").notNull().references(() => profiles.id, { onDelete: 'cascade' }),
  name: text("name").notNull(),
  type: text("type").notNull(), // checking, savings, credit, cash, investment
  balance: bigint("balance", { mode: 'number' }).notNull().default(0), // stored in minor units (e.g., cents)
  institution: text("institution"),
  creditLimit: bigint("credit_limit", { mode: 'number' }),
  isArchived: boolean("is_archived").default(false).notNull(),
  plaidItemId: uuid("plaid_item_id").references(() => plaidItems.id, { onDelete: 'set null' }),
  plaidAccountId: text("plaid_account_id"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at").defaultNow().notNull(),
}, (table) => [
  index("accounts_user_id_idx").on(table.userId),
  uniqueIndex("accounts_user_plaid_account_key").on(table.userId, table.plaidAccountId),
]);

export const categories = pgTable("categories", {
  id: uuid("id").primaryKey().defaultRandom(),
  userId: uuid("user_id").notNull().references(() => profiles.id, { onDelete: 'cascade' }),
  name: text("name").notNull(),
  type: text("type").notNull(), // income, expense
  icon: text("icon"),
  color: text("color"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
}, (table) => [
  index("categories_user_id_idx").on(table.userId),
]);

export const transactions = pgTable("transactions", {
  id: uuid("id").primaryKey().defaultRandom(),
  userId: uuid("user_id").notNull().references(() => profiles.id, { onDelete: 'cascade' }),
  accountId: uuid("account_id").notNull().references(() => accounts.id, { onDelete: 'cascade' }),
  categoryId: uuid("category_id").references(() => categories.id, { onDelete: 'set null' }), // null for transfers
  amount: bigint("amount", { mode: 'number' }).notNull(), // minor units, negative for expense, positive for income
  type: text("type").notNull(), // income, expense, transfer
  date: timestamp("date").notNull(),
  merchant: text("merchant"),
  notes: text("notes"),
  status: text("status").default("completed").notNull(), // pending, completed
  transferGroupId: uuid("transfer_group_id"), // links debit/credit pairs for transfers
  recurringId: uuid("recurring_id"), // null if one-time
  plaidTransactionId: text("plaid_transaction_id"), // dedupes Plaid sync imports
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at").defaultNow().notNull(),
}, (table) => [
  index("transactions_user_id_idx").on(table.userId),
  index("transactions_user_date_idx").on(table.userId, table.date),
  index("transactions_account_id_idx").on(table.accountId),
  index("transactions_category_id_idx").on(table.categoryId),
  index("transactions_transfer_group_id_idx").on(table.transferGroupId),
  index("transactions_recurring_id_idx").on(table.recurringId),
  uniqueIndex("transactions_user_plaid_transaction_key").on(table.userId, table.plaidTransactionId),
]);

export const budgets = pgTable("budgets", {
  id: uuid("id").primaryKey().defaultRandom(),
  userId: uuid("user_id").notNull().references(() => profiles.id, { onDelete: 'cascade' }),
  categoryId: uuid("category_id").notNull().references(() => categories.id, { onDelete: 'cascade' }),
  amount: bigint("amount", { mode: 'number' }).notNull(), // minor units
  period: text("period").default("monthly").notNull(), // monthly, weekly
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at").defaultNow().notNull(),
}, (table) => [
  index("budgets_user_id_idx").on(table.userId),
  index("budgets_category_id_idx").on(table.categoryId),
]);

export const savingsGoals = pgTable("savings_goals", {
  id: uuid("id").primaryKey().defaultRandom(),
  userId: uuid("user_id").notNull().references(() => profiles.id, { onDelete: 'cascade' }),
  categoryId: uuid("category_id").references(() => categories.id, { onDelete: 'set null' }),
  name: text("name").notNull(),
  description: text("description"),
  targetAmount: bigint("target_amount", { mode: 'number' }).notNull(), // minor units
  currentAmount: bigint("current_amount", { mode: 'number' }).default(0).notNull(), // minor units
  deadline: timestamp("deadline"),
  status: text("status").default("active").notNull(), // active, paused, archived, completed
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at").defaultNow().notNull(),
}, (table) => [
  index("savings_goals_user_id_idx").on(table.userId),
]);

export const recurringTransactions = pgTable("recurring_transactions", {
  id: uuid("id").primaryKey().defaultRandom(),
  userId: uuid("user_id").notNull().references(() => profiles.id, { onDelete: 'cascade' }),
  accountId: uuid("account_id").notNull().references(() => accounts.id, { onDelete: 'cascade' }),
  categoryId: uuid("category_id").references(() => categories.id, { onDelete: 'set null' }),
  amount: bigint("amount", { mode: 'number' }).notNull(), // minor units
  type: text("type").notNull(), // income, expense, transfer
  frequency: text("frequency").notNull(), // daily, weekly, monthly, yearly
  startDate: timestamp("start_date").notNull(),
  endDate: timestamp("end_date"),
  nextDate: timestamp("next_date").notNull(),
  status: text("status").default("active").notNull(),
  merchant: text("merchant"),
  notes: text("notes"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at").defaultNow().notNull(),
}, (table) => [
  index("recurring_user_id_idx").on(table.userId),
  index("recurring_next_date_idx").on(table.nextDate, table.status),
]);

export const recurringExecutions = pgTable("recurring_executions", {
  id: uuid("id").primaryKey().defaultRandom(),
  recurringId: uuid("recurring_id").notNull().references(() => recurringTransactions.id, { onDelete: 'cascade' }),
  status: text("status").notNull(), // success, failed
  errorMessage: text("error_message"),
  executedAt: timestamp("executed_at").defaultNow().notNull(),
  scheduledFor: timestamp("scheduled_for").notNull(),
}, (table) => [
  index("recurring_executions_recurring_id_idx").on(table.recurringId),
  index("recurring_executions_scheduled_for_idx").on(table.scheduledFor),
  uniqueIndex("recurring_executions_recurring_scheduled_key").on(table.recurringId, table.scheduledFor),
]);

export const dashboardLayouts = pgTable("dashboard_layouts", {
  id: uuid("id").primaryKey().defaultRandom(),
  userId: uuid("user_id").notNull().references(() => profiles.id, { onDelete: 'cascade' }).unique(),
  layout: text("layout").notNull(), // JSON stringified array of widgets
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at").defaultNow().notNull(),
});

// NEPSE Investment Portfolio Suite Tables
export const portfolios = pgTable("portfolios", {
  id: uuid("id").primaryKey().defaultRandom(),
  userId: uuid("user_id").notNull().references(() => profiles.id, { onDelete: 'cascade' }),
  name: text("name").notNull(),
  description: text("description"),
  isDefault: boolean("is_default").default(false).notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at").defaultNow().notNull(),
}, (table) => [
  index("portfolios_user_id_idx").on(table.userId),
]);

export const portfolioHoldings = pgTable("portfolio_holdings", {
  id: uuid("id").primaryKey().defaultRandom(),
  portfolioId: uuid("portfolio_id").notNull().references(() => portfolios.id, { onDelete: 'cascade' }),
  userId: uuid("user_id").notNull().references(() => profiles.id, { onDelete: 'cascade' }),
  symbol: text("symbol").notNull(),
  companyName: text("company_name").notNull(),
  sector: text("sector"),
  quantity: integer("quantity").default(0).notNull(), // whole shares in NEPSE
  avgBuyPrice: bigint("avg_buy_price", { mode: 'number' }).default(0).notNull(), // minor units (paisa)
  totalInvested: bigint("total_invested", { mode: 'number' }).default(0).notNull(), // minor units (paisa)
  broker: text("broker"),
  notes: text("notes"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at").defaultNow().notNull(),
}, (table) => [
  index("portfolio_holdings_user_id_idx").on(table.userId),
  index("portfolio_holdings_portfolio_id_idx").on(table.portfolioId),
  index("portfolio_holdings_user_symbol_idx").on(table.userId, table.symbol),
]);

export const portfolioTransactions = pgTable("portfolio_transactions", {
  id: uuid("id").primaryKey().defaultRandom(),
  holdingId: uuid("holding_id").references(() => portfolioHoldings.id, { onDelete: 'set null' }),
  portfolioId: uuid("portfolio_id").notNull().references(() => portfolios.id, { onDelete: 'cascade' }),
  userId: uuid("user_id").notNull().references(() => profiles.id, { onDelete: 'cascade' }),
  type: text("type").notNull(), // 'buy' or 'sell'
  symbol: text("symbol").notNull(),
  quantity: integer("quantity").notNull(),
  price: bigint("price", { mode: 'number' }).notNull(), // minor units (paisa per share)
  fees: bigint("fees", { mode: 'number' }).default(0).notNull(), // minor units (paisa)
  totalAmount: bigint("total_amount", { mode: 'number' }).notNull(), // minor units (paisa)
  realizedPnl: bigint("realized_pnl", { mode: 'number' }).default(0).notNull(), // minor units (paisa)
  transactionDate: timestamp("transaction_date").defaultNow().notNull(),
  notes: text("notes"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
}, (table) => [
  index("portfolio_transactions_user_id_idx").on(table.userId),
  index("portfolio_transactions_portfolio_id_idx").on(table.portfolioId),
  index("portfolio_transactions_holding_id_idx").on(table.holdingId),
  index("portfolio_transactions_user_symbol_idx").on(table.userId, table.symbol),
]);

export const portfolioSnapshots = pgTable("portfolio_snapshots", {
  id: uuid("id").primaryKey().defaultRandom(),
  portfolioId: uuid("portfolio_id").notNull().references(() => portfolios.id, { onDelete: 'cascade' }),
  userId: uuid("user_id").notNull().references(() => profiles.id, { onDelete: 'cascade' }),
  date: timestamp("date").notNull(),
  totalInvested: bigint("total_invested", { mode: 'number' }).default(0).notNull(), // minor units
  currentValue: bigint("current_value", { mode: 'number' }).default(0).notNull(), // minor units
  unrealizedPnl: bigint("unrealized_pnl", { mode: 'number' }).default(0).notNull(), // minor units
  realizedPnl: bigint("realized_pnl", { mode: 'number' }).default(0).notNull(), // minor units
  createdAt: timestamp("created_at").defaultNow().notNull(),
}, (table) => [
  index("portfolio_snapshots_user_id_idx").on(table.userId),
  index("portfolio_snapshots_portfolio_id_idx").on(table.portfolioId),
  index("portfolio_snapshots_user_date_idx").on(table.userId, table.date),
  uniqueIndex("portfolio_snapshots_portfolio_date_key").on(table.portfolioId, table.date),
]);

export const watchlists = pgTable("watchlists", {
  id: uuid("id").primaryKey().defaultRandom(),
  userId: uuid("user_id").notNull().references(() => profiles.id, { onDelete: 'cascade' }),
  name: text("name").notNull(),
  description: text("description"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at").defaultNow().notNull(),
}, (table) => [
  index("watchlists_user_id_idx").on(table.userId),
]);

export const watchlistItems = pgTable("watchlist_items", {
  id: uuid("id").primaryKey().defaultRandom(),
  watchlistId: uuid("watchlist_id").notNull().references(() => watchlists.id, { onDelete: 'cascade' }),
  userId: uuid("user_id").notNull().references(() => profiles.id, { onDelete: 'cascade' }),
  symbol: text("symbol").notNull(),
  companyName: text("company_name"),
  sector: text("sector"),
  targetBuyPrice: bigint("target_buy_price", { mode: 'number' }), // minor units
  targetSellPrice: bigint("target_sell_price", { mode: 'number' }), // minor units
  addedAt: timestamp("added_at").defaultNow().notNull(),
}, (table) => [
  index("watchlist_items_user_id_idx").on(table.userId),
  index("watchlist_items_watchlist_id_idx").on(table.watchlistId),
  index("watchlist_items_user_symbol_idx").on(table.userId, table.symbol),
]);

import { relations } from 'drizzle-orm'

export const transactionsRelations = relations(transactions, ({ one }) => ({
  account: one(accounts, {
    fields: [transactions.accountId],
    references: [accounts.id]
  }),
  category: one(categories, {
    fields: [transactions.categoryId],
    references: [categories.id]
  }),
  user: one(profiles, {
    fields: [transactions.userId],
    references: [profiles.id]
  })
}))

export const accountsRelations = relations(accounts, ({ one, many }) => ({
  user: one(profiles, {
    fields: [accounts.userId],
    references: [profiles.id]
  }),
  transactions: many(transactions),
  recurringTransactions: many(recurringTransactions)
}))

export const categoriesRelations = relations(categories, ({ one, many }) => ({
  user: one(profiles, {
    fields: [categories.userId],
    references: [profiles.id]
  }),
  transactions: many(transactions),
  recurringTransactions: many(recurringTransactions),
  savingsGoals: many(savingsGoals)
}))

export const recurringTransactionsRelations = relations(recurringTransactions, ({ one }) => ({
  account: one(accounts, {
    fields: [recurringTransactions.accountId],
    references: [accounts.id]
  }),
  category: one(categories, {
    fields: [recurringTransactions.categoryId],
    references: [categories.id]
  }),
  user: one(profiles, {
    fields: [recurringTransactions.userId],
    references: [profiles.id]
  })
}))

export const savingsGoalsRelations = relations(savingsGoals, ({ one }) => ({
  user: one(profiles, {
    fields: [savingsGoals.userId],
    references: [profiles.id]
  }),
  category: one(categories, {
    fields: [savingsGoals.categoryId],
    references: [categories.id]
  })
}))

export const portfoliosRelations = relations(portfolios, ({ one, many }) => ({
  user: one(profiles, {
    fields: [portfolios.userId],
    references: [profiles.id]
  }),
  holdings: many(portfolioHoldings),
  transactions: many(portfolioTransactions),
  snapshots: many(portfolioSnapshots)
}))

export const portfolioHoldingsRelations = relations(portfolioHoldings, ({ one, many }) => ({
  portfolio: one(portfolios, {
    fields: [portfolioHoldings.portfolioId],
    references: [portfolios.id]
  }),
  user: one(profiles, {
    fields: [portfolioHoldings.userId],
    references: [profiles.id]
  }),
  transactions: many(portfolioTransactions)
}))

export const portfolioTransactionsRelations = relations(portfolioTransactions, ({ one }) => ({
  holding: one(portfolioHoldings, {
    fields: [portfolioTransactions.holdingId],
    references: [portfolioHoldings.id]
  }),
  portfolio: one(portfolios, {
    fields: [portfolioTransactions.portfolioId],
    references: [portfolios.id]
  }),
  user: one(profiles, {
    fields: [portfolioTransactions.userId],
    references: [profiles.id]
  })
}))

export const portfolioSnapshotsRelations = relations(portfolioSnapshots, ({ one }) => ({
  portfolio: one(portfolios, {
    fields: [portfolioSnapshots.portfolioId],
    references: [portfolios.id]
  }),
  user: one(profiles, {
    fields: [portfolioSnapshots.userId],
    references: [profiles.id]
  })
}))

export const watchlistsRelations = relations(watchlists, ({ one, many }) => ({
  user: one(profiles, {
    fields: [watchlists.userId],
    references: [profiles.id]
  }),
  items: many(watchlistItems)
}))

export const watchlistItemsRelations = relations(watchlistItems, ({ one }) => ({
  watchlist: one(watchlists, {
    fields: [watchlistItems.watchlistId],
    references: [watchlists.id]
  }),
  user: one(profiles, {
    fields: [watchlistItems.userId],
    references: [profiles.id]
  })
}))

