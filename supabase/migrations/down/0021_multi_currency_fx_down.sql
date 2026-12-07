-- Rollback migration for 0021_multi_currency_fx.sql
DROP POLICY IF EXISTS "fx_rates_read_authenticated" ON "fx_rates";
DROP TABLE IF EXISTS "fx_rates";
ALTER TABLE "accounts" DROP COLUMN IF EXISTS "currency";
DELETE FROM public._migrations WHERE name = '0021_multi_currency_fx.sql';
