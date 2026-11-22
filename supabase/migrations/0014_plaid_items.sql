-- Persist Plaid items and map them to local accounts/transactions.

CREATE TABLE IF NOT EXISTS "plaid_items" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  "user_id" uuid NOT NULL REFERENCES "profiles"("id") ON DELETE CASCADE,
  "item_id" text NOT NULL,
  "institution_id" text,
  "institution_name" text,
  "access_token_encrypted" text NOT NULL,
  "transactions_cursor" text,
  "created_at" timestamp NOT NULL DEFAULT now(),
  "updated_at" timestamp NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX IF NOT EXISTS "plaid_items_user_item_key"
  ON "plaid_items" ("user_id", "item_id");
CREATE INDEX IF NOT EXISTS "plaid_items_user_id_idx" ON "plaid_items" ("user_id");

ALTER TABLE "accounts"
  ADD COLUMN IF NOT EXISTS "plaid_item_id" uuid REFERENCES "plaid_items"("id") ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS "plaid_account_id" text;

CREATE UNIQUE INDEX IF NOT EXISTS "accounts_user_plaid_account_key"
  ON "accounts" ("user_id", "plaid_account_id");

ALTER TABLE "transactions"
  ADD COLUMN IF NOT EXISTS "plaid_transaction_id" text;

CREATE UNIQUE INDEX IF NOT EXISTS "transactions_user_plaid_transaction_key"
  ON "transactions" ("user_id", "plaid_transaction_id");

ALTER TABLE "plaid_items" ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users can manage own plaid items" ON "plaid_items";
DROP POLICY IF EXISTS "Users can view own plaid items" ON "plaid_items";
CREATE POLICY "Users can view own plaid items"
  ON "plaid_items" FOR SELECT
  USING ((select auth.uid()) = "user_id");
