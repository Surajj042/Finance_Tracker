-- Migration: Widen monetary columns from integer (32-bit) to bigint (64-bit)
-- and add missing foreign key & lookup indexes.

-- 1. Accounts
ALTER TABLE "accounts" 
  ALTER COLUMN "balance" TYPE bigint,
  ALTER COLUMN "credit_limit" TYPE bigint;

-- 2. Transactions
ALTER TABLE "transactions" 
  ALTER COLUMN "amount" TYPE bigint;

-- 3. Budgets
ALTER TABLE "budgets" 
  ALTER COLUMN "amount" TYPE bigint;

-- 4. Savings Goals
ALTER TABLE "savings_goals" 
  ALTER COLUMN "target_amount" TYPE bigint,
  ALTER COLUMN "current_amount" TYPE bigint;

-- 5. Recurring Transactions
ALTER TABLE "recurring_transactions" 
  ALTER COLUMN "amount" TYPE bigint;

-- 6. NEPSE Portfolio Holdings
ALTER TABLE "portfolio_holdings" 
  ALTER COLUMN "avg_buy_price" TYPE bigint,
  ALTER COLUMN "total_invested" TYPE bigint;

-- 7. NEPSE Portfolio Transactions
ALTER TABLE "portfolio_transactions" 
  ALTER COLUMN "price" TYPE bigint,
  ALTER COLUMN "fees" TYPE bigint,
  ALTER COLUMN "total_amount" TYPE bigint,
  ALTER COLUMN "realized_pnl" TYPE bigint;

-- 8. NEPSE Portfolio Snapshots
ALTER TABLE "portfolio_snapshots" 
  ALTER COLUMN "total_invested" TYPE bigint,
  ALTER COLUMN "current_value" TYPE bigint,
  ALTER COLUMN "unrealized_pnl" TYPE bigint,
  ALTER COLUMN "realized_pnl" TYPE bigint;

-- 9. Watchlist Items
ALTER TABLE "watchlist_items" 
  ALTER COLUMN "target_buy_price" TYPE bigint,
  ALTER COLUMN "target_sell_price" TYPE bigint;

-- 10. Performance Indexes for Foreign Keys & Composite Lookups
CREATE INDEX IF NOT EXISTS "transactions_transfer_group_id_idx" ON "transactions" ("transfer_group_id");
CREATE INDEX IF NOT EXISTS "transactions_recurring_id_idx" ON "transactions" ("recurring_id");
CREATE INDEX IF NOT EXISTS "recurring_executions_recurring_id_idx" ON "recurring_executions" ("recurring_id");
CREATE INDEX IF NOT EXISTS "recurring_executions_scheduled_for_idx" ON "recurring_executions" ("scheduled_for");
CREATE INDEX IF NOT EXISTS "portfolio_snapshots_user_date_idx" ON "portfolio_snapshots" ("user_id", "date");

