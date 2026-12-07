-- 0021_multi_currency_fx.sql
-- Add per-account currency (DECISION-05 / AUD-013) and cached historical/spot FX rates table.

ALTER TABLE "accounts" ADD COLUMN IF NOT EXISTS "currency" text NOT NULL DEFAULT 'NPR';
--> statement-breakpoint

CREATE TABLE IF NOT EXISTS "fx_rates" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  "base_currency" text NOT NULL,
  "quote_currency" text NOT NULL,
  "rate" numeric(18, 8) NOT NULL CHECK ("rate" > 0),
  "as_of_date" date NOT NULL,
  "source" text NOT NULL DEFAULT 'seed',
  "created_at" timestamp NOT NULL DEFAULT now()
);
--> statement-breakpoint

CREATE UNIQUE INDEX IF NOT EXISTS "fx_rates_pair_date_uidx"
  ON "fx_rates" ("base_currency", "quote_currency", "as_of_date");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "fx_rates_lookup_idx"
  ON "fx_rates" ("base_currency", "quote_currency", "as_of_date" DESC);
--> statement-breakpoint

ALTER TABLE "fx_rates" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint

DO $$ BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
    IF NOT EXISTS (
      SELECT 1 FROM pg_policies WHERE tablename = 'fx_rates' AND policyname = 'fx_rates_read_authenticated'
    ) THEN
      CREATE POLICY "fx_rates_read_authenticated" ON "fx_rates"
        FOR SELECT TO authenticated
        USING (true);
    END IF;
    GRANT SELECT ON "fx_rates" TO authenticated;
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'service_role') THEN
    GRANT ALL ON "fx_rates" TO service_role;
  END IF;
END $$;
--> statement-breakpoint

-- Baseline USD pivot rates (historical fallback; newer dated rows override by date)
INSERT INTO "fx_rates" ("base_currency", "quote_currency", "rate", "as_of_date", "source")
VALUES
  ('USD', 'USD', 1.00000000, DATE '2026-01-01', 'seed'),
  ('USD', 'NPR', 135.00000000, DATE '2026-01-01', 'seed'),
  ('USD', 'INR', 84.00000000, DATE '2026-01-01', 'seed'),
  ('USD', 'EUR', 0.92000000, DATE '2026-01-01', 'seed'),
  ('USD', 'GBP', 0.79000000, DATE '2026-01-01', 'seed'),
  ('USD', 'JPY', 150.00000000, DATE '2026-01-01', 'seed'),
  ('USD', 'CAD', 1.38000000, DATE '2026-01-01', 'seed'),
  ('USD', 'AUD', 1.53000000, DATE '2026-01-01', 'seed'),
  ('USD', 'BHD', 0.37600000, DATE '2026-01-01', 'seed'),
  ('USD', 'KWD', 0.30700000, DATE '2026-01-01', 'seed')
ON CONFLICT ("base_currency", "quote_currency", "as_of_date") DO NOTHING;
