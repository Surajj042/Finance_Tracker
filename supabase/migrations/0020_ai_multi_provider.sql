-- Phase 3: Multi-provider AI layer, encrypted BYOK configs, task routing, and usage ledger.
-- Also adds covering indexes on the 4 unindexed AI foreign keys flagged by Supabase advisors (F-14).
-- Reversible via supabase/migrations/down/0020_ai_multi_provider_down.sql.

CREATE TABLE IF NOT EXISTS "ai_user_settings" (
  "user_id" uuid PRIMARY KEY REFERENCES "profiles"("id") ON DELETE CASCADE,
  "ai_enabled" boolean NOT NULL DEFAULT true,
  "default_provider" text,
  "redact_pii" boolean NOT NULL DEFAULT true,
  "local_only" boolean NOT NULL DEFAULT false,
  "allow_redacted_in_privacy_mode" boolean NOT NULL DEFAULT false,
  "debug_redacted_logs" boolean NOT NULL DEFAULT false,
  "monthly_budget_usd" double precision,
  "task_routes" jsonb NOT NULL DEFAULT '{}'::jsonb,
  "fallback_order" jsonb NOT NULL DEFAULT '[]'::jsonb,
  "updated_at" timestamp NOT NULL DEFAULT now()
);
--> statement-breakpoint

CREATE TABLE IF NOT EXISTS "ai_provider_configs" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  "user_id" uuid NOT NULL REFERENCES "profiles"("id") ON DELETE CASCADE,
  "provider_id" text NOT NULL,
  "is_enabled" boolean NOT NULL DEFAULT false,
  "api_key_encrypted" text,
  "key_last4" text,
  "base_url" text,
  "preset" text,
  "last_health_status" text,
  "last_health_message" text,
  "last_checked_at" timestamp,
  "updated_at" timestamp NOT NULL DEFAULT now()
);
--> statement-breakpoint

CREATE UNIQUE INDEX IF NOT EXISTS "ai_provider_configs_user_provider_key"
  ON "ai_provider_configs" ("user_id", "provider_id");
--> statement-breakpoint

CREATE TABLE IF NOT EXISTS "ai_usage_logs" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  "user_id" uuid NOT NULL REFERENCES "profiles"("id") ON DELETE CASCADE,
  "task" text NOT NULL,
  "provider_id" text NOT NULL,
  "model" text NOT NULL,
  "input_tokens" integer NOT NULL DEFAULT 0,
  "output_tokens" integer NOT NULL DEFAULT 0,
  "cached_tokens" integer NOT NULL DEFAULT 0,
  "estimated_cost_usd" double precision NOT NULL DEFAULT 0,
  "latency_ms" double precision NOT NULL DEFAULT 0,
  "cache_hit" boolean NOT NULL DEFAULT false,
  "fallback_used" boolean NOT NULL DEFAULT false,
  "error_type" text,
  "created_at" timestamp NOT NULL DEFAULT now()
);
--> statement-breakpoint

CREATE INDEX IF NOT EXISTS "ai_usage_logs_user_created_idx"
  ON "ai_usage_logs" ("user_id", "created_at" DESC);
--> statement-breakpoint

-- Covering indexes for existing AI foreign keys (audit F-14)
CREATE INDEX IF NOT EXISTS "ai_anomalies_transaction_id_idx"
  ON "ai_anomalies" ("transaction_id");
--> statement-breakpoint

CREATE INDEX IF NOT EXISTS "ai_anomalies_category_id_idx"
  ON "ai_anomalies" ("category_id");
--> statement-breakpoint

CREATE INDEX IF NOT EXISTS "ai_category_corrections_category_id_idx"
  ON "ai_category_corrections" ("category_id");
--> statement-breakpoint

CREATE INDEX IF NOT EXISTS "ai_chat_messages_user_id_idx"
  ON "ai_chat_messages" ("user_id");
--> statement-breakpoint

-- Row Level Security (TO authenticated + initplan-friendly `(select auth.uid())`)
ALTER TABLE "ai_user_settings" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE "ai_provider_configs" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE "ai_usage_logs" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint

DROP POLICY IF EXISTS "Users can manage own ai user settings" ON "ai_user_settings";
--> statement-breakpoint
CREATE POLICY "Users can manage own ai user settings"
  ON "ai_user_settings" FOR ALL
  TO authenticated
  USING ((select auth.uid()) = "user_id")
  WITH CHECK ((select auth.uid()) = "user_id");
--> statement-breakpoint

DROP POLICY IF EXISTS "Users can manage own ai provider configs" ON "ai_provider_configs";
--> statement-breakpoint
CREATE POLICY "Users can manage own ai provider configs"
  ON "ai_provider_configs" FOR ALL
  TO authenticated
  USING ((select auth.uid()) = "user_id")
  WITH CHECK ((select auth.uid()) = "user_id");
--> statement-breakpoint

DROP POLICY IF EXISTS "Users can manage own ai usage logs" ON "ai_usage_logs";
--> statement-breakpoint
CREATE POLICY "Users can manage own ai usage logs"
  ON "ai_usage_logs" FOR ALL
  TO authenticated
  USING ((select auth.uid()) = "user_id")
  WITH CHECK ((select auth.uid()) = "user_id");
