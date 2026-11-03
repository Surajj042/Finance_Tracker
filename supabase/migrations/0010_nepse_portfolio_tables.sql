-- Phase 6: NEPSE Investment Portfolio Suite Tables
CREATE TABLE IF NOT EXISTS "portfolios" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL REFERENCES "profiles"("id") ON DELETE CASCADE,
	"name" text NOT NULL,
	"description" text,
	"is_default" boolean DEFAULT false NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "portfolios_user_id_idx" ON "portfolios" ("user_id");
--> statement-breakpoint
ALTER TABLE "portfolios" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY "Users can view own portfolios" ON "portfolios" FOR SELECT USING (auth.uid() = user_id);
--> statement-breakpoint
CREATE POLICY "Users can insert own portfolios" ON "portfolios" FOR INSERT WITH CHECK (auth.uid() = user_id);
--> statement-breakpoint
CREATE POLICY "Users can update own portfolios" ON "portfolios" FOR UPDATE USING (auth.uid() = user_id);
--> statement-breakpoint
CREATE POLICY "Users can delete own portfolios" ON "portfolios" FOR DELETE USING (auth.uid() = user_id);
--> statement-breakpoint

CREATE TABLE IF NOT EXISTS "portfolio_holdings" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"portfolio_id" uuid NOT NULL REFERENCES "portfolios"("id") ON DELETE CASCADE,
	"user_id" uuid NOT NULL REFERENCES "profiles"("id") ON DELETE CASCADE,
	"symbol" text NOT NULL,
	"company_name" text NOT NULL,
	"sector" text,
	"quantity" integer DEFAULT 0 NOT NULL,
	"avg_buy_price" integer DEFAULT 0 NOT NULL,
	"total_invested" integer DEFAULT 0 NOT NULL,
	"broker" text,
	"notes" text,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "portfolio_holdings_user_id_idx" ON "portfolio_holdings" ("user_id");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "portfolio_holdings_portfolio_id_idx" ON "portfolio_holdings" ("portfolio_id");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "portfolio_holdings_user_symbol_idx" ON "portfolio_holdings" ("user_id", "symbol");
--> statement-breakpoint
ALTER TABLE "portfolio_holdings" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY "Users can view own portfolio holdings" ON "portfolio_holdings" FOR SELECT USING (auth.uid() = user_id);
--> statement-breakpoint
CREATE POLICY "Users can insert own portfolio holdings" ON "portfolio_holdings" FOR INSERT WITH CHECK (auth.uid() = user_id);
--> statement-breakpoint
CREATE POLICY "Users can update own portfolio holdings" ON "portfolio_holdings" FOR UPDATE USING (auth.uid() = user_id);
--> statement-breakpoint
CREATE POLICY "Users can delete own portfolio holdings" ON "portfolio_holdings" FOR DELETE USING (auth.uid() = user_id);
--> statement-breakpoint

CREATE TABLE IF NOT EXISTS "portfolio_transactions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"holding_id" uuid REFERENCES "portfolio_holdings"("id") ON DELETE SET NULL,
	"portfolio_id" uuid NOT NULL REFERENCES "portfolios"("id") ON DELETE CASCADE,
	"user_id" uuid NOT NULL REFERENCES "profiles"("id") ON DELETE CASCADE,
	"type" text NOT NULL,
	"symbol" text NOT NULL,
	"quantity" integer NOT NULL,
	"price" integer NOT NULL,
	"fees" integer DEFAULT 0 NOT NULL,
	"total_amount" integer NOT NULL,
	"realized_pnl" integer DEFAULT 0 NOT NULL,
	"transaction_date" timestamp DEFAULT now() NOT NULL,
	"notes" text,
	"created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "portfolio_transactions_user_id_idx" ON "portfolio_transactions" ("user_id");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "portfolio_transactions_portfolio_id_idx" ON "portfolio_transactions" ("portfolio_id");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "portfolio_transactions_holding_id_idx" ON "portfolio_transactions" ("holding_id");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "portfolio_transactions_user_symbol_idx" ON "portfolio_transactions" ("user_id", "symbol");
--> statement-breakpoint
ALTER TABLE "portfolio_transactions" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY "Users can view own portfolio transactions" ON "portfolio_transactions" FOR SELECT USING (auth.uid() = user_id);
--> statement-breakpoint
CREATE POLICY "Users can insert own portfolio transactions" ON "portfolio_transactions" FOR INSERT WITH CHECK (auth.uid() = user_id);
--> statement-breakpoint
CREATE POLICY "Users can update own portfolio transactions" ON "portfolio_transactions" FOR UPDATE USING (auth.uid() = user_id);
--> statement-breakpoint
CREATE POLICY "Users can delete own portfolio transactions" ON "portfolio_transactions" FOR DELETE USING (auth.uid() = user_id);
--> statement-breakpoint

CREATE TABLE IF NOT EXISTS "portfolio_snapshots" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"portfolio_id" uuid NOT NULL REFERENCES "portfolios"("id") ON DELETE CASCADE,
	"user_id" uuid NOT NULL REFERENCES "profiles"("id") ON DELETE CASCADE,
	"date" timestamp NOT NULL,
	"total_invested" integer DEFAULT 0 NOT NULL,
	"current_value" integer DEFAULT 0 NOT NULL,
	"unrealized_pnl" integer DEFAULT 0 NOT NULL,
	"realized_pnl" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "portfolio_snapshots_user_id_idx" ON "portfolio_snapshots" ("user_id");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "portfolio_snapshots_portfolio_id_idx" ON "portfolio_snapshots" ("portfolio_id");
--> statement-breakpoint
ALTER TABLE "portfolio_snapshots" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY "Users can view own portfolio snapshots" ON "portfolio_snapshots" FOR SELECT USING (auth.uid() = user_id);
--> statement-breakpoint
CREATE POLICY "Users can insert own portfolio snapshots" ON "portfolio_snapshots" FOR INSERT WITH CHECK (auth.uid() = user_id);
--> statement-breakpoint
CREATE POLICY "Users can update own portfolio snapshots" ON "portfolio_snapshots" FOR UPDATE USING (auth.uid() = user_id);
--> statement-breakpoint
CREATE POLICY "Users can delete own portfolio snapshots" ON "portfolio_snapshots" FOR DELETE USING (auth.uid() = user_id);
--> statement-breakpoint

CREATE TABLE IF NOT EXISTS "watchlists" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL REFERENCES "profiles"("id") ON DELETE CASCADE,
	"name" text NOT NULL,
	"description" text,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "watchlists_user_id_idx" ON "watchlists" ("user_id");
--> statement-breakpoint
ALTER TABLE "watchlists" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY "Users can view own watchlists" ON "watchlists" FOR SELECT USING (auth.uid() = user_id);
--> statement-breakpoint
CREATE POLICY "Users can insert own watchlists" ON "watchlists" FOR INSERT WITH CHECK (auth.uid() = user_id);
--> statement-breakpoint
CREATE POLICY "Users can update own watchlists" ON "watchlists" FOR UPDATE USING (auth.uid() = user_id);
--> statement-breakpoint
CREATE POLICY "Users can delete own watchlists" ON "watchlists" FOR DELETE USING (auth.uid() = user_id);
--> statement-breakpoint

CREATE TABLE IF NOT EXISTS "watchlist_items" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"watchlist_id" uuid NOT NULL REFERENCES "watchlists"("id") ON DELETE CASCADE,
	"user_id" uuid NOT NULL REFERENCES "profiles"("id") ON DELETE CASCADE,
	"symbol" text NOT NULL,
	"company_name" text,
	"sector" text,
	"target_buy_price" integer,
	"target_sell_price" integer,
	"added_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "watchlist_items_user_id_idx" ON "watchlist_items" ("user_id");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "watchlist_items_watchlist_id_idx" ON "watchlist_items" ("watchlist_id");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "watchlist_items_user_symbol_idx" ON "watchlist_items" ("user_id", "symbol");
--> statement-breakpoint
ALTER TABLE "watchlist_items" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY "Users can view own watchlist items" ON "watchlist_items" FOR SELECT USING (auth.uid() = user_id);
--> statement-breakpoint
CREATE POLICY "Users can insert own watchlist items" ON "watchlist_items" FOR INSERT WITH CHECK (auth.uid() = user_id);
--> statement-breakpoint
CREATE POLICY "Users can update own watchlist items" ON "watchlist_items" FOR UPDATE USING (auth.uid() = user_id);
--> statement-breakpoint
CREATE POLICY "Users can delete own watchlist items" ON "watchlist_items" FOR DELETE USING (auth.uid() = user_id);

