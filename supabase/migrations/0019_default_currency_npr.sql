-- 0019_default_currency_npr.sql
-- Make NPR the default currency for newly created profiles, presets, and IOUs.

ALTER TABLE "profiles" ALTER COLUMN "currency" SET DEFAULT 'NPR';
--> statement-breakpoint
ALTER TABLE "presets" ALTER COLUMN "currency" SET DEFAULT 'NPR';
--> statement-breakpoint
ALTER TABLE "ious" ALTER COLUMN "currency" SET DEFAULT 'NPR';
