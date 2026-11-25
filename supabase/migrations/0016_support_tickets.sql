-- 0016_support_tickets.sql
-- Support ticket tracking and inquiry storage for FinSpace Help & Support.

CREATE TABLE IF NOT EXISTS "support_tickets" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  "reference_id" text NOT NULL UNIQUE,
  "user_id" uuid REFERENCES "profiles"("id") ON DELETE SET NULL,
  "client_ip" text,
  "name" text NOT NULL,
  "email" text NOT NULL,
  "category" text NOT NULL,
  "subject" text NOT NULL,
  "description" text NOT NULL,
  "status" text NOT NULL DEFAULT 'open',
  "diagnostics" jsonb,
  "created_at" timestamp with time zone NOT NULL DEFAULT now(),
  "updated_at" timestamp with time zone NOT NULL DEFAULT now()
);
--> statement-breakpoint

CREATE INDEX IF NOT EXISTS "support_tickets_user_id_idx" ON "support_tickets" ("user_id");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "support_tickets_reference_id_idx" ON "support_tickets" ("reference_id");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "support_tickets_client_ip_idx" ON "support_tickets" ("client_ip");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "support_tickets_status_idx" ON "support_tickets" ("status");
--> statement-breakpoint

ALTER TABLE "support_tickets" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint

-- Users can view their own submitted tickets
DO $$ BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies WHERE tablename = 'support_tickets' AND policyname = 'support_tickets_select_own'
  ) THEN
    CREATE POLICY "support_tickets_select_own" ON "support_tickets"
      FOR SELECT TO authenticated
      USING (auth.uid() = user_id);
  END IF;
END $$;
--> statement-breakpoint

-- Authenticated and anonymous visitors can submit support requests
DO $$ BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies WHERE tablename = 'support_tickets' AND policyname = 'support_tickets_insert_any'
  ) THEN
    CREATE POLICY "support_tickets_insert_any" ON "support_tickets"
      FOR INSERT TO authenticated, anon
      WITH CHECK (true);
  END IF;
END $$;
