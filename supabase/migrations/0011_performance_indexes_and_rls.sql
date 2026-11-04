-- Phase 3.F Performance Optimization Migration
-- 1. Create missing indexes concurrently on foreign keys and frequently queried columns

CREATE INDEX IF NOT EXISTS "transactions_user_id_idx" ON "transactions" ("user_id");
CREATE INDEX IF NOT EXISTS "transactions_user_date_idx" ON "transactions" ("user_id", "date" DESC);
CREATE INDEX IF NOT EXISTS "transactions_account_id_idx" ON "transactions" ("account_id");
CREATE INDEX IF NOT EXISTS "transactions_category_id_idx" ON "transactions" ("category_id");

CREATE INDEX IF NOT EXISTS "accounts_user_id_idx" ON "accounts" ("user_id");
CREATE INDEX IF NOT EXISTS "categories_user_id_idx" ON "categories" ("user_id");

CREATE INDEX IF NOT EXISTS "budgets_user_id_idx" ON "budgets" ("user_id");
CREATE INDEX IF NOT EXISTS "budgets_category_id_idx" ON "budgets" ("category_id");

CREATE INDEX IF NOT EXISTS "savings_goals_user_id_idx" ON "savings_goals" ("user_id");
CREATE INDEX IF NOT EXISTS "recurring_transactions_user_id_idx" ON "recurring_transactions" ("user_id");

-- 2. Optimize RLS Policies to use (select auth.uid()) instead of auth.uid()
-- This evaluates auth.uid() once per query (InitPlan) rather than for each row scanned.

-- Profiles
DROP POLICY IF EXISTS "Users can view own profile" ON "profiles";
CREATE POLICY "Users can view own profile" ON "profiles" FOR SELECT USING ((select auth.uid()) = id);

DROP POLICY IF EXISTS "Users can update own profile" ON "profiles";
CREATE POLICY "Users can update own profile" ON "profiles" FOR UPDATE USING ((select auth.uid()) = id);

-- Accounts
DROP POLICY IF EXISTS "Users can view own accounts" ON "accounts";
CREATE POLICY "Users can view own accounts" ON "accounts" FOR SELECT USING ((select auth.uid()) = user_id);

DROP POLICY IF EXISTS "Users can insert own accounts" ON "accounts";
CREATE POLICY "Users can insert own accounts" ON "accounts" FOR INSERT WITH CHECK ((select auth.uid()) = user_id);

DROP POLICY IF EXISTS "Users can update own accounts" ON "accounts";
CREATE POLICY "Users can update own accounts" ON "accounts" FOR UPDATE USING ((select auth.uid()) = user_id);

DROP POLICY IF EXISTS "Users can delete own accounts" ON "accounts";
CREATE POLICY "Users can delete own accounts" ON "accounts" FOR DELETE USING ((select auth.uid()) = user_id);

-- Categories
DROP POLICY IF EXISTS "Users can view own categories" ON "categories";
CREATE POLICY "Users can view own categories" ON "categories" FOR SELECT USING ((select auth.uid()) = user_id);

DROP POLICY IF EXISTS "Users can insert own categories" ON "categories";
CREATE POLICY "Users can insert own categories" ON "categories" FOR INSERT WITH CHECK ((select auth.uid()) = user_id);

DROP POLICY IF EXISTS "Users can update own categories" ON "categories";
CREATE POLICY "Users can update own categories" ON "categories" FOR UPDATE USING ((select auth.uid()) = user_id);

DROP POLICY IF EXISTS "Users can delete own categories" ON "categories";
CREATE POLICY "Users can delete own categories" ON "categories" FOR DELETE USING ((select auth.uid()) = user_id);

-- Transactions
DROP POLICY IF EXISTS "Users can view own transactions" ON "transactions";
CREATE POLICY "Users can view own transactions" ON "transactions" FOR SELECT USING ((select auth.uid()) = user_id);

DROP POLICY IF EXISTS "Users can insert own transactions" ON "transactions";
CREATE POLICY "Users can insert own transactions" ON "transactions" FOR INSERT WITH CHECK ((select auth.uid()) = user_id);

DROP POLICY IF EXISTS "Users can update own transactions" ON "transactions";
CREATE POLICY "Users can update own transactions" ON "transactions" FOR UPDATE USING ((select auth.uid()) = user_id);

DROP POLICY IF EXISTS "Users can delete own transactions" ON "transactions";
CREATE POLICY "Users can delete own transactions" ON "transactions" FOR DELETE USING ((select auth.uid()) = user_id);

-- Budgets
DROP POLICY IF EXISTS "Users can view own budgets" ON "budgets";
CREATE POLICY "Users can view own budgets" ON "budgets" FOR SELECT USING ((select auth.uid()) = user_id);

DROP POLICY IF EXISTS "Users can insert own budgets" ON "budgets";
CREATE POLICY "Users can insert own budgets" ON "budgets" FOR INSERT WITH CHECK ((select auth.uid()) = user_id);

DROP POLICY IF EXISTS "Users can update own budgets" ON "budgets";
CREATE POLICY "Users can update own budgets" ON "budgets" FOR UPDATE USING ((select auth.uid()) = user_id);

DROP POLICY IF EXISTS "Users can delete own budgets" ON "budgets";
CREATE POLICY "Users can delete own budgets" ON "budgets" FOR DELETE USING ((select auth.uid()) = user_id);

-- Savings Goals
DROP POLICY IF EXISTS "Users can view own savings goals" ON "savings_goals";
CREATE POLICY "Users can view own savings goals" ON "savings_goals" FOR SELECT USING ((select auth.uid()) = user_id);

DROP POLICY IF EXISTS "Users can insert own savings goals" ON "savings_goals";
CREATE POLICY "Users can insert own savings goals" ON "savings_goals" FOR INSERT WITH CHECK ((select auth.uid()) = user_id);

DROP POLICY IF EXISTS "Users can update own savings goals" ON "savings_goals";
CREATE POLICY "Users can update own savings goals" ON "savings_goals" FOR UPDATE USING ((select auth.uid()) = user_id);

DROP POLICY IF EXISTS "Users can delete own savings goals" ON "savings_goals";
CREATE POLICY "Users can delete own savings goals" ON "savings_goals" FOR DELETE USING ((select auth.uid()) = user_id);

-- Recurring Transactions
DROP POLICY IF EXISTS "Users can view own recurring transactions" ON "recurring_transactions";
CREATE POLICY "Users can view own recurring transactions" ON "recurring_transactions" FOR SELECT USING ((select auth.uid()) = user_id);

DROP POLICY IF EXISTS "Users can insert own recurring transactions" ON "recurring_transactions";
CREATE POLICY "Users can insert own recurring transactions" ON "recurring_transactions" FOR INSERT WITH CHECK ((select auth.uid()) = user_id);

DROP POLICY IF EXISTS "Users can update own recurring transactions" ON "recurring_transactions";
CREATE POLICY "Users can update own recurring transactions" ON "recurring_transactions" FOR UPDATE USING ((select auth.uid()) = user_id);

DROP POLICY IF EXISTS "Users can delete own recurring transactions" ON "recurring_transactions";
CREATE POLICY "Users can delete own recurring transactions" ON "recurring_transactions" FOR DELETE USING ((select auth.uid()) = user_id);

-- Dashboard Layouts
DROP POLICY IF EXISTS "Users can view own dashboard layouts" ON "dashboard_layouts";
CREATE POLICY "Users can view own dashboard layouts" ON "dashboard_layouts" FOR SELECT USING ((select auth.uid()) = user_id);

DROP POLICY IF EXISTS "Users can insert own dashboard layouts" ON "dashboard_layouts";
CREATE POLICY "Users can insert own dashboard layouts" ON "dashboard_layouts" FOR INSERT WITH CHECK ((select auth.uid()) = user_id);

DROP POLICY IF EXISTS "Users can update own dashboard layouts" ON "dashboard_layouts";
CREATE POLICY "Users can update own dashboard layouts" ON "dashboard_layouts" FOR UPDATE USING ((select auth.uid()) = user_id);

DROP POLICY IF EXISTS "Users can delete own dashboard layouts" ON "dashboard_layouts";
CREATE POLICY "Users can delete own dashboard layouts" ON "dashboard_layouts" FOR DELETE USING ((select auth.uid()) = user_id);

