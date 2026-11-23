-- AI Finance & Expense Intelligence schema (Features 1-6).
-- pgvector for semantic retrieval; AI artifacts persisted per user with RLS.
-- FastAPI connects as `postgres` (RLS bypass) — app layer user_id filters are
-- the primary boundary (documents/rules.md §5.1); RLS stays defense in depth.

CREATE EXTENSION IF NOT EXISTS vector;
--> statement-breakpoint

-- Feature 6: semantic vector path
CREATE TABLE IF NOT EXISTS "transaction_embeddings" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  "user_id" uuid NOT NULL REFERENCES "profiles"("id") ON DELETE CASCADE,
  "transaction_id" uuid NOT NULL REFERENCES "transactions"("id") ON DELETE CASCADE,
  "content_text" text NOT NULL,          -- merchant + category + amount + notes snapshot
  "embedding" vector(1536) NOT NULL,     -- AI_EMBEDDING_MODEL dimensions
  "model" text NOT NULL,
  "updated_at" timestamp NOT NULL DEFAULT now()
);
--> statement-breakpoint

-- One embedding per transaction (upserted on create/update).
CREATE UNIQUE INDEX IF NOT EXISTS "transaction_embeddings_transaction_key"
  ON "transaction_embeddings" ("transaction_id");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "transaction_embeddings_user_id_idx"
  ON "transaction_embeddings" ("user_id");
--> statement-breakpoint
-- Cosine-similarity ANN index (semantic "find coffee expenses" style queries).
CREATE INDEX IF NOT EXISTS "transaction_embeddings_embedding_hnsw_idx"
  ON "transaction_embeddings" USING hnsw ("embedding" vector_cosine_ops);
--> statement-breakpoint

-- Feature 3: persisted anomaly flags (dismissable)
CREATE TABLE IF NOT EXISTS "ai_anomalies" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  "user_id" uuid NOT NULL REFERENCES "profiles"("id") ON DELETE CASCADE,
  "transaction_id" uuid NOT NULL REFERENCES "transactions"("id") ON DELETE CASCADE,
  "category_id" uuid REFERENCES "categories"("id") ON DELETE SET NULL,
  "anomaly_type" text NOT NULL,          -- amount_outlier | category_spike | duplicate_charge
  "severity" text NOT NULL DEFAULT 'medium',  -- low | medium | high
  "amount" bigint NOT NULL,              -- flagged txn amount (signed minor units)
  "baseline_amount" bigint,              -- historical category mean (minor units)
  "z_score" double precision,
  "explanation" text NOT NULL,           -- grounded, human-readable alert
  "is_dismissed" boolean NOT NULL DEFAULT false,
  "created_at" timestamp NOT NULL DEFAULT now()
);
--> statement-breakpoint

CREATE INDEX IF NOT EXISTS "ai_anomalies_user_id_idx" ON "ai_anomalies" ("user_id");
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "ai_anomalies_user_txn_type_key"
  ON "ai_anomalies" ("user_id", "transaction_id", "anomaly_type");
--> statement-breakpoint

-- Feature 5: persisted generated reports (view/export without re-paying LLM cost)
CREATE TABLE IF NOT EXISTS "ai_reports" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  "user_id" uuid NOT NULL REFERENCES "profiles"("id") ON DELETE CASCADE,
  "title" text NOT NULL,
  "period_type" text NOT NULL,           -- monthly | quarterly | custom
  "period_start" date NOT NULL,
  "period_end" date NOT NULL,
  "metrics" jsonb NOT NULL,              -- exact SQL/Python-computed metrics backing the report
  "content" text NOT NULL,               -- markdown report body
  "model" text,
  "created_at" timestamp NOT NULL DEFAULT now()
);
--> statement-breakpoint

CREATE INDEX IF NOT EXISTS "ai_reports_user_id_idx" ON "ai_reports" ("user_id");
--> statement-breakpoint

-- Feature 6: chat history
CREATE TABLE IF NOT EXISTS "ai_chat_sessions" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  "user_id" uuid NOT NULL REFERENCES "profiles"("id") ON DELETE CASCADE,
  "title" text NOT NULL DEFAULT 'New chat',
  "created_at" timestamp NOT NULL DEFAULT now(),
  "updated_at" timestamp NOT NULL DEFAULT now()
);
--> statement-breakpoint

CREATE TABLE IF NOT EXISTS "ai_chat_messages" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  "session_id" uuid NOT NULL REFERENCES "ai_chat_sessions"("id") ON DELETE CASCADE,
  "user_id" uuid NOT NULL REFERENCES "profiles"("id") ON DELETE CASCADE,
  "role" text NOT NULL,                  -- user | assistant
  "content" text NOT NULL,
  "grounding" jsonb,                     -- deterministic SQL/vector evidence behind the answer
  "created_at" timestamp NOT NULL DEFAULT now()
);
--> statement-breakpoint

CREATE INDEX IF NOT EXISTS "ai_chat_sessions_user_id_idx" ON "ai_chat_sessions" ("user_id");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "ai_chat_messages_session_id_idx" ON "ai_chat_messages" ("session_id");
--> statement-breakpoint

-- Feature 2: categorization feedback loop (merchant → corrected category cache)
CREATE TABLE IF NOT EXISTS "ai_category_corrections" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  "user_id" uuid NOT NULL REFERENCES "profiles"("id") ON DELETE CASCADE,
  "merchant" text NOT NULL,              -- normalized (lowercased, trimmed) merchant
  "category_id" uuid NOT NULL REFERENCES "categories"("id") ON DELETE CASCADE,
  "created_at" timestamp NOT NULL DEFAULT now()
);
--> statement-breakpoint

CREATE UNIQUE INDEX IF NOT EXISTS "ai_category_corrections_user_merchant_key"
  ON "ai_category_corrections" ("user_id", "merchant");
--> statement-breakpoint

-- ---------- RLS (defense in depth — mirrors migration 0002 style) ----------

ALTER TABLE "transaction_embeddings" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE "ai_anomalies" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE "ai_reports" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE "ai_chat_sessions" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE "ai_chat_messages" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE "ai_category_corrections" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint

DROP POLICY IF EXISTS "Users can manage own transaction embeddings" ON "transaction_embeddings";
--> statement-breakpoint
CREATE POLICY "Users can manage own transaction embeddings"
  ON "transaction_embeddings" FOR ALL
  USING ((select auth.uid()) = "user_id")
  WITH CHECK ((select auth.uid()) = "user_id");
--> statement-breakpoint

DROP POLICY IF EXISTS "Users can manage own ai anomalies" ON "ai_anomalies";
--> statement-breakpoint
CREATE POLICY "Users can manage own ai anomalies"
  ON "ai_anomalies" FOR ALL
  USING ((select auth.uid()) = "user_id")
  WITH CHECK ((select auth.uid()) = "user_id");
--> statement-breakpoint

DROP POLICY IF EXISTS "Users can manage own ai reports" ON "ai_reports";
--> statement-breakpoint
CREATE POLICY "Users can manage own ai reports"
  ON "ai_reports" FOR ALL
  USING ((select auth.uid()) = "user_id")
  WITH CHECK ((select auth.uid()) = "user_id");
--> statement-breakpoint

DROP POLICY IF EXISTS "Users can manage own ai chat sessions" ON "ai_chat_sessions";
--> statement-breakpoint
CREATE POLICY "Users can manage own ai chat sessions"
  ON "ai_chat_sessions" FOR ALL
  USING ((select auth.uid()) = "user_id")
  WITH CHECK ((select auth.uid()) = "user_id");
--> statement-breakpoint

DROP POLICY IF EXISTS "Users can manage own ai chat messages" ON "ai_chat_messages";
--> statement-breakpoint
CREATE POLICY "Users can manage own ai chat messages"
  ON "ai_chat_messages" FOR ALL
  USING ((select auth.uid()) = "user_id")
  WITH CHECK ((select auth.uid()) = "user_id");
--> statement-breakpoint

DROP POLICY IF EXISTS "Users can manage own ai category corrections" ON "ai_category_corrections";
--> statement-breakpoint
CREATE POLICY "Users can manage own ai category corrections"
  ON "ai_category_corrections" FOR ALL
  USING ((select auth.uid()) = "user_id")
  WITH CHECK ((select auth.uid()) = "user_id");
