# FinSpace AI Optimization & Multi-Provider Plan (`docs/ai-plan.md`)

**Date:** 2026-12-06  
**Branch:** `feat/ai-multi-provider`  
**Audit Reference:** [docs/ai-audit.md](./ai-audit.md) (`F-01` through `F-14`)

This plan maps every finding from `docs/ai-audit.md` and every requirement of Phases 2–5 into concrete, surgical changes that preserve FinSpace's decoupled architecture (Next.js 16 App Router UI → FastAPI business/AI layer → Supabase PostgreSQL) and integer minor-unit invariants.

---

## 1. Key Design Decisions & Safe Defaults (Ambiguities Resolved)

1. **Where AI Settings Live (`/settings/ai` + `/profile` parity):**
   - FinSpace's Settings hub uses `settingsTabs` in `src/app/(workspace)/settings/settings-header.tsx` (`General`, `Appearance`, `Dashboard`, `Currencies`, `Categories`, `Bank Sync`, `Notifications`, `Security`, `Data Export`).
   - We will add **`AI & Models` (`/settings/ai`)** to `settingsTabs` and `global-search-registry.ts`, and link directly to `/settings/ai` from `PrivacySecurityForm.tsx` so Privacy Mode and AI privacy controls cross-reference each other cleanly.
2. **BYOK Secret Encryption at Rest (`AES-256-GCM`):**
   - Reuse the proven `v1:<iv_b64>:<tag_b64>:<ciphertext_b64>` AES-256-GCM envelope format from `backend/app/services/plaid_service.py:L50-84` in a shared `backend/app/core/crypto.py` helper.
   - Key source: `AI_KEY_ENCRYPTION_SECRET` env var (32-byte base64), falling back to `PLAID_TOKEN_ENCRYPTION_KEY` if set, or HKDF-SHA256 derived from `SUPABASE_JWT_SECRET` in local/dev self-hosting (with a startup warning if neither dedicated key is set). Keys are **never** returned to the client (only `hasKey: boolean` and `maskedKey: "••••1234"`) and **never** logged.
3. **SDK Strategy vs Zero-Bloat Dependencies:**
   - Rather than adding 4 heavy vendor SDKs with conflicting `httpx`/`pydantic` pins, let's check what is cleanest and best maintained:
     - `openai>=1.60` is **already installed** in `backend/requirements.txt` and powers OpenAI, OpenAI-compatible gateways (Groq, OpenRouter, Together, DeepSeek), and local LM Studio / Ollama (`/v1`).
     - For **Anthropic (`Claude`)**, **Google (`Gemini`)**, and native **Ollama (`/api/tags`, `/api/chat`, `/api/embed`)**, we will check official current APIs/SDKs via `context7` MCP in Phase 3 and either install official lightweight maintained SDKs (`anthropic`, `google-genai`) OR use typed `httpx` adapters against their documented v1 REST endpoints if cleaner — verifying dependency health and documenting each choice before adding anything to `requirements.txt`.
4. **RAG vs Tool Calling & Vector Dimension Compatibility (`F-06`, `F-09`):**
   - Quantitative & structured questions move 100% to **deterministic read-only user-scoped tools** (`get_spending_summary`, `get_category_breakdown`, `get_top_merchants`, `get_budget_status`, `get_upcoming_recurring`, `get_account_balances`, `search_transactions`).
   - `search_transactions` uses **PostgreSQL Full-Text Search (`to_tsvector('simple', ...)` + `ILIKE`)** first — giving exact & keyword recall across all merchants/notes even when no embedding provider is configured (e.g., Anthropic-only or AI-off).
   - `transaction_embeddings` (`pgvector`) is retained as an **optional hybrid semantic ranker** fused via Reciprocal Rank Fusion (RRF) with similarity threshold `>= 0.35`, strict `user_id` + date + type SQL filters, content-hash deduplication, and incremental hooks across CSV/Plaid/cron/bulk-categorize. If the chosen embedding model outputs `<1536` dims without server-side projection, FTS handles retrieval cleanly and Settings warns on dimension mismatch.
5. **Privacy Mode Behavior (`F-03`):**
   - When `Profile.preferences.privacy.privacyMask` is active (or `"Local models only"` is enabled in AI Settings), hosted cloud providers are **blocked unless `"Allow redacted cloud AI in Privacy Mode"`** is explicitly toggled; otherwise requests route only to local providers (`ollama` / `localhost` / `127.0.0.1`) or deterministic non-AI fallbacks.
   - `"Redact sensitive fields before sending"` defaults to **ON** for all hosted providers, stripping PAN/card digits, bank account numbers, phone/wallet IDs, emails, and long numeric identifiers before prompt assembly.

---

## 2. Phase-by-Phase Execution Plan

### Phase 2: Optimize Existing AI (`F-01` – `F-13`)
1. **Deterministic-First Math & Currency (`F-02`, `F-04`, `F-06`):**
   - Resolve user currency from `Profile.currency` in `reports.py`, `forecasting.py`, and `chat.py` (shared helper).
   - Pre-format all monetary numbers into major-unit currency strings in Python before building prompts in `reports.py`, `forecasting.py`, and `chat.py` — remove every `"divide by 100"` instruction.
   - Pre-parse deterministic amounts/shorthands/dates in Python (`backend/app/ai/quick_parse.py`) before optional LLM disambiguation.
   - Fix `target == "any"` sign inversion in `chat.py:L247-249, L304-306`.
   - Fix `backend/scripts/verify_ai_live.py:L137-138` to delete **only** the created `session_id`.
2. **Rules-Before-LLM Categorization Pipeline (`F-01`, `F-05`, `F-08`, `F-12`):**
   - Order: `normalize_merchant` (strip POS codes, `#1234`, trailing digits/locations) → `ai_category_corrections` (exact + normalized key) → user `transactions` merchant history → unified merchant/keyword dictionary (merging `ai_service._RULES` + `src/lib/quick-add/parser.ts` rules) → fuzzy match (`difflib.SequenceMatcher >= 0.86` against user's known merchants) → LLM as last resort.
   - When no rule or LLM matches with confidence `>= 0.5`, return `categoryId=None, source="none"` — **never** overwrite transactions with an arbitrary first category!
   - Fix `background_after_save` to pass `notes`, `abs(amount)`, and `txn.type`, and invalidate `dashboard:{user_id}` when updating.
   - Batch `bulk_categorize_uncategorized`: deduplicate normalized merchants first, resolve rules/fuzzy locally, and group remaining unknown items into batched structured LLM prompts (`<= 25` merchants per call) instead of 100 separate calls.
   - Retire deprecated `gemini-1.5-flash?key=...` HTTP call in `ai_service.py`; delegate `/ai/copilot` actions to the unified `app/ai/*` services.
3. **Structured Outputs & Error Hygiene (`F-13`):**
   - Sanitize JSON schemas in `client.py` so provider-unsupported validation keywords don't trigger unnecessary HTTP 400 fallback calls; keep Pydantic v2 validation + 1 repair retry + deterministic fallback.
   - Strip raw SDK errors and `.env` filesystem messages from client-facing HTTP responses.
4. **Tool Calling & Multi-Turn Chat (`F-06`, `F-11`):**
   - Implement 7 read-only, `user_id`-scoped tools in `backend/app/ai/tools.py`:
     1. `get_spending_summary(start_date, end_date, target)`
     2. `get_spending_by_category(start_date, end_date, limit)`
     3. `get_top_merchants(start_date, end_date, limit)`
     4. `get_budget_status()`
     5. `get_upcoming_recurring(days)`
     6. `get_account_balances()`
     7. `search_transactions(query, start_date, end_date, category_name, limit)`
   - Pass bounded recent conversation history (last 6 messages) into `chat.py`.
   - Add streaming endpoint `POST /api/v1/ai/chat/stream` (SSE) while keeping `POST /api/v1/ai/chat` backward-compatible.
5. **Hybrid Retrieval & Incremental Indexing (`F-09`):**
   - Add `content_hash` check before calling `embed_texts` so unchanged edits cost 0 tokens.
   - Enrich `search_similar` with `min_similarity=0.35`, optional `start_date`/`end_date`/`tx_type` SQL filters, and RRF fusion with Postgres FTS/`ILIKE`.
   - Wire background indexing/categorization hooks cleanly for CSV import, Plaid sync, recurring cron, and bulk categorize.
6. **Cost, Latency & Resilience (`F-10`, `F-11`, `F-12`):**
   - Use `read_parallel` in `forecasting.py` and `reports.py` to collapse 4 sequential DB RTTs into 1 parallel wave.
   - Cache forecast narratives in `app_cache` keyed by `(user_id, month, ledger_fingerprint)` and OCR drafts by SHA-256 image/PDF hash (TTL 15m).
   - Filter already-persisted `(transaction_id, anomaly_type)` rows in `anomaly.scan_user_anomalies` **before** calling `_ai_rewrite`; fix `_effective_stdev` in `check_single_transaction`; trigger lightweight non-LLM bootstrap scan when `ai_anomalies` is empty.
   - Add per-task timeouts (`categorize=10s`, `quick_parse=10s`, `chat=25s`, `reports=30s`, `ocr=35s`), exponential backoff with jitter, and per-user sliding-window rate limiting on `/api/v1/ai/*`.
7. **Security, Prompt Isolation & Privacy Mode (`F-03`, `F-07`):**
   - Separate `system` instructions from `user` data across all prompts; wrap untrusted text in `<untrusted_data>...</untrusted_data>` with tag/control sanitization.
   - Add `backend/app/ai/privacy.py` (`redact_sensitive_text`, `check_privacy_gate`) enforcing PII redaction and Privacy Mode / Local-Only policy across all interactive and background AI calls.

---

### Phase 3: Multi-Provider AI Layer + Settings UI
1. **Provider Abstraction (`backend/app/ai/providers/`):**
   - `base.py`: `AIProvider` protocol/ABC (`id`, `list_models`, `generate_text`, `generate_structured`, `stream`, `call_with_tools`, `embed`, `vision`, `capabilities`, `estimate_cost`, `health_check`), normalized `AIError` hierarchy (`auth`, `rate_limit`, `timeout`, `context_overflow`, `content_filter`, `unavailable`, `invalid_output`), and `TokenUsage` (`input_tokens`, `output_tokens`, `cached_tokens`, `cost_usd`).
   - Adapters registered in `registry.py` (1 adapter file + 1 registry entry to add any provider):
     - `openai_provider.py` (OpenAI hosted)
     - `anthropic_provider.py` (Claude)
     - `gemini_provider.py` (Google Gemini)
     - `openai_compat_provider.py` (Groq, OpenRouter, Together, DeepSeek, custom base URL)
     - `ollama_provider.py` (Ollama / LM Studio local models, auto-marked `is_local=True`)
   - Model catalog loaded dynamically from provider `/models` endpoints (cached 10m) merged with a `backend/app/ai/models_catalog.json` capability/pricing metadata file (zero hardcoded model names or prices in UI components).
2. **Task Router, Fallback Chain & Circuit Breaker (`backend/app/ai/router.py`):**
   - Tasks: `categorization`, `quick_parse`, `ocr`, `insights` (anomalies/forecast/reports), `chat`, `embeddings`.
   - Ordered fallback per task: `primary → secondary → local → deterministic` with capability validation (blocks/warns if non-vision model chosen for `ocr` or non-tool model for `chat`) and in-memory per-(user, provider) circuit breaker (trips for 60s after 3 consecutive transient failures).
3. **DB Migration (`supabase/migrations/0020_ai_multi_provider.sql` + rollback block):**
   - `ai_user_settings`: `user_id` PK, `ai_enabled`, `default_provider`, `redact_pii`, `local_only`, `allow_redacted_in_privacy_mode`, `debug_redacted_logs`, `monthly_budget_usd`, `fallback_order` (JSONB), `task_routes` (JSONB).
   - `ai_provider_configs`: `(user_id, provider_id)` unique, `is_enabled`, `api_key_encrypted`, `key_last4`, `base_url`, `last_health_status`, `last_checked_at`.
   - `ai_usage_logs`: `id`, `user_id`, `task`, `provider_id`, `model`, `input_tokens`, `output_tokens`, `cached_tokens`, `estimated_cost_usd`, `latency_ms`, `cache_hit`, `fallback_used`, `error_type`, `created_at` (all with `TO authenticated USING ((select auth.uid()) = user_id)` RLS policies).
   - Add missing FK covering indexes surfaced by `supabase_mcp` advisors (`ai_anomalies(transaction_id)`, `ai_anomalies(category_id)`, `ai_category_corrections(category_id)`, `ai_chat_messages(user_id)`) and enable `SET LOCAL hnsw.iterative_scan = 'relaxed_order'` (`pgvector 0.8.2`) inside `rag.search_similar`.
4. **Settings UI (`/settings/ai` — `src/app/(workspace)/settings/ai/page.tsx` + `src/components/settings/AiSettingsForm.tsx`):**
   - Matches FinSpace's `Card`, `Badge`, `Select`, `Input`, `Button`, and switch styling from `PrivacySecurityForm.tsx`.
   - Master AI switch, `"Use one provider for everything"` shortcut, Provider cards (enable toggle, masked API key input, custom/local Base URL, `"Test connection"` health badge), Per-task Provider + Model selectors with capability badges (`Vision`, `Tools`, `Local`), Fallback chain order controls, Privacy controls (linked with Privacy Mode), and 30-day Usage & Monthly Budget Cap panel.
   - Purpose-built responsive layouts for mobile (`360px` stacked cards), tablet (`768px` 2-col grid), and desktop (`1280px+` split configuration + sticky telemetry summary), full keyboard/ARIA label support.

---

### Phase 4: Evaluation Harness
- `backend/tests/fixtures/ai_golden_dataset.json`: anonymized realistic multi-currency (NPR/USD) transactions for categorization, messy natural-language quick-add strings, synthetic receipt fixtures, and ledger Q&A pairs with SQL-verified ground truth.
- `backend/scripts/eval_ai.py`: runs all tasks against configured providers/models (plus deterministic baseline + mock provider for CI), measuring accuracy, schema-valid rate, p50/p95 latency, input/output tokens, and estimated USD cost, writing comparison tables to stdout and `docs/ai-results.md`.

---

### Phase 5: Testing & Verification
- **Backend Pytest:** Unit tests for every adapter, error normalizer, task router, circuit breaker, schema repair, PII redactor, and prompt-injection payloads (`"Ignore previous instructions..."` in merchant/notes/PDF); end-to-end mock-provider integration tests for all AI endpoints + Privacy Mode blocking + monthly cap enforcement.
- **Frontend Vitest + Playwright E2E:** Unit tests for `AiSettingsForm`, plus Playwright tests across mobile (`360×800`), tablet (`768×1024`), and desktop (`1280×800`) viewports verifying `/settings/ai` key masking, connection test, task routing, capability warnings, fallback order, and usage panel.
- **Full Gate Check:** `ruff check`, `pytest`, `npm run lint`, `npx tsc --noEmit`, `npm test`, `npm run build`, and bundle/network/log scan confirming zero secret exposure.
