import { pgTable, uuid, text, integer, timestamp, boolean, jsonb, index } from "drizzle-orm/pg-core";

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

export const accounts = pgTable("accounts", {
  id: uuid("id").primaryKey().defaultRandom(),
  userId: uuid("user_id").notNull().references(() => profiles.id, { onDelete: 'cascade' }),
  name: text("name").notNull(),
  type: text("type").notNull(), // checking, savings, credit, cash, investment
  balance: integer("balance").notNull().default(0), // stored in minor units (e.g., cents)
  institution: text("institution"),
  creditLimit: integer("credit_limit"),
  isArchived: boolean("is_archived").default(false).notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at").defaultNow().notNull(),
}, (table) => [
  index("accounts_user_id_idx").on(table.userId),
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
  amount: integer("amount").notNull(), // minor units, negative for expense, positive for income
  type: text("type").notNull(), // income, expense, transfer
  date: timestamp("date").notNull(),
  merchant: text("merchant"),
  notes: text("notes"),
  status: text("status").default("completed").notNull(), // pending, completed
  transferGroupId: uuid("transfer_group_id"), // links debit/credit pairs for transfers
  recurringId: uuid("recurring_id"), // null if one-time
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at").defaultNow().notNull(),
}, (table) => [
  index("transactions_user_id_idx").on(table.userId),
  index("transactions_user_date_idx").on(table.userId, table.date),
  index("transactions_account_id_idx").on(table.accountId),
  index("transactions_category_id_idx").on(table.categoryId),
]);

export const budgets = pgTable("budgets", {
  id: uuid("id").primaryKey().defaultRandom(),
  userId: uuid("user_id").notNull().references(() => profiles.id, { onDelete: 'cascade' }),
  categoryId: uuid("category_id").notNull().references(() => categories.id, { onDelete: 'cascade' }),
  amount: integer("amount").notNull(), // minor units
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
  targetAmount: integer("target_amount").notNull(), // minor units
  currentAmount: integer("current_amount").default(0).notNull(), // minor units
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
  amount: integer("amount").notNull(), // minor units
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
});

export const dashboardLayouts = pgTable("dashboard_layouts", {
  id: uuid("id").primaryKey().defaultRandom(),
  userId: uuid("user_id").notNull().references(() => profiles.id, { onDelete: 'cascade' }).unique(),
  layout: text("layout").notNull(), // JSON stringified array of widgets
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at").defaultNow().notNull(),
});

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

