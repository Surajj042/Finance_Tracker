-- Idempotency guards for background jobs.
-- Dedupe any rows created by overlapping cron runs before adding the keys.

DELETE FROM "recurring_executions" a
USING "recurring_executions" b
WHERE a.ctid < b.ctid
  AND a."recurring_id" = b."recurring_id"
  AND a."scheduled_for" = b."scheduled_for";

CREATE UNIQUE INDEX IF NOT EXISTS "recurring_executions_recurring_scheduled_key"
  ON "recurring_executions" ("recurring_id", "scheduled_for");

CREATE UNIQUE INDEX IF NOT EXISTS "portfolio_snapshots_portfolio_date_key"
  ON "portfolio_snapshots" ("portfolio_id", "date");
