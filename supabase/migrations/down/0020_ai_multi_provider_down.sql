-- Rollback migration for 0020_ai_multi_provider.sql
DROP POLICY IF EXISTS "Users can manage own ai usage logs" ON "ai_usage_logs";
DROP POLICY IF EXISTS "Users can manage own ai provider configs" ON "ai_provider_configs";
DROP POLICY IF EXISTS "Users can manage own ai user settings" ON "ai_user_settings";

DROP TABLE IF EXISTS "ai_usage_logs";
DROP TABLE IF EXISTS "ai_provider_configs";
DROP TABLE IF EXISTS "ai_user_settings";

DROP INDEX IF EXISTS "ai_chat_messages_user_id_idx";
DROP INDEX IF EXISTS "ai_category_corrections_category_id_idx";
DROP INDEX IF EXISTS "ai_anomalies_category_id_idx";
DROP INDEX IF EXISTS "ai_anomalies_transaction_id_idx";

DELETE FROM public._migrations WHERE name = '0020_ai_multi_provider.sql';
