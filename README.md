# FinSpace — Personal Finance & NEPSE Investment Tracker

FinSpace is an editorial-grade, privacy-first personal finance platform and investment tracker built with a **decoupled architecture**: a **Next.js 16 (App Router) frontend**, a **FastAPI (Python) backend**, and a shared **Supabase PostgreSQL** database.

> **Phase 1 migration status**: The backend is being migrated out of Next.js into FastAPI. See [documents/MIGRATION_PLAN.md](documents/MIGRATION_PLAN.md) for the full step-by-step plan. During the transition, some data access may still live in Server Actions/Route Handlers until its endpoint is migrated; every migrated domain is served exclusively by FastAPI.

---

## Architecture at a Glance

```
Browser
  ↕  HTTP (HTML, RSC payloads, static assets)
Next.js 16  —  frontend only (App Router, React Server Components, client components)
  ↕  HTTP/JSON  (Next.js server components & client fetch → FastAPI REST API)
FastAPI (Python)  —  all business logic, data access, validation, external services
  ↕  SQL (async, pooled)
Supabase PostgreSQL  —  same database, unchanged (Supabase Auth continues to own identities)
```

- **Next.js** keeps the entire UI (pages, widgets, design system). It no longer talks to Postgres and no longer holds business logic: Server Components and client components call FastAPI endpoints over HTTP/JSON.
- **FastAPI** owns every query, mutation, transaction, and integration (ShareHub NEPSE, Plaid, Gemini). It validates Supabase-issued JWTs on every request and enforces per-user data ownership in the service layer.
- **Supabase** remains exactly as-is: same Postgres instance, same schema, same Supabase Auth (GoTrue) issuing JWTs, same RLS policies (defense in depth).

---

## Features

- **Transaction Management**: Income, expense, and double-entry transfers with linked account balancing, customizable categories, recurring automation, and CSV imports.
- **Account Aggregation**: Depository, credit, and investment accounts with real-time balance recalculation and archived account exclusion.
- **Budget Planning**: Category spending limits, UTC month-aligned progress tracking, remaining balances, and overspend alerting.
- **Savings Goals**: Multi-target tracking, progress percentages, milestone calculations, and status transitions (active, paused, completed, archived).
- **Financial Reports & Analytics**: Monthly income vs. expense breakdowns, net worth tracking, savings rate analysis, cash flow trajectory, and category spending distributions.
- **NEPSE Investment Engine**: Live Nepal Stock Exchange (NEPSE) market index, sector sub-indices, top gainers/losers, company detail pages with fundamentals, custom portfolios, automated Weighted Average Cost (WAC) basis, and realized/unrealized P&L accounting under SEBON regulations.
- **User Preferences**: Multi-currency support (NPR, USD, EUR, GBP, INR, etc.), configurable number formatting (standard, Indian/Nepali lakh separators, European commas), decimal precision, theme mode (Light Editorial / Dark Cinematic Luxury), and custom dashboard layouts.
- **Data Export & Portability**: CSV transaction export with formula injection sanitization and full JSON account data archive.
- **AI Finance & Expense Intelligence** (provider-agnostic, OpenAI-compatible):
  - **Scan Bills & Receipts** — vision OCR + structured extraction to a reviewable draft transaction (PDF bills via text extraction fallback).
  - **Automatic Categorization** — cheapest-first pipeline (correction cache → merchant history → LLM structured output → keyword rules) with a self-improving feedback loop and bulk "auto-categorize uncategorized".
  - **Unusual Spending Alerts** — deterministic statistics (leave-one-out z-scores > 2.5, IQR fences, frequency spikes, 24h duplicate charges) persisted with dismissable, grounded AI-written explanations.
  - **Monthly Expense Forecasting** — pure-Python quant engine (least-squares trend blended with weighted moving average, graceful degradation) plus current-month pace and budget-at-risk projection.
  - **AI Financial Reports** — exact SQL metrics + grounded executive narrative (wins, drivers, adherence, 3 recommendations), persisted for free re-reading, exported as Markdown/PDF.
  - **AI Finance Assistant** — hybrid chat: deterministic SQL for quantitative questions, pgvector semantic retrieval for fuzzy ones, grounded synthesis that cites real transactions; full chat history persisted.

### AI architecture invariants (binding)

1. **LLMs never do math.** Every total, average, z-score, forecast, and rate is computed in PostgreSQL or Python (`backend/app/ai/*` quantitative engines). The LLM only extracts, classifies, orchestrates, and narrates — always from exact figures given to it.
2. **Provider-agnostic AI layer.** One client (`backend/app/ai/client.py`, OpenAI-compatible SDK) configured entirely via env: `AI_BASE_URL`, `AI_API_KEY`, `AI_MODEL`, `AI_VISION_MODEL`, `AI_EMBEDDING_MODEL` — works with OpenAI, Gemini's OpenAI-compat endpoint, OpenRouter, or a local gateway without code changes.
3. **Structured outputs only.** Every LLM extraction/categorization lands in validated Pydantic v2 schemas (strict json_schema → json_object fallback → one repair round); malformed JSON can never reach the app.
4. **Strict user isolation.** Every AI query, RAG retrieval, forecast, and report filters by the JWT-verified `user_id`; chat sessions, reports, anomalies, embeddings, and correction caches are per-user tables with RLS.
5. **Zero regression on core speed.** AI work runs in FastAPI `BackgroundTasks` (post-response) or dedicated endpoints; core ledger endpoints are untouched and benchmarked (see §Performance Architecture).

New AI tables live in `supabase/migrations/0015_ai_intelligence.sql`
(`transaction_embeddings` with pgvector + HNSW, `ai_anomalies`, `ai_reports`,
`ai_chat_sessions`, `ai_chat_messages`, `ai_category_corrections`). Endpoint
reference and a per-feature curl testing checklist:
[documents/AI_TESTING_CHECKLIST.md](documents/AI_TESTING_CHECKLIST.md).

---

## Tech Stack

| Layer | Technologies |
| :--- | :--- |
| **Frontend Framework** | Next.js 16 (App Router with Turbopack, React Server Components), React 19 |
| **Frontend Styling** | Tailwind CSS v4, Framer Motion, `@dnd-kit` (Sortable Widgets) |
| **Visualizations** | Recharts, Lucide React Icons |
| **API Backend** | FastAPI (Python 3.12+), Uvicorn, Pydantic v2 settings & schemas |
| **Data Access** | SQLAlchemy 2.0 (async) with asyncpg driver, pooled connections |
| **AI Layer** | OpenAI-compatible SDK (`openai`), pgvector (HNSW) for RAG, `pypdf` for PDF bills, `fpdf2` for report PDF export |
| **Database** | Supabase PostgreSQL (unchanged) via pooler connection string |
| **Authentication** | Supabase Auth (GoTrue) — JWT issued at the edge, validated in FastAPI |
| **Validation** | Pydantic v2 on the backend (mirrors the former Zod schemas), Zod retained client-side |
| **Testing & Quality** | Vitest + Testing Library (frontend), Pytest + httpx (backend), ESLint 9, TypeScript 5, Ruff/mypy (backend) |

---

## Calculation & Accounting Conventions

FinSpace enforces strict financial mathematics to eliminate floating-point drift and reporting discrepancies. These conventions are preserved verbatim in the Python backend:

1. **Integer Minor Units**: All monetary values in the database, backend calculations, and API payloads are stored and manipulated as integers representing minor units (`cents` for USD/EUR or `paisa` for NPR/INR: `1.00 = 100`).
2. **Deterministic Rounding**: Any display conversion or fee calculation rounds on minor units, avoiding cumulative precision errors (`0.1 + 0.2 != 0.3`). Formatting to major units happens only at the presentation layer.
3. **Double-Entry Transfers**: Transfers generate balanced debit and credit legs linked via a shared `transferGroupId`. Transfer legs are explicitly excluded from income and expense cash flow aggregates.
4. **Timezone & Month Boundaries**: Monthly filters and aggregations use strict UTC month boundaries to prevent timezone drift on the 1st and 31st of each month.
5. **Recurring Anchor Day Preservation**: Recurring date calculations preserve anchor month-end days (e.g., Jan 31 -> Feb 28 -> Mar 31) and leap-year boundaries (Feb 29).
6. **Robust Input Parsing**: User-submitted amounts are sanitized, stripping currency symbols and safely parsing Western (`"1,234.56"`) and South Asian (`"12,34,567.89"`) formats plus European comma decimals.
7. **CSV Formula Injection Mitigation**: All exported CSV fields are neutralized against formula injection triggers (`=`, `+`, `-`, `@`, `\t`, `\r`).
8. **NEPSE Securities Basis**: Cost basis follows SEBON regulatory guidelines using Weighted Average Cost (WAC):
   $$\text{New WAC} = \frac{(\text{Current Qty} \times \text{Current WAC}) + (\text{New Qty} \times \text{New Buy Price})}{\text{Current Qty} + \text{New Qty}}$$
   Broker commissions and SEBON regulatory fees are calculated on integer paisa.

---

## Getting Started

### 1. Prerequisites

- Node.js 20+ (recommended: Node.js 22 LTS) for the frontend
- Python 3.12+ with `uv` or `pip` for the backend
- A Supabase PostgreSQL project with authentication enabled (unchanged)

### 2. Environment Setup

**Frontend** — copy `.env.example` to `.env.local`:

```env
# Supabase Auth (browser + edge session handling — the frontend keeps this)
NEXT_PUBLIC_SUPABASE_URL=https://your-project.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=your-anon-key

# FastAPI backend base URL consumed by the Next.js server/client
NEXT_PUBLIC_API_URL=http://localhost:8000
API_URL=http://localhost:8000            # server-side fetches (no public prefix)
API_INTERNAL_KEY=optional-shared-secret  # optional extra protection between Next.js and FastAPI

# Application URL
NEXT_PUBLIC_SITE_URL=http://localhost:3000
```

**Backend** — create `backend/.env`:

```env
# Same Supabase Postgres instance (session pooler or direct connection string)
DATABASE_URL=postgresql+asyncpg://postgres.[PROJECT-REF]:[PASSWORD]@aws-0-[REGION].pooler.supabase.com:5432/postgres

# Supabase project for JWT validation
SUPABASE_URL=https://your-project.supabase.co
SUPABASE_JWT_SECRET=your-jwt-secret        # from Supabase Dashboard → Settings → API → JWT Settings
SUPABASE_ANON_KEY=your-anon-key            # optional: JWKS / /auth/v1/user fallback validation

# Cron protection for recurring/snapshot endpoints
CRON_SECRET=your-secure-cron-secret

# Optional integrations (unchanged behavior, now executed by FastAPI)
PLAID_ENV=sandbox
PLAID_CLIENT_ID=
PLAID_SECRET=
PLAID_TOKEN_ENCRYPTION_KEY=
GEMINI_API_KEY=
SHAREHUB_API_KEY=

# CORS: allowed frontend origins (comma-separated)
CORS_ORIGINS=http://localhost:3000

# AI Finance & Expense Intelligence (provider-agnostic, OpenAI-compatible)
AI_BASE_URL=https://api.openai.com/v1    # or Gemini/OpenRouter/local gateway
AI_API_KEY=your-key
AI_MODEL=gpt-4o-mini                     # fast model: categorize, intent, narratives
AI_VISION_MODEL=gpt-4o-mini              # vision model: receipt OCR
AI_EMBEDDING_MODEL=text-embedding-3-small  # must emit 1536-dim vectors (pgvector column)
```

### 3. Database

No schema changes are required for Phase 1 — the backend connects to the exact same tables. Run migrations when initializing a fresh database or after pulling new ones (e.g. `0015_ai_intelligence.sql` for the AI layer):

```bash
cd backend && .venv/bin/python scripts/run_migrations.py   # SQL migrations in supabase/migrations/ (tracked in _migrations)
```

### 4. Running the App (two processes)

```bash
# Terminal 1 — FastAPI backend (http://localhost:8000, docs at /docs)
cd backend
uvicorn app.main:app --reload --port 8000

# Terminal 2 — Next.js frontend (http://localhost:3000)
npm run dev
```

---

## Available Scripts

| Command | Description |
| :--- | :--- |
| `npm run dev` | Starts the Next.js frontend on `http://localhost:3000` |
| `npm run build` | Builds the production Next.js frontend bundle |
| `npm run start` | Runs the production frontend server |
| `npm run lint` | Runs ESLint 9 validation across frontend files |
| `npm test` | Runs the frontend unit test suite via Vitest |
| `npm run test:e2e` | Playwright responsive smoke tests at 320/390/768px (needs Google Chrome). Set `E2E_FULL_STACK=1`, `E2E_EMAIL` and `E2E_PASSWORD` with the FastAPI backend running to include the authenticated dashboard/settings checks. |
| `uvicorn app.main:app --reload` | Starts the FastAPI backend on `http://localhost:8000` (run inside `backend/`) |
| `pytest` | Runs the backend test suite (run inside `backend/`) |

---

## Performance Architecture (measured 2026-11-22)

The Supabase Postgres is in `ap-northeast-1` (Tokyo) at ~150-170ms network RTT, so latency is dominated by **round-trip count**, not query time (all queries EXPLAIN at <1ms; indexes from migrations 0011/0012 are live). Design rules that follow from that measurement:

- **Session pooler `:5432`, not `:6543`.** The transaction pooler disables asyncpg prepared statements (2 round trips per query); the session pooler does 1. `backend/.env` must point at `:5432`. The `:6543` statement-cache guard in `core/database.py` stays as a fallback.
- **`pool_pre_ping=False`.** Measured ~450ms (3 round trips) added to *every* request. Stale-socket safety comes instead from the GET retry middleware (`StaleConnectionRetryMiddleware`) and the 60s connection keeper (`keep_pool_warm`) — both in `app/main.py` / `app/core/database.py`.
- **Pool sized under the Supavisor client cap (15):** `pool_size=11, max_overflow=3`. Running two backend instances against one project will contend for the cap.
- **Reads fan out, never serialize.** Multi-query reads (dashboard, reports, budgets) use `read_parallel` — one autocommit session per independent query — collapsing wall time from sum(queries) to max(query). Measured: 8 warm parallel reads = 156ms vs 1550ms sequential.
- **Autocommit sessions for pure GET endpoints** (`get_read_db`): no BEGIN/COMMIT round trips. Mutations always keep full transactions (`SessionLocal`); never hand an autocommit session to a service that writes (`session.begin()` silently no-ops under AUTOCOMMIT).
- **Dashboard payload TTL cache (60s, per user)** with invalidation on every ledger/account/category/goal/layout/holdings/cron/plaid mutation. Repeat navigations are ~10-20ms.
- **Naive-UTC bind params are still mandatory** (`app/utils/naive.py`) — timestamp columns are without time zone.

Benchmark tooling (read-only, safe to run): `backend/scripts/bench_live.py` (RTT probe, live index inventory, EXPLAIN ANALYZE, per-endpoint wall vs DB-time attribution via the real ASGI app) and `backend/scripts/bench_idle.py` (idle-connection survival).

**Endpoint results (median, live Supabase):** dashboard/data 3,712ms → 11-21ms cached / ~0.5-2s fresh; transactions 1,235 → 170ms; budgets 1,549 → 174ms; goals 1,222 → 337ms cold / 7ms warm; recurring 1,236 → 174ms; reports 1,839 → 175-370ms; profile 1,228 → 170ms; accounts/categories/holdings 4-8ms (TTL-cached).

### Supabase isolation test (5 minutes)

If latency still feels high, prove whether Supabase is the remaining bottleneck:

1. `docker run --name finspace-pg -e POSTGRES_PASSWORD=postgres -p 5433:5432 -d postgres:16`
2. Restore schema: `psql postgresql://postgres:postgres@localhost:5433/postgres -f supabase/migrations/0001_silent_celestials.sql` (plus 0002-0014 in order, skip RLS grants if they error locally)
3. In `backend/.env`: `DATABASE_URL=postgresql+asyncpg://postgres:postgres@localhost:5433/postgres`, restart uvicorn
4. `backend/.venv/bin/python scripts/bench_live.py --skip-endpoints` then with endpoints — compare the `SELECT 1` median: ~1ms local vs ~150ms Tokyo. If endpoints drop to <50ms locally, the residual latency is Supabase region RTT; the app code is exonerated.

---

## Project Structure

```
├── backend/                # FastAPI backend (all business logic & data access)
│   ├── app/
│   │   ├── main.py         # App factory, middleware, CORS, router registration
│   │   ├── core/           # Settings, database engine/session, security (JWT), caching
│   │   ├── ai/             # AI Finance & Expense Intelligence: client, ocr, categorizer, anomaly, forecasting, reports, rag, chat
│   │   ├── models/         # SQLAlchemy 2.0 ORM models (mirror of existing tables + AI tables)
│   │   ├── schemas/        # Pydantic v2 request/response schemas
│   │   ├── routers/        # HTTP layer: transactions, accounts, budgets, goals, investments…
│   │   ├── services/       # Business logic + external services (ShareHub, Plaid, Gemini)
│   │   └── deps.py         # Auth dependency (current_user), DB session dependency
│   ├── tests/              # Pytest suite
│   └── requirements.txt    # Python dependencies
├── public/                 # Static branding, logos, and illustration assets
├── scripts/                # Database migration scripts and administrative utilities
├── src/                    # Next.js 16 frontend only
│   ├── app/                # App Router (pages, layouts; Server Components call FastAPI)
│   │   ├── dashboard/      # Protected dashboard workspaces
│   │   ├── settings/       # Application settings hubs
│   │   └── profile/        # User profile routes
│   ├── proxy.ts            # Session interceptor & route protection (Supabase Auth cookies)
│   ├── components/         # Reusable UI components & dashboard widgets
│   ├── lib/                # Presentation helpers, formatting, API client, shared types
│   └── types/              # TypeScript types mirroring backend Pydantic schemas
├── supabase/
│   └── migrations/         # SQL migrations (unchanged; same database)
├── documents/              # Product, architecture, design, rules & migration documentation
└── package.json            # Frontend dependencies & scripts
```
