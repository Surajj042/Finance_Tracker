-- 0017_presets.sql
-- One-tap transaction presets with pinned limit support, category palette/icon,
-- tags, usage counters, and direct link from transactions for accurate "xN today"
-- counts and atomic Undo restoration.

CREATE TABLE IF NOT EXISTS "presets" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  "user_id" uuid NOT NULL REFERENCES "profiles"("id") ON DELETE CASCADE,
  "label" text NOT NULL,
  "amount_minor" bigint NOT NULL CHECK ("amount_minor" > 0),
  "currency" text NOT NULL DEFAULT 'USD',
  "type" text NOT NULL DEFAULT 'expense' CHECK ("type" IN ('income', 'expense')),
  "category_id" uuid REFERENCES "categories"("id") ON DELETE SET NULL,
  "account_id" uuid NOT NULL REFERENCES "accounts"("id") ON DELETE CASCADE,
  "merchant" text,
  "notes" text,
  "tags" text[] NOT NULL DEFAULT '{}'::text[],
  "icon" text,
  "color" text,
  "sort_order" integer NOT NULL DEFAULT 0,
  "pinned" boolean NOT NULL DEFAULT true,
  "use_count" integer NOT NULL DEFAULT 0 CHECK ("use_count" >= 0),
  "last_used_at" timestamp,
  "created_at" timestamp NOT NULL DEFAULT now(),
  "updated_at" timestamp NOT NULL DEFAULT now()
);
--> statement-breakpoint

CREATE INDEX IF NOT EXISTS "presets_user_id_idx" ON "presets" ("user_id");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "presets_user_pinned_order_idx" ON "presets" ("user_id", "pinned", "sort_order");
--> statement-breakpoint

ALTER TABLE "transactions"
  ADD COLUMN IF NOT EXISTS "preset_id" uuid REFERENCES "presets"("id") ON DELETE SET NULL;
--> statement-breakpoint

CREATE INDEX IF NOT EXISTS "transactions_preset_id_idx" ON "transactions" ("preset_id");
--> statement-breakpoint

ALTER TABLE "presets" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint

DO $$ BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies WHERE tablename = 'presets' AND policyname = 'presets_own_all'
  ) THEN
    CREATE POLICY "presets_own_all" ON "presets"
      FOR ALL TO authenticated
      USING (auth.uid() = user_id)
      WITH CHECK (auth.uid() = user_id);
  END IF;
END $$;

-- REVERSIBLE ROLLBACK (manual down migration):
-- DROP POLICY IF EXISTS "presets_own_all" ON "presets";
-- DROP INDEX IF EXISTS "transactions_preset_id_idx";
-- ALTER TABLE "transactions" DROP COLUMN IF EXISTS "preset_id";
-- DROP TABLE IF EXISTS "presets";
