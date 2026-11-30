# Engineering Rules & Architectural Conventions

## FinSpace Codebase Standards

> **Architecture note (Phase 1 migration)**: The backend is moving to FastAPI (`backend/`, Python). All database access, business logic, and integrations belong to FastAPI; Next.js is presentation-only and communicates over HTTP/JSON. These rules apply to both codebases during the transition; the frontend rules shrink to rendering + thin mutation forwarding as each domain migrates. See [MIGRATION_PLAN.md](MIGRATION_PLAN.md).

---

### 1. Core Engineering Principles

1. **Backend-Only Data Access**: The frontend (Next.js) MUST NOT connect to Postgres or call Supabase's Postgres API for data. All reads/writes go through FastAPI. Supabase client usage in Next.js is limited to Auth session handling (cookies, signup/login flows).
2. **Security by Default**: Every database mutation and query MUST verify user ownership (`user_id` filter derived from a validated JWT). Never rely exclusively on client-side parameters. Because FastAPI connects as the `postgres` role (RLS owner bypass), the FastAPI service layer is the PRIMARY tenant-isolation boundary.
3. **Deterministic Arithmetic**: Never store floating-point currency in the database. Perform all financial math in integer minor units (cents / paisa) — in Python, use `int` exclusively; never introduce `float` or `Decimal` for stored monetary values.
4. **Atomic State Mutations**: Multi-table updates (e.g., creating a transaction and adjusting account balance, or executing a stock sale) MUST execute within a database transaction (SQLAlchemy `async with session.begin():` / `session.commit()` boundaries).
5. **Zero Client Secret Leaks**: Server secrets (`DATABASE_URL`, `CRON_SECRET`, `SUPABASE_JWT_SECRET`, `SUPABASE_SERVICE_ROLE_KEY`, `SHAREHUB_API_KEY`, `GEMINI_API_KEY`, `PLAID_SECRET`) must never be prefixed with `NEXT_PUBLIC_` or shipped to the browser. They live exclusively in backend (FastAPI) env.
6. **Strict Validation at the Boundary**: FastAPI validates every request with Pydantic v2 schemas (mirror of the former Zod schemas, same bounds e.g. `MAX_AMOUNT = 20_000_000`). The frontend may keep light Zod checks for form UX, but never as the only guard.
7. **No Breaking Placeholders**: Every feature, form, button, and navigation link must be functional, error-handled, and provide user feedback (toasts, loading spinners, optimistic UI).

---

### 2. Next.js 16 & React 19 Conventions

#### 2.1 Request Routing & Proxy Handling (`src/proxy.ts`)
- Next.js 16 utilizes `proxy.ts` (or standard middleware conventions) to intercept incoming requests.
- **Fast-Path Prefetch Optimization**:
  ```ts
  // Always allow Next.js router prefetch requests to pass through without blocking
  const isPrefetch =
    request.headers.get('next-router-prefetch') === '1' ||
    request.headers.get('purpose') === 'prefetch' ||
    request.headers.get('x-purpose') === 'prefetch';

  if (isPrefetch) {
    return NextResponse.next({ request });
  }
  ```
- **Asset Matcher Exclusions**:
  Static assets (`_next/static`, `_next/image`, `favicon.ico`, `brand/`, `illustrations/`, `images/`, and common file extensions `.svg`, `.png`, `.jpg`, etc.) MUST be excluded from middleware to prevent unnecessary execution overhead.

#### 2.2 Route Integrity & Empty Directory Prohibition
- **Rule**: Every directory created under `src/app/` representing a route MUST contain a valid `page.tsx` export.
- **Reason**: Next.js 16 type generator creates `.next/dev/types/validator.ts` referencing all directories under `src/app/`. An empty folder causes `Cannot find module .../page.js` errors, breaking `next build`.
- If a route is reserved for legal or informational pages (e.g., `/privacy`, `/terms`), a complete server component `page.tsx` must be present.

#### 2.3 Server Actions Architecture (Phase 1: thin mutation façades)
- Server Actions must declare `'use server'` at the top of the file or function scope.
- **Phase 1 role change**: Server Actions no longer contain business logic or DB access. They (1) obtain the user's Supabase access token from the session, (2) call the corresponding FastAPI endpoint, (3) call `revalidatePath('/target-route')` on success, and (4) surface structured results `{ success: boolean, error?: string }` to the caller. They exist because browsers cannot call `revalidatePath` directly; the UI may also call FastAPI directly for pure client-side mutations.
- Input parsing with Zod may remain on the frontend for instant form feedback, but FastAPI re-validates everything with Pydantic — the backend is the source of truth.

#### 2.4 Server Components Data Fetching
- RSC pages fetch from FastAPI using the shared server-side API client (`src/lib/api/`): attach the user's Supabase access token (from session cookies) as `Authorization: Bearer …`, plus `API_INTERNAL_KEY` when configured.
- Prefer fetching sibling data concurrently (`Promise.all`) and keep widget-level fetching granular so slow widgets cannot block first paint.
- React `cache()` still deduplicates repeated requests per render tree (e.g., profile/preferences fetched by layout + page).

---

### 3. Financial Math & Ledger Integrity Rules

#### 3.1 The Minor Units Mandate
- **PostgreSQL Column Type**: Store amounts as `integer` minor units (e.g., NPR 12.50 is stored as `1250` paisa; \$12.50 is stored as `1250` cents).
- **Input Transformation**:
  ```ts
  import { toMinorUnits, fromMinorUnits } from '@/lib/financial';

  // Always use Number.EPSILON to avoid floating point precision loss
  export function toMinorUnits(amount: number): number {
    if (!Number.isFinite(amount)) return 0;
    const sign = amount < 0 ? -1 : 1;
    return sign * Math.round((Math.abs(amount) + Number.EPSILON) * 100);
  }
  ```
- **Output Transformation**:
  Only convert minor units back to major units (`fromMinorUnits(cents)` or `formatMoney(cents)`) at the presentation layer.

#### 3.2 32-Bit Integer Overflow Safeguard
- PostgreSQL `integer` maximum signed value is `2,147,483,647` minor units.
- To prevent database overflow errors, enforce a hard upper limit in Zod schemas:
  ```ts
  export const MAX_AMOUNT = 20_000_000; // $20M / Rs. 20M = 2,000,000,000 minor units
  ```

#### 3.3 Double-Entry Transfer Balancing Rule
- Transfers consist of two paired transaction records linked by a common `transferGroupId`:
  1. Source Account: `amount = -abs(minorUnits)`, `type = 'transfer'`.
  2. Destination Account: `amount = abs(minorUnits)`, `type = 'transfer'`.
- Deleting or updating a transfer must atomically resolve or reverse both legs.

---

### 4. NEPSE Investment Portfolio & ShareHub API Rules

#### 4.1 Stock Holdings & Cost Basis Arithmetic
- **Quantity Units**: In NEPSE, equity shares trade exclusively in whole integer lots (1 share minimum). Store `quantity` as an `integer`.
- **Pricing Units**: Buy Price, LTP, Commission, and Realized P&L MUST be stored in minor units (`integer` paisa).
- **Weighted Average Cost (WAC) Method**:
  When a user purchases additional shares of an existing holding, recalculate the new weighted average price:
  $$\text{New WAC} = \frac{(\text{Current Qty} \times \text{Current WAC}) + (\text{New Qty} \times \text{New Buy Price})}{\text{Current Qty} + \text{New Qty}}$$
- **Partial Sells & Realized Gain/Loss**:
  When selling $S$ shares at sell price $P_{\text{sell}}$:
  $$\text{Realized P&L} = S \times (P_{\text{sell}} - \text{Current WAC}) - \text{Brokerage/Fees}$$
  The remaining shares retain the same WAC. Update holding quantity: $\text{New Qty} = \text{Current Qty} - S$.
  If $\text{New Qty} = 0$, archive or mark holding as closed.

#### 4.2 ShareHub Nepal Dual-Tier API Architecture & Caching
- **Official Commercial API vs. Public Fallback**:
  - The API service (`backend/app/services/market/sharehub_service.py`) must support both tiers.
  - If `SHAREHUB_API_KEY` is configured in environment variables, use the commercial endpoint `https://sharehubnepal.com/data/api/v1/nepse-data` with Bearer auth and token refresh.
  - If credentials are not supplied or rate-limited, fail over seamlessly to public endpoints (`/live/api/v2/nepselive/home-page-data` and `/data/api/v1/security/mini-screener`).
- **Cache Strategy & Rate-Limit Prevention**:
  - During NEPSE Trading Hours (Sun–Thu, 11:00 AM – 3:00 PM NPT): Cache live market data for **25–30 seconds**.
  - Outside Trading Hours (evenings, weekends, holidays): Cache market data for **5–10 minutes**.
  - Cache results in the FastAPI in-process TTL cache inside `backend/app/services/market/sharehub_service.py`.
- **Company Logos**:
  - Use company logo URLs from Arthakendra CDN (`https://cdn.arthakendra.com/...`).
  - Always implement an `onError` fallback to a styled ticker initials badge (e.g., `NABIL` -> `NA`).

---

### 5. Database & ORM Rules (SQLAlchemy 2.0 async — FastAPI backend)

#### 5.1 IDOR Prevention (Mandatory Ownership Verification)
- **Rule**: Every query or mutation modifying an entity MUST enforce `Transaction.user_id == current_user_id` (or verify portfolio ownership). Never rely on an entity ID alone:
  ```python
  # CORRECT:
  await session.execute(
      update(Portfolio)
      .where(Portfolio.id == portfolio_id, Portfolio.user_id == user_id)
      .values(name=name)
  )

  # FORBIDDEN (Vulnerable to IDOR):
  await session.execute(update(Portfolio).where(Portfolio.id == portfolio_id).values(name=name))
  ```
- This applies to every ORM model that carries `user_id`; child rows without `user_id` (e.g., `recurring_executions`, `watchlist_items`) are reached only through their owned parent.

#### 5.2 Supabase Connection Pooling (SQLAlchemy + asyncpg)
- Prefer the **session pooler / direct connection (port 5432)** on the pooler hostname; asyncpg supports named prepared statements there.
- If the transaction pooler (port 6543) must be used, disable statement caching: `create_async_engine(url, connect_args={"prepared_statement_cache_size": 0, "statement_cache_size": 0})`.
- Engine is created once per process (module singleton), never per request:
  ```python
  engine = create_async_engine(
      settings.database_url,
      pool_size=10, max_overflow=20,
      pool_pre_ping=True, pool_recycle=1800, pool_use_lifo=True,
  )
  ```
- `pool_pre_ping=True` is mandatory — Supabase idles out connections and stale sockets must be recycled transparently.

#### 5.3 Database Transactions for Ledger Consistency
- Operations modifying portfolio holdings and cash balances simultaneously must execute within a single SQLAlchemy transaction (`async with session.begin():`), matching the previous Drizzle `db.transaction` semantics.

#### 5.4 Row Level Security (RLS) — unchanged, with one critical caveat
- Every table keeps its existing RLS policies (`auth.uid() = user_id`). Do not remove or weaken them.
- **Caveat**: FastAPI connects as the `postgres` role, which owns the tables and bypasses RLS. RLS is therefore defense in depth; the mandatory §5.1 `user_id` filters are the primary isolation boundary in Phase 1.

#### 5.5 No Schema Drift
- Phase 1 introduces **zero** schema changes. SQLAlchemy models must map to the existing tables/columns exactly (same names, `bigint` minor-unit monetary columns, `uuid` PKs). Any future migration goes through `supabase/migrations/` only.

---

### 6. Profile Settings & Preferences Engineering Rules

#### 6.1 Dual-Write Synchronization Pattern
- User preferences must synchronize seamlessly between fast HTTP request cookies (`finspace_ui_prefs`) and permanent storage in `profiles.preferences` (PostgreSQL JSONB column).
- Cookie writes allow instant SSR theme/accent/navigation hydration without extra database round trips.
- Database writes preserve user preferences across different browsers and devices.

#### 6.2 Appearance Live Preview & Revert Rule
  - When a user modifies themes, accent colors, or navigation placement in `/settings/appearance`:
  - Changes must preview instantly in the client DOM (via CSS variables or client state).
  - Use an `isSavedRef` ref and `useEffect` unmount cleanup to revert DOM modifications back to initial state if the user navigates away without clicking "Save Changes".

#### 6.3 Avatar Storage Protection
- Never store base64 image strings in Supabase `auth.users` `user_metadata`.
- Avatars must be saved to `profiles.avatar_url` in PostgreSQL.

---

### 7. Dashboard Customization & Widget Architecture Rules

#### 7.1 Widget Config Schema Contract
Every widget on the dashboard must adhere to the `WidgetConfig` TypeScript interface:
```ts
export interface WidgetConfig {
  id: string; // Unique instance ID: e.g. `${type}-${Date.now()}`
  type: WidgetType;
  size: 'small' | 'medium' | 'large' | 'full';
  height?: number; // Optional custom pixel height
  title: string;
  settings?: {
    goalId?: string;
    portfolioId?: string;
    symbol?: string;
    metric?: string;
    chartType?: 'area' | 'bar' | 'line';
    dateRange?: '7D' | '1M' | '3M' | '6M' | '1Y' | 'ALL';
    showLegend?: boolean;
    maxItems?: number;
    content?: string;
    noteColor?: string;
    dividerStyle?: 'solid' | 'dashed' | 'gradient' | 'glow' | 'dots';
    dividerLabel?: string;
    subtitle?: string;
    targetDate?: string;
  };
}
```

#### 7.2 Drag-and-Drop State Reconciliation
- Use `@dnd-kit/core` and `@dnd-kit/sortable` with `PointerSensor` (with 8px activation distance to distinguish clicks from drags) and `KeyboardSensor`.
- On `DragEndEvent`, reorder widget array via `arrayMove()`, update local state immediately for responsive feedback, and call `saveDashboardLayout()` in the background with error toast fallback.

---

### 8. Security & Isolation Rules

#### 8.1 CSV Formula Injection (CSV DDE) Defense
- When generating CSV export files, prefix any field starting with `=`, `+`, `-`, `@`, `\t`, or `\r` with a single quote (`'`).

#### 8.2 Cron Endpoint Protection
- Scheduled API endpoints (e.g., `/api/cron/process-recurring`, `/api/cron/sync-nepse`) MUST verify the `Authorization` header against `process.env.CRON_SECRET`.

---

### 9. FastAPI & Python Backend Rules

#### 9.1 Project Layout (`backend/`)
- Routers are thin: parse (Pydantic), authorize (dependency), delegate to a service, return a response schema. No SQL in routers.
- Services own business rules and DB access; they receive an `AsyncSession` and the verified `user_id` — never the raw request.
- One router per domain under `app/routers/`, registered in `app/main.py` under the `/api/v1` prefix. Version the API from day one.

#### 9.2 Auth Dependency Pattern
- A single `get_current_user` dependency validates the Supabase JWT (signature via `SUPABASE_JWT_SECRET`/JWKS, `exp`, `aud`) and returns `{user_id, email}`. Routers MUST NOT read identity from headers, query params, or request bodies.

#### 9.3 Async Discipline
- Every route is `async def`; never call blocking libraries (use `httpx.AsyncClient`, async DB driver). Independent DB queries run concurrently with `asyncio.gather`.
- Sync-only libraries (if unavoidable) run in a threadpool via `run_in_executor` — never inline.

#### 9.4 Financial Math Port Rules
- Port `src/lib/financial.ts`, `currency.ts`, `nepse-wac.ts` semantics exactly: integer minor units, `MAX_AMOUNT = 20_000_000`, UTC month boundaries, anchor-day-preserving recurring dates, WAC + SEBON fee formulas. Every ported function carries over (or gains) unit tests in `backend/tests/`.
- Python has true big integers — the 32-bit overflow guard still exists at the DB level (`bigint` columns) and must stay enforced in Pydantic bounds.

#### 9.5 Error Handling & Observability
- Raise domain errors (`HTTPException` with precise status codes: 401 unauthenticated, 403 not-owner, 404 missing, 422 validation). Never leak SQL or internals in messages.
- Add an `X-Process-Time` response header middleware and per-endpoint timing logs — this is how we isolate Next.js vs FastAPI vs DB latency during the migration.

#### 9.6 AI Readiness (upgraded 2026-11-22 to the AI Finance & Expense Intelligence tier)
- AI services live in the dedicated package `backend/app/ai/` (`client.py`, `ocr.py`, `categorizer.py`, `anomaly.py`, `forecasting.py`, `reports.py`, `rag.py`, `chat.py`) behind the same service-layer pattern, invoked from dedicated routers (`app/routers/ai_*.py`) — never inline into finance routers.
- `app/ai/client.py` is the ONLY module that talks to a provider: one OpenAI-compatible `AsyncOpenAI` client configured from `AI_BASE_URL` / `AI_API_KEY` / `AI_MODEL` / `AI_VISION_MODEL` / `AI_EMBEDDING_MODEL`. Nothing else imports provider SDKs.
- **LLMs never do raw math.** Totals, averages, z-scores, forecasts, savings rates, and report metrics are computed in PostgreSQL or Python. LLM prompts receive exact computed figures and are forbidden from deriving new ones; chat synthesis and narratives cite only the numbers in their grounding data.
- **Structured outputs only**: every LLM response validates into a Pydantic v2 schema (strict `json_schema` → `json_object` fallback → one repair round). Malformed JSON raises `AIResponseError`, which callers convert to graceful degradation.
- Every AI query/retrieval/report strictly filters by the JWT-verified `user_id`; heavy AI work (embeddings, anomaly checks, category learning) runs in FastAPI `BackgroundTasks` after the response — the core CRUD path never waits on an LLM.

---

### 10. All-Inclusive Goal Mode Execution Checklist & Verification Protocol

When operating in autonomous `/goal` execution mode, the agent must systematically audit, test, and polish every corner of the platform:

1. **Gate 1: Build & Compilation Verification**
   - Execute `npm run build`. Confirm build completes with exit code 0.
   - Ensure all routes, including `/privacy`, `/terms`, and `/dashboard/investments/*`, compile with 0 type-check or validator errors.

2. **Gate 2: Automated Unit Test Suite**
   - Execute `npm run test`. Verify all unit tests pass (currency formatting, math precision, CSV parsing, UI preferences, Supabase middleware, and portfolio WAC calculations).

3. **Gate 3: Profile Settings Completeness Audit**
   - Verify all 9 settings sub-modules under `/profile/*` save, update client context, and persist to database or cookie.

4. **Gate 4: Customizable Dashboard Audit**
   - Verify all 25+ widget types (core + investment widgets) render without React runtime crashes.
   - Verify Widget Library Dialog, Widget Configuration Dialog, and drag-and-drop sortable events function reliably.

5. **Gate 5: NEPSE Investment Suite Audit**
   - Verify ShareHub API service layer connects and falls back gracefully to public endpoints.
   - Verify portfolio creation, buy/sell transactions, WAC calculation, live valuation, and stock detail charts.

6. **Gate 6: Design & UX Polish**
   - Verify Editorial Cinematic Luxury styling across dark and light modes.
   - Verify responsive navigation (Sidebar, Top Nav, Mobile Nav) and zero layout shifts.
   - Verify all buttons, links, empty states, and error boundaries function gracefully.
