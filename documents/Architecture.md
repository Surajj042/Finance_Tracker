# System Architecture & Technical Specifications

## FinSpace Platform Architecture

---

### 0. Phase 1 Architecture Migration (Current Objective)

FinSpace is migrating from a single Next.js full-stack app to a **decoupled two-service architecture**:

| Tier | Technology | Responsibility |
| :--- | :--- | :--- |
| **Frontend** | Next.js 16 App Router + React 19 | Rendering only: pages, layouts, widgets, UX state. No DB access, no business logic. |
| **Backend** | FastAPI (Python 3.12+) | 100% of data access, business rules, validation, transactions, external integrations. |
| **Database** | Supabase PostgreSQL | **Unchanged.** Same instance, same schema, same migrations, same Supabase Auth. |

The authoritative step-by-step migration guide lives in [MIGRATION_PLAN.md](MIGRATION_PLAN.md). The remainder of this document describes the **target (Phase 1 complete) architecture**; transitional notes are marked explicitly.

```mermaid
flowchart TB
    subgraph Client ["Client Tier (Browser)"]
        UI[React 19 Client Components]
        DND[Drag & Drop Grid @dnd-kit]
        Motion[Framer Motion Animations]
        Charts[Recharts Data Visualizations]
        Prefs[PreferencesProvider Context]
    end

    subgraph Frontend ["Presentation Tier — Next.js 16 (frontend only)"]
        Proxy["Proxy Interceptor (src/proxy.ts) — Supabase session refresh & route guards"]
        RSC[React Server Components]
        Actions["Thin Server Actions → POST to FastAPI"]
        ApiClient["lib/api/client — typed fetch wrapper for FastAPI"]
    end

    subgraph Backend ["Application Tier — FastAPI (Python)"]
        Routers["Routers (/api/v1/*) — transactions, accounts, budgets, goals, investments, exports"]
        Services["Service Layer — financial math, WAC engine, double-entry, recurring"]
        External["Integration Services — ShareHub NEPSE, Plaid, Gemini"]
        Security["Security — Supabase JWT validation, ownership enforcement, cron secret"]
        Cache["Caching — in-process TTL cache (market data), ETags"]
    end

    subgraph Storage ["Cloud Infrastructure (Supabase — unchanged)"]
        Auth["Supabase GoTrue Auth (JWT, PKCE)"]
        DB[(Supabase PostgreSQL 15+)]
        RLS["PostgreSQL Row Level Security (RLS) — defense in depth"]
    end

    subgraph ExternalFeeds ["External Market Data Feeds"]
        ShareHubCommercial["ShareHub Commercial API (api/v1/nepse-data)"]
        ShareHubPublic["ShareHub Public Live Endpoints (nepselive/home-page-data)"]
        ArthakendraCDN["Arthakendra Logo CDN (cdn.arthakendra.com)"]
    end

    UI -->|"HTML / RSC / static assets"| Proxy
    Proxy --> RSC
    RSC --> ApiClient
    Actions --> ApiClient
    UI -->|"client-side fetch (mutations, live data)"| ApiClient

    ApiClient -->|"HTTP/JSON, Bearer JWT"| Routers
    Routers --> Security
    Routers --> Services
    Services --> External
    External <--> |Bearer Auth / TTL cache| ShareHubCommercial
    External <--> |Zero-Auth Fallback| ShareHubPublic
    UI -->|"image assets"| ArthakendraCDN

    Services -->|"SQLAlchemy 2.0 async + asyncpg, pooled"| DB
    DB --- RLS
    Auth -.->|"issues JWT (access token)"| Client
    Auth -.->|"JWKS / JWT secret"| Security
```

---

### 1. Layered Architecture & Responsibilities

#### 1.1 Presentation Tier (Browser + Next.js — frontend only)
- **Framework**: Next.js 16 App Router, React 19 Client Components (`'use client'`) and Server Components (RSC).
- **Responsibilities**:
  - Render dynamic UI widgets, modals, slide-out sheets, filter bars, and investment dashboards.
  - Handle interactive drag-and-drop widget arrangement using `@dnd-kit/core` and `@dnd-kit/sortable`.
  - Client-side form interactions, toast alerts (`sonner`), theme/density toggles, `recharts` visualizations.
  - Maintain in-memory client preferences state through `PreferencesProvider` (cookie `finspace_ui_prefs` + `profiles.preferences` via backend).
  - **All data fetching goes through the FastAPI backend** — Server Components call FastAPI with the user's session JWT forwarded from cookies; client components call FastAPI directly with the access token. Direct Supabase Postgres calls from the frontend are prohibited.
  - Thin Server Actions remain only as a browser-friendly mutation façade: they forward to FastAPI, then call `revalidatePath` (Server Actions cannot be called cross-origin from a browser fetch, so they act as the revalidation bridge during Phase 1).

#### 1.2 Session & Routing Interceptor (Next.js edge/proxy)
- **Module**: `src/proxy.ts` invoking `src/utils/supabase/middleware.ts`.
- **Responsibilities** (unchanged in Phase 1):
  - Fast-path router prefetch requests without session blocking.
  - Refresh expired Supabase auth cookies via `@supabase/ssr`.
  - Protect authenticated routes (`/dashboard/*`, `/profile/*`, `/settings/*`) and redirect logged-in users away from auth pages.
  - Strip client-supplied identity headers (`x-user-id`, etc.) — identity is never trusted from the client.

#### 1.3 Application & Domain Logic Tier (FastAPI)
- **Modules**: `backend/app/routers/*`, `backend/app/services/*`, `backend/app/core/*`.
- **Responsibilities**:
  - **Routers**: thin HTTP layer per domain (transactions, accounts, categories, budgets, goals, recurring, dashboard, investments, exports, profile/preferences). Versioned under `/api/v1`.
  - **Service layer**: all business rules — double-entry transfer coordination, balance recalculation, WAC cost basis, recurring schedule advancement, budget progress computation, report aggregations.
  - **Pydantic v2 validation**: every request payload parsed and bounded (`MAX_AMOUNT = 20_000_000` minor units), mirroring the former Zod schemas.
  - **Ownership enforcement**: every query/mutation filters by the authenticated `user_id` (see §4.2) — the FastAPI service layer is the primary tenant-isolation boundary.
  - **Integration services**: ShareHub NEPSE fetch + TTL cache + public fallback, Plaid token exchange/sync, Gemini copilot.
  - **Cron endpoints**: `/api/v1/cron/process-recurring`, `/api/v1/cron/sync-nepse` protected by `CRON_SECRET` bearer header.

#### 1.4 Data Access Tier (FastAPI → Supabase Postgres)
- **Modules**: `backend/app/core/database.py`, `backend/app/models/*`.
- **Responsibilities**:
  - SQLAlchemy 2.0 async engine over **asyncpg**, connection pooling tuned for Supabase (see §7.4).
  - ORM models mirror the **existing** Drizzle/Postgres tables exactly (same names, columns, integer minor-unit semantics). No schema changes in Phase 1.
  - Aggregate/report queries executed as SQL with `text()` / `select()` — including the monthly/daily flow aggregations currently in `src/lib/data/dashboard-aggregates.ts`, which move server-side into the backend.

#### 1.5 Persistence & Security Tier (Supabase — unchanged)
- Supabase managed PostgreSQL with RLS enabled on all tables (defense in depth).
- Database triggers (`on_auth_user_created`) still seed user profiles and default categories at signup (Supabase Auth remains the identity owner in Phase 1; signup still happens through the Next.js Supabase client).
- **Important RLS note**: FastAPI connects with the privileged `postgres` role, for which RLS does not apply (table owner). Tenant isolation is therefore enforced **primarily in the FastAPI service layer** via mandatory `user_id` filters; RLS remains as a second layer for any residual Supabase-client access (auth flows).

---

### 2. Database Schema & Relational Model (unchanged)

The schema in Phase 1 is byte-for-byte identical to the current database. Entity map (core + investment suite):

```mermaid
erDiagram
    PROFILES ||--o{ ACCOUNTS : "owns"
    PROFILES ||--o{ CATEGORIES : "owns"
    PROFILES ||--o{ TRANSACTIONS : "logs"
    PROFILES ||--o{ BUDGETS : "defines"
    PROFILES ||--o{ SAVINGS_GOALS : "targets"
    PROFILES ||--o{ RECURRING_TRANSACTIONS : "schedules"
    PROFILES ||--o| DASHBOARD_LAYOUTS : "persists"
    PROFILES ||--o{ PORTFOLIOS : "manages"
    PROFILES ||--o{ WATCHLISTS : "curates"

    ACCOUNTS ||--o{ TRANSACTIONS : "contains"
    CATEGORIES ||--o{ TRANSACTIONS : "classifies"
    CATEGORIES ||--o{ BUDGETS : "limits"
    CATEGORIES ||--o{ SAVINGS_GOALS : "categorizes"
    RECURRING_TRANSACTIONS ||--o{ RECURRING_EXECUTIONS : "logs"
    PORTFOLIOS ||--o{ PORTFOLIO_HOLDINGS : "contains"
    PORTFOLIOS ||--o{ PORTFOLIO_TRANSACTIONS : "records"
    PORTFOLIOS ||--o{ PORTFOLIO_SNAPSHOTS : "tracks"
    WATCHLISTS ||--o{ WATCHLIST_ITEMS : "contains"
```

Key tables: `profiles`, `accounts`, `categories`, `transactions`, `budgets`, `savings_goals`, `recurring_transactions`, `recurring_executions`, `dashboard_layouts`, `plaid_items`, `portfolios`, `portfolio_holdings`, `portfolio_transactions`, `portfolio_snapshots`, `watchlists`, `watchlist_items`. Monetary columns are `bigint` integer minor units; share quantities are `integer`.

---

### 3. Authentication Architecture (Phase 1)

```
Browser ──(email/OAuth login)──▶ Supabase Auth (GoTrue)  ──issues JWT + cookies──▶ Browser
Browser/Next.js ──(Authorization: Bearer <access_token>)──▶ FastAPI
FastAPI: verify JWT signature (JWKS or SUPABASE_JWT_SECRET HS256), check exp, extract sub/email
FastAPI: user_id = claims["sub"] → scope every DB operation
```

- Signup/login/password reset stay on Supabase Auth via the existing Next.js flows (`/login`, `/signup`, `/forgot-password`, `/update-password`, `/auth/callback`) — zero change to identity behavior.
- The Next.js proxy refreshes sessions and protects pages exactly as today.
- FastAPI **never** trusts decoded payloads: it validates signature + expiry on every request and derives `user_id` solely from verified claims.
- Protected-route pattern: a `get_current_user` FastAPI dependency; routers declare `Depends(get_current_user)` (enforced globally via router-level dependency).

---

### 4. Security & Isolation

#### 4.1 Row Level Security (RLS) — unchanged, defense in depth
All tables keep their existing policies (`auth.uid() = user_id`, plus the composite policies for `recurring_executions` and `watchlist_items`). See §6 (formerly §4) table below.

#### 4.2 Application-Layer Ownership Enforcement (primary boundary)
Because FastAPI connects as the `postgres` role (RLS owner bypass), **every** backend query and mutation MUST filter by the authenticated user:

```python
# CORRECT — ownership scoped
stmt = select(Transaction).where(
    Transaction.id == txn_id,
    Transaction.user_id == current_user_id,
)

# FORBIDDEN — IDOR vulnerability
stmt = select(Transaction).where(Transaction.id == txn_id)
```

#### 4.3 Other Security Rules
- Server secrets (`DATABASE_URL`, `SUPABASE_JWT_SECRET`, `CRON_SECRET`, `PLAID_SECRET`, `GEMINI_API_KEY`, `SHAREHUB_API_KEY`) live only in backend env; nothing secret is ever sent to the browser.
- CSV exports neutralize formula injection (`=`, `+`, `-`, `@`, `\t`, `\r` prefixed with `'`).
- Cron endpoints verify the `Authorization: Bearer CRON_SECRET` header.
- CORS restricted to the frontend origin(s) via `CORS_ORIGINS`; credentials mode enabled so cookie-bearing requests work when needed.

---

### 5. Row Level Security (RLS) Policies (unchanged)

| Table | Permitted Operations | RLS Rule Specification |
| :--- | :--- | :--- |
| `profiles` | SELECT, UPDATE | `auth.uid() = id` |
| `accounts` | SELECT, INSERT, UPDATE, DELETE | `auth.uid() = user_id` |
| `categories` | SELECT, INSERT, UPDATE, DELETE | `auth.uid() = user_id` |
| `transactions` | SELECT, INSERT, UPDATE, DELETE | `auth.uid() = user_id` |
| `budgets` | SELECT, INSERT, UPDATE, DELETE | `auth.uid() = user_id` |
| `savings_goals` | SELECT, INSERT, UPDATE, DELETE | `auth.uid() = user_id` |
| `recurring_transactions` | SELECT, INSERT, UPDATE, DELETE | `auth.uid() = user_id` |
| `dashboard_layouts` | SELECT, INSERT, UPDATE, DELETE | `auth.uid() = user_id` |
| `recurring_executions` | SELECT, INSERT, UPDATE, DELETE | `EXISTS (… recurring_transactions.user_id = auth.uid())` |
| `portfolios` / `portfolio_holdings` / `portfolio_transactions` / `portfolio_snapshots` | CRUD | `auth.uid() = user_id` |
| `watchlists` | CRUD | `auth.uid() = user_id` |
| `watchlist_items` | CRUD | `EXISTS (… watchlists.user_id = auth.uid())` |

---

### 6. API Surface (FastAPI, versioned `/api/v1`)

The FastAPI backend replaces the Next.js Route Handlers and the data-fetch portions of Server Actions. Endpoint inventory by domain:

| Domain | Representative Endpoints (all require Bearer JWT unless noted) | Notes |
| :--- | :--- | :--- |
| **Auth** | `POST /api/v1/auth/verify` | Validates a Supabase access token; returns profile. Signup/login stay on Supabase. |
| **Accounts** | `GET/POST /api/v1/accounts`, `PATCH/DELETE /api/v1/accounts/{id}` | Balance recalcs in service layer. |
| **Categories** | `GET/POST /api/v1/categories`, `DELETE /api/v1/categories/{id}` | Safe-delete guards. |
| **Transactions** | `GET /api/v1/transactions` (filter/paginate), `POST /api/v1/transactions`, `PATCH/DELETE /{id}`, `POST /api/v1/transactions/transfer`, `POST /api/v1/transactions/import` | Double-entry transfer legs atomic in one DB transaction. |
| **Budgets** | `GET/POST/DELETE /api/v1/budgets`, `GET /api/v1/budgets/progress` | UTC month-aligned spent computation. |
| **Goals** | `GET/POST/PATCH/DELETE /api/v1/goals`, `POST /api/v1/goals/{id}/contribute` | Auto status transitions. |
| **Recurring** | `GET/POST/PATCH/DELETE /api/v1/recurring` | Cron executes separately. |
| **Dashboard** | `GET /api/v1/dashboard/summary`, `GET /api/v1/dashboard/aggregates`, `GET/PUT /api/v1/dashboard/layout` | SQL-side aggregates; layout JSON persisted in `dashboard_layouts`. |
| **Reports** | `GET /api/v1/reports/overview`, `/reports/cash-flow`, `/reports/net-worth`, `/reports/categories` | 12-month trailing analytics. |
| **Investments** | `GET /api/v1/investments/market` (proxied ShareHub), `GET/POST /api/v1/portfolios`, `POST /api/v1/portfolios/{id}/buy`, `/sell`, `GET /api/v1/stocks/{symbol}`, watchlists & IPO endpoints | WAC + SEBON fees in service layer. |
| **Profile & Settings** | `GET/PATCH /api/v1/profile`, `PATCH /api/v1/profile/preferences` | Dual-write: cookie (frontend) + `profiles.preferences` (backend). |
| **Exports** | `GET /api/v1/export/transactions` (CSV), `GET /api/v1/export/archive` (JSON) | Formula-injection sanitized. |
| **Integrations** | `POST /api/v1/plaid/link-token`, `/plaid/exchange-token`, `/plaid/sync`; `POST /api/v1/ai/copilot` | Move to backend with the same behavior. |
| **Cron** | `POST /api/v1/cron/process-recurring`, `/api/v1/cron/sync-nepse` | Bearer `CRON_SECRET`, not user JWT. |
| **Health** | `GET /healthz` | Unauthenticated liveness/readiness (DB ping). |

---

### 7. Performance & Scalability Design

1. **Separation isolates the bottleneck**: Page render (Next.js) is now independent of data latency (FastAPI/DB). Slow navigation caused by serial RSC data fetches can be measured and tuned independently (per-endpoint timings, `X-Process-Time` header from FastAPI middleware).
2. **Connection pooling (backend)**: SQLAlchemy async engine over asyncpg, `pool_size` ~10 / `max_overflow` ~20, `pool_pre_ping=True`, `pool_recycle=1800`. Prefer the Supabase **session pooler (port 5432)**; if the transaction pooler (6543) is used, set `prepared_statement_cache_size=0` (PgBouncer transaction mode does not reliably support named prepared statements).
3. **Async everywhere**: every FastAPI route is `async def` and every DB call awaited; independent queries run concurrently (`asyncio.gather`) replacing serial `await` chains in RSC pages.
4. **SQL-side aggregation**: monthly/daily flows, net worth, budget progress, and category rankings are computed in SQL (`GROUP BY`, window functions) rather than shipping rows to application code.
5. **N+1 avoidance**: joined loads / `selectinload` for transaction→account/category, portfolio→holdings; batch operations for import flows.
6. **Caching**: per-user short-TTL cache (in-process or Redis later) for hot read endpoints (categories, accounts, layout); ShareHub market data retains the 25–30s trading-hours / 5–10 min closed cache; HTTP ETags on immutable-ish responses (exports).
7. **Frontend caching**: Next.js Router Cache `staleTimes` retained; widget-level data fetched from FastAPI with `unstable_cache`/`revalidateTag`-style invalidation driven by backend mutations (Phase 1: revalidate after mutation calls).
8. **Payload discipline**: paginated transactions (limit/offset or keyset), field projection on list endpoints, no over-fetching of JSONB preferences.

---

### 7b. Latency Model & Optimization Levers (measured 2026-11-22)

Supabase Postgres sits in `ap-northeast-1` at ~150-170ms RTT; SQL execution is <1ms on every hot query and all indexes (migrations 0011/0012) are live. Latency therefore scales with **round-trip count per request**, and the backend enforces:

1. Session pooler `:5432` (prepared statements = 1 RTT/query); `:6543` doubles per-query latency.
2. `pool_pre_ping=False` (+450ms/request measured); stale sockets handled by GET retry middleware + 60s connection keeper.
3. Pool `size=11, overflow=3` — under the Supavisor session-mode client cap of 15 per project.
4. `read_parallel` fans independent read queries out over autocommit sessions (wall = max, not sum); GET endpoints use `get_read_db` (autocommit, no BEGIN/COMMIT framing).
5. Dashboard payload cached 60s per user with invalidation on every mutation that can affect it (ledger, accounts, categories, goals, layout, holdings, cron, plaid).

Endpoint medians before → after: dashboard 3,712ms → 11-21ms cached; transactions 1,235 → 170ms; budgets 1,549 → 174ms; reports 1,839 → 175-370ms; profile 1,228 → 170ms. See README §Performance Architecture for the full model and the local-Postgres isolation test.

---

### 7c. AI Finance & Expense Intelligence Tier (migration 0015, 2026-11-22)

The AI layer is a dedicated backend package — `backend/app/ai/` — behind the same service-layer pattern (§9.6 of rules.md), with thin routers in `app/routers/ai_*.py`, all under `/api/v1/ai/*`.

```mermaid
flowchart LR
    subgraph Frontend
        Scan["Scan Bill dialog"]
        AutoCat["Auto-Categorize"]
        Alerts["Anomaly alerts card"]
        ForecastUI["Forecast section"]
        ReportsUI["AI Reports section"]
        ChatUI["AI Assistant chat"]
    end
    subgraph BackendAI["backend/app/ai/"]
        Client["client.py — provider-agnostic AsyncOpenAI (AI_BASE_URL/AI_API_KEY/AI_MODEL/AI_VISION_MODEL/AI_EMBEDDING_MODEL)"]
        Ocr["ocr.py"]
        Cat["categorizer.py"]
        Anom["anomaly.py"]
        Forecast["forecasting.py"]
        Rep["reports.py"]
        Rag["rag.py"]
        ChatS["chat.py"]
    end
    LLM[(Any OpenAI-compatible LLM)]
    PG[(Supabase Postgres + pgvector)]
    Hooks["BackgroundTasks on POST /transactions"]

    Scan --> Ocr --> Client --> LLM
    AutoCat --> Cat --> Client
    ChatUI --> ChatS --> Client
    ReportsUI --> Rep --> Client
    ForecastUI --> Forecast
    Alerts --> Anom
    Hooks --> Cat & Anom & Rag
    Cat & Rag --> PG
    Anom & Rep & Forecast --> PG
    Rag -->|"vector(1536) + HNSW"| PG
```

**Design invariants** (binding — see also rules.md §9.6 and README §AI architecture invariants):

1. **LLMs never do math** — quantitative engines are pure Python/SQL: `anomaly.py` (leave-one-out z-scores, IQR fences, frequency spikes, duplicate charges), `forecasting.py` (least-squares trend + weighted moving average + pace), `reports.py` (`_period_metrics` via SQL), `chat.py` (`run_sql_path` aggregates). LLM outputs are always validated into Pydantic v2 schemas (`app/schemas/ai.py`) with a strict-json_schema → json_object → repair pipeline in `client.py`.
2. **Provider-agnostic**: switching AI providers is an env change (`AI_BASE_URL`), not a code change. `ai_enabled()` gates every AI call; all features degrade to deterministic fallbacks (keyword rules, template narratives, deterministic chat answers, 503 for OCR).
3. **User isolation**: every AI query filters by the JWT-verified `user_id`; `transaction_embeddings` searches add `WHERE e.user_id = :user_id` even though the HNSW index spans users.
4. **Off the hot path**: transaction create/update runs three post-response background tasks (categorize-learn/auto-fill, anomaly checks, embedding refresh) — the response itself is unchanged (§7b medians re-verified 2026-11-22 after the AI layer landed).
5. **Persistence**: generated reports, anomaly flags, chat sessions/messages, and merchant→category corrections are stored (`ai_reports`, `ai_anomalies`, `ai_chat_*`, `ai_category_corrections`, `transaction_embeddings` — migration `0015_ai_intelligence.sql`) so re-reading never re-pays LLM cost and accuracy compounds.

New API surface: `POST /ai/categorize` (+`/bulk`, `/correction`), `POST /ai/scan-receipt`, `GET /ai/anomalies` (+`/scan`, `PATCH /{id}/dismiss`), `GET /ai/forecast`, `POST /ai/reports/generate`, `GET /ai/reports[/{id}[/export]]`, `POST /ai/chat`, `GET /ai/chat/sessions[/{id}]`, `POST /ai/embeddings/backfill`. Testing checklist with curl payloads: [AI_TESTING_CHECKLIST.md](AI_TESTING_CHECKLIST.md).

### 8. Development & Deployment Topology

- **Local**: Next.js on :3000, FastAPI (uvicorn --reload) on :8000; CORS set to `http://localhost:3000`.
- **Production (Phase 1 target)**: Next.js on Vercel (as today); FastAPI deployed as a container/service (Fly.io, Railway, Render, or a VPS behind Caddy/Nginx) with a persistent process — required for connection pooling and in-process market-data cache. `vercel.json` cron entries are repointed to the FastAPI cron endpoints.
