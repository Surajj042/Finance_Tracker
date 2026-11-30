-- 0018_ious.sql
-- Peer-to-peer IOU & Lending tracker: contacts (people), lent/borrowed records (ious),
-- and partial/full repayments (iou_payments), with RLS and reversible rollback comments.

CREATE TABLE IF NOT EXISTS "people" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  "user_id" uuid NOT NULL REFERENCES "profiles"("id") ON DELETE CASCADE,
  "name" text NOT NULL,
  "contact" text,
  "avatar_color" text NOT NULL DEFAULT '#5B8CFF',
  "created_at" timestamp NOT NULL DEFAULT now(),
  "updated_at" timestamp NOT NULL DEFAULT now()
);
--> statement-breakpoint

CREATE INDEX IF NOT EXISTS "people_user_id_idx" ON "people" ("user_id");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "people_user_name_idx" ON "people" ("user_id", lower("name"));
--> statement-breakpoint

CREATE TABLE IF NOT EXISTS "ious" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  "user_id" uuid NOT NULL REFERENCES "profiles"("id") ON DELETE CASCADE,
  "person_id" uuid NOT NULL REFERENCES "people"("id") ON DELETE CASCADE,
  "direction" text NOT NULL CHECK ("direction" IN ('lent', 'borrowed')),
  "principal_minor" bigint NOT NULL CHECK ("principal_minor" > 0),
  "currency" text NOT NULL DEFAULT 'USD',
  "date" timestamp NOT NULL,
  "due_date" date,
  "note" text,
  "status" text NOT NULL DEFAULT 'open' CHECK ("status" IN ('open', 'partial', 'settled', 'forgiven')),
  "linked_account_id" uuid REFERENCES "accounts"("id") ON DELETE SET NULL,
  "linked_transaction_id" uuid REFERENCES "transactions"("id") ON DELETE SET NULL,
  "forgiven_as_expense" boolean NOT NULL DEFAULT false,
  "forgiven_transaction_id" uuid REFERENCES "transactions"("id") ON DELETE SET NULL,
  "snoozed_until" date,
  "source_split_id" text,
  "created_at" timestamp NOT NULL DEFAULT now(),
  "updated_at" timestamp NOT NULL DEFAULT now()
);
--> statement-breakpoint

CREATE INDEX IF NOT EXISTS "ious_user_id_idx" ON "ious" ("user_id");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "ious_user_status_idx" ON "ious" ("user_id", "status");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "ious_person_id_idx" ON "ious" ("person_id");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "ious_due_date_idx" ON "ious" ("user_id", "due_date");
--> statement-breakpoint

CREATE TABLE IF NOT EXISTS "iou_payments" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  "user_id" uuid NOT NULL REFERENCES "profiles"("id") ON DELETE CASCADE,
  "iou_id" uuid NOT NULL REFERENCES "ious"("id") ON DELETE CASCADE,
  "amount_minor" bigint NOT NULL CHECK ("amount_minor" > 0),
  "date" timestamp NOT NULL,
  "account_id" uuid REFERENCES "accounts"("id") ON DELETE SET NULL,
  "transaction_id" uuid REFERENCES "transactions"("id") ON DELETE SET NULL,
  "note" text,
  "created_at" timestamp NOT NULL DEFAULT now()
);
--> statement-breakpoint

CREATE INDEX IF NOT EXISTS "iou_payments_iou_id_idx" ON "iou_payments" ("iou_id");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "iou_payments_user_date_idx" ON "iou_payments" ("user_id", "date");
--> statement-breakpoint

ALTER TABLE "people" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE "ious" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE "iou_payments" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint

DO $$ BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies WHERE tablename = 'people' AND policyname = 'people_own_all'
  ) THEN
    CREATE POLICY "people_own_all" ON "people"
      FOR ALL TO authenticated
      USING (auth.uid() = user_id)
      WITH CHECK (auth.uid() = user_id);
  END IF;
END $$;
--> statement-breakpoint

DO $$ BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies WHERE tablename = 'ious' AND policyname = 'ious_own_all'
  ) THEN
    CREATE POLICY "ious_own_all" ON "ious"
      FOR ALL TO authenticated
      USING (auth.uid() = user_id)
      WITH CHECK (auth.uid() = user_id);
  END IF;
END $$;
--> statement-breakpoint

DO $$ BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies WHERE tablename = 'iou_payments' AND policyname = 'iou_payments_own_all'
  ) THEN
    CREATE POLICY "iou_payments_own_all" ON "iou_payments"
      FOR ALL TO authenticated
      USING (auth.uid() = user_id)
      WITH CHECK (auth.uid() = user_id);
  END IF;
END $$;

-- REVERSIBLE ROLLBACK (manual down migration):
-- DROP POLICY IF EXISTS "iou_payments_own_all" ON "iou_payments";
-- DROP POLICY IF EXISTS "ious_own_all" ON "ious";
-- DROP POLICY IF EXISTS "people_own_all" ON "people";
-- DROP TABLE IF EXISTS "iou_payments";
-- DROP TABLE IF EXISTS "ious";
-- DROP TABLE IF EXISTS "people";
