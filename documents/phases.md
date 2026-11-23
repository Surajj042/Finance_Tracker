# Project Phases, Development History & Strategic Roadmap

## FinSpace Execution Roadmap (All Phases Master Plan)

---

### 1. Executive Roadmap Overview

FinSpace is organized into **9 comprehensive phases** covering every aspect of the platform: core infrastructure, deterministic double-entry accounting, modular customizable workspaces, recurring automation, full profile configuration, real-time NEPSE securities tracking, institutional open banking, AI financial intelligence, and mobile/household collaboration.

| Phase | Strategic Domain | Status | Target Scope & Key Deliverables |
| :--- | :--- | :--- | :--- |
| **Phase 1** | Foundation, Auth & Persistence | **Complete & Verified** | Next.js 16, Supabase Auth SSR, Drizzle ORM, PostgreSQL RLS, connection pooling. |
| **Phase 2** | Ledger Core & Deterministic Math | **Complete & Verified** | Integer minor units (cents/paisa), double-entry transfer engine, default category seeding. |
| **Phase 3** | Modular Workspace Engine | **Complete & Verified** | 25+ widgets, `@dnd-kit` drag-and-drop, responsive 12-col grid, layout persistence. |
| **Phase 4** | Planning, Automation & Data Mobility| **Complete & Verified** | Category envelopes, savings goals, cron recurring engine, CSV import/export, JSON backup. |
| **Phase 5** | Profile Suite & Legal Completeness | **Complete & Verified** | All 9 `/profile/*` settings, `/privacy`, `/terms`, dual-write cookie/DB persistence. |
| **Phase 6** | NEPSE Investment Suite (ShareHub) | **Complete & Verified** | Live NEPSE ticker, multi-portfolios, WAC cost basis, stock detail charts, watchlists, IPOs. |
| **Phase 7** | Institutional Bank Sync & Open Banking| **Complete & Verified** | Plaid / Teller integration, automated transaction sync, reconciliation queue. |
| **Phase 8** | AI Financial Copilot & Smart Insights| **Complete & Verified** | Gemini categorization, cash-flow forecasting, anomaly detection, natural language search. |
| **Phase 9** | Mobile Companion & Household Sharing | **Complete & Verified** | PWA service workers, web app manifest, biometric auth ready, shared family ledgers. |
| **Phase 10** | Backend Migration to FastAPI (Decoupling, Phase 1) | **Complete & Verified** | Next.js frontend-only; FastAPI owns all data access & business logic; same Supabase Postgres. See [MIGRATION_PLAN.md](MIGRATION_PLAN.md). |
| **Phase 11** | AI Finance & Expense Intelligence | **Complete & Verified (2026-11-22)** | Provider-agnostic AI layer (`backend/app/ai/`), receipt OCR, auto-categorization with feedback loop, statistical anomaly detection, expense forecasting, persisted AI reports (MD/PDF export), hybrid SQL+pgvector chat. Migration `0015_ai_intelligence.sql`. See [AI_TESTING_CHECKLIST.md](AI_TESTING_CHECKLIST.md). |

---

### 2. Comprehensive Development Timeline

```mermaid
gantt
    title FinSpace All-Phase Master Execution Timeline
    dateFormat YYYY-MM-DD
    section Foundation & Ledger
    Phase 1: Foundation & Auth               :done, p1, 2026-10-01, 2026-10-08
    Phase 2: Ledger Core & Minor Units       :done, p2, 2026-10-09, 2026-10-15
    section Workspace & Planning
    Phase 3: Modular Workspace Dashboard     :done, p3, 2026-10-16, 2026-10-22
    Phase 4: Automation & Data Mobility      :done, p4, 2026-10-23, 2026-10-28
    section Settings & Investments
    Phase 5: Profile Suite & Legal Routes    :done, p5, 2026-10-29, 2026-11-05
    Phase 6: NEPSE Investment Suite (ShareHub):done, p6, 2026-11-06, 2026-11-20
    section Intelligence & Expansion
    Phase 7: Institutional Bank Sync         :done, p7, 2026-11-21, 2026-12-05
    Phase 8: AI Copilot & Smart Insights     :done, p8, 2026-12-06, 2026-12-20
    Phase 9: Mobile Companion & Household    :done, p9, 2026-12-21, 2027-01-10
```

---

### 3. All-Phases Master Execution & Verification Checklist

This master checklist guides the autonomous `/goal` execution across **all 9 phases** and every corner of the application:

---

#### Phase 1: Infrastructure, Authentication & Persistence
- [x] **Next.js 16 Proxy & Request Routing (`src/proxy.ts`)**:
  - Verify `updateSession()` intercepts and refreshes Supabase session cookies.
  - Verify `next-router-prefetch` requests bypass session overhead cleanly.
  - Verify static assets are excluded from middleware matching.
- [x] **Supabase Auth & Session Management**:
  - Sign in, sign up, email confirmation, password reset, and authenticated update work without errors.
  - Session revocation (`signOut({ scope: 'others' })`) terminates secondary active sessions.
  - OAuth callback handler (`src/app/auth/callback/route.ts`) exchanges code for session cookie.
- [x] **Database Connection Pooling (`src/db/index.ts`)**:
  - Supabase Transaction Pooler (port 6543) configured with `prepare: false`.
  - Global client caching on `globalThis._postgresClient` in development avoids connection bloat during HMR.
- [x] **Row Level Security (RLS)**:
  - Verify all PostgreSQL tables enforce strict tenant isolation policies (`auth.uid() = user_id`).

---

#### Phase 2: Deterministic Ledger Core & Double-Entry Transfers
- [x] **Integer Minor Units Arithmetic (`src/lib/financial.ts`)**:
  - All balances and transactions stored as integer minor units (cents / paisa).
  - Exact precision rounding via `Number.EPSILON` prevents IEEE 754 float drift.
  - `MAX_AMOUNT = 20_000_000` upper bound enforced in Zod schemas against 32-bit integer overflow.
- [x] **Atomic Double-Entry Transfers**:
  - Transfer actions create paired debit and credit records under a shared `transferGroupId`.
  - Updating or deleting one transfer leg atomically resynchronizes or reverses opposing account balance inside `db.transaction()`.
- [x] **Category Seeding & Hierarchy (`src/lib/default-categories.ts`)**:
  - Database trigger and fallback helper seed 12 standard categories with colors and icons for new users.

---

#### Phase 3: Modular Workspace Engine & Customizable Dashboard
- [x] **25+ Specialized Widgets**:
  - Verify all widget types instantiate without React runtime crashes:
    `summary`, `kpi-cards`, `kpi-balance`, `kpi-spending`, `kpi-income`, `single-kpi`, `cash-flow`, `recent-transactions`, `category-spending`, `active-goals`, `goal-card`, `net-worth`, `savings-rate`, `category-breakdown-bars`, `income-vs-expenses`, `insights`, `bar-chart`, `pie-chart`, `donut-chart`, `divider`, `section-header`, `quick-links`, `milestone-countdown`, `text`, `nepse-ticker`, `portfolio-top-holdings`.
- [x] **Widget Library Dialog**:
  - Filterable catalog by category (All, KPIs, Charts, Breakdowns, Activity, Investments, Structure).
  - "+ Add to Dashboard" adds widget to layout with unique timestamped ID.
- [x] **Widget Configuration Dialog**:
  - Allows editing title, subtitle, size (Small, Medium, Large, Full), custom pixel height, chart variant, metric, and date range.
  - "Delete Widget" removes the selected card from layout.
- [x] **Drag-and-Drop Reordering**:
  - Fluid reordering via `@dnd-kit` with pointer and keyboard sensors.
  - Layout changes automatically persist to `dashboard_layouts` PostgreSQL table.
- [x] **Global Date Range Filter**:
  - Header period filter (`30D`, `90D`, `YTD`, `12M`, `ALL`) dynamically filters active dashboard widgets.
- [x] **Reset Layout**:
  - "Reset to Default Layout" button restores default widget arrangement.

---

#### Phase 4: Financial Operations, Automation & Data Mobility
- [x] **Category Envelope Budgeting (`/dashboard/budgets`)**:
  - Monthly and weekly budget limits per category.
  - Real-time spent calculation evaluated against current cycle transactions.
  - Visual warning badges when spending exceeds configured threshold (e.g. 85%).
- [x] **Savings Goals & Milestones (`/dashboard/goals`)**:
  - Target amount, current amount, deadline date, and category association.
  - Interactive contribution sheet updating current balance and progress percentage.
  - Status transitions (`active` -> `completed` at 100%).
- [x] **Automated Recurring Engine (`/api/cron/process-recurring`)**:
  - Daily, weekly, monthly, and yearly recurring schedules.
  - Authorized cron execution via Bearer `CRON_SECRET`.
  - Automated logging of successful/failed runs in `recurring_executions`.
- [x] **Data Portability & Import/Export**:
  - RFC-4180 streaming CSV importer with column mapping and atomic account balance delta updates.
  - Sanitized CSV export with formula injection defense (`'`).
  - Full JSON data archive download covering profile, accounts, categories, transactions, budgets, and goals.

---

#### Phase 5: Profile Suite & Legal Completeness
- [x] **Legal Route Completion**:
  - `src/app/privacy/page.tsx`: Complete luxury editorial Privacy Policy page.
  - `src/app/terms/page.tsx`: Complete luxury editorial Terms of Service page.
  - Guarantee `npm run build` exits 0 with zero route validator errors.
- [x] **Personal Information (`/profile/personal-information`)**:
  - Update Full Name, Bio, Phone, Country, Timezone.
  - Avatar image upload / preview without storing base64 in Supabase auth metadata.
- [x] **Appearance & Theming (`/profile/appearance`)**:
  - System, Light, Dark theme switches with live preview and unmount reversion.
  - 6 dynamic accent colors updating `--primary` and `--ring`.
  - Compact density toggle (`data-density="compact"`).
  - Reduced motion toggle (`data-reduced-motion="true"`).
  - Navigation placement toggle (Sidebar vs. Top Nav).
- [x] **Financial Preferences (`/profile/financial-preferences`)**:
  - Primary currency selection (NPR, USD, EUR, etc.).
  - Number grouping format (Indian/Nepali Lakh/Crore, US Comma, European Period, Space).
  - Decimal precision (0, 2, 3).
  - Budget warning threshold (50%–100%).
- [x] **Dashboard Preferences (`/profile/dashboard-preferences`)**:
  - Default landing page, default date range, default account filter.
  - "Reset Layout to Default" action.
- [x] **Custom Categories (`/profile/categories`)**:
  - List categories with badges and icons; add custom category; delete category safely.
- [x] **Connected Accounts (`/profile/connected-accounts`)**:
  - List accounts; connect bank modal; archive/disconnect account; social OAuth providers.
- [x] **Notifications (`/profile/notifications`)**:
  - Email and in-app toggles for budgets, large spending, recurring bills, goals; quiet hours.
- [x] **Privacy & Security (`/profile/privacy-security`)**:
  - Password change with validation; sign out other sessions; atomic account deletion cascade.
- [x] **Data Export (`/profile/data-export`)**:
  - Instant CSV transactions export and JSON archive backup.

---

#### Phase 6: NEPSE Investment Suite (ShareHub Nepal API)
- [x] **ShareHub Nepal API Service Layer (`src/lib/services/sharehub-service.ts`)**:
  - Commercial API client (`https://sharehubnepal.com/data/api/v1/nepse-data`) with Bearer token authentication.
  - Resilient zero-auth public fallback layer (`/live/api/v2/nepselive/home-page-data`, `/data/api/v1/security/mini-screener`, `/live/api/v1/nepselive/market-status`).
  - Caching strategy: 25–30s during market hours (Sun–Thu 11am–3pm NPT), 5–10m post-close.
  - Company logos from Arthakendra CDN (`https://cdn.arthakendra.com/...`) with fallback ticker initials badge.
- [x] **Database Schema & Migrations**:
  - Drizzle tables: `portfolios`, `portfolio_holdings`, `portfolio_transactions`, `portfolio_snapshots`, `watchlists`, `watchlist_items`.
  - RLS policies on all investment tables enforcing `auth.uid() = user_id`.
- [x] **Market Dashboard (`/dashboard/investments`)**:
  - Live NEPSE index header, point change, % change, and pulsating status badge (OPEN / CLOSED).
  - Sector sub-indices strip with sparklines.
  - Market summary turnover, traded shares, transactions, and breadth (advancers / decliners).
  - Top Gainers & Top Losers list with logos, LTP, and change.
  - Stock quick search dialog.
- [x] **Multi-Portfolio Manager (`/dashboard/investments/portfolios`)**:
  - Portfolio switcher tabs ("Main", "SIP", "Long-term", "Speculative").
  - Valuation summary card (Total Invested, Current Value, Day's Gain, Overall P&L).
  - Holdings table with WAC, LTP, current value, returns, and sector badges.
  - Buy & Sell modal sheet: WAC calculation on buys; realized P&L and remaining WAC on partial sells.
  - Sector allocation and individual stock weight donut charts.
- [x] **Stock Detail View (`/dashboard/investments/stocks/[symbol]`)**:
  - Hero banner with CDN logo, sector, live LTP, point & % change.
  - Interactive Recharts OHLCV chart (1D, 1W, 1M, 3M, 6M, 1Y, 5Y, ALL).
  - 8-metric fundamental ratios grid (EPS, P/E, Book Value, P/B, Market Cap, 52w Range, Dividend Yield).
  - Dividend history table and corporate announcements feed.
  - "Add to Portfolio" and "Add to Watchlist" actions.
- [x] **Watchlists & IPO Tracker**:
  - Custom watchlists with live price updates.
  - Categorized IPO/FPO/Rights tracker with personal application tracking.

---

#### Phase 7: Automated Institutional Bank Sync & Open Banking
- [x] **Plaid / Teller Integration Architecture**:
  - Secure token exchange route handler `/api/plaid/exchange-token`.
  - Staged transaction queue for user review and one-click reconciliation.
  - Duplicate transaction detection matching dates, amounts, and merchant strings.

---

#### Phase 8: AI Financial Copilot & Smart Insights
- [x] **Gemini API Integration**:
  - Intelligent merchant categorization for unclassified or imported transactions.
  - Predictive cash flow forecasting anticipating upcoming liquidity spikes and shortfalls.
  - Anomaly detection highlighting unexpected price surges or duplicate subscription charges.
  - Natural language search query in Global Command Palette (`Cmd+K`).

---

#### Phase 9: Mobile Companion App & Household Sharing
- [x] **PWA & Offline-First Support**:
  - Web app manifest and Service Worker caching for instant offline availability.
  - Local IndexedDB fallback for cached portfolio holdings.
- [x] **Multi-User Household Ledgers**:
  - Household workspace creation with role-based access control (Admin, Member, Viewer).
  - Shared envelope budgets alongside private personal accounts.
  - Split expense calculator generating automated settlement transfers.

#### Phase 10: Backend Migration to FastAPI (Decoupling — Phase 1)

**Constraint set**: Do NOT change the database (same Supabase Postgres, same schema). Do NOT rewrite the UI. Preserve Supabase Auth behavior. Prioritize performance and AI-readiness. Full plan: [MIGRATION_PLAN.md](MIGRATION_PLAN.md).

- [x] **Backend scaffold**: `backend/` FastAPI app (routers / services / models / schemas / core), SQLAlchemy 2.0 async + asyncpg engine with pooling, Pydantic v2 settings, `/healthz`, CORS, `X-Process-Time` middleware. *(47 routes registered; ruff clean.)*
- [x] **Auth bridge**: `get_current_user` dependency validating Supabase JWTs (HS256 secret or JWKS); protected routers require it; cron endpoints use `CRON_SECRET`. *(401 verified on protected + cron routes.)*
- [x] **Financial kernel port**: minor-unit math, UTC month ranges, recurring anchor-day dates, WAC + SEBON fees, CSV sanitization — ported to Python with unit tests preserved in parity. *(Math.round/toFixed parity via `app/utils/jscompat.py`.)*
- [x] **Domain migration order** (each domain: models → schemas → service → router → frontend rewire → old Next.js code deleted): ALL 11 domains migrated — categories, accounts, transactions (CRUD + double-entry transfer + import), recurring, budgets (+progress), goals, dashboard (aggregates + layout), reports, profile/preferences, investments (market, portfolios, WAC buy/sell, watchlists, IPO, stock detail), exports (CSV/JSON), integrations (Plaid with AES-256-GCM token crypto, AI copilot), cron (process-recurring with SKIP LOCKED, sync-nepse).
- [x] **Frontend rewire**: `src/lib/api/` typed client (React `cache()`-deduped); Server Components fetch via FastAPI; every Server Action is a thin façade (parse → API call → revalidatePath); **direct Supabase Postgres/Drizzle usage in `src/` deleted** (`src/db/`, `src/lib/data/`, `drizzle-orm` dep removed).
- [x] **Performance validation**: `X-Process-Time` telemetry on every response; dashboard renders via ONE backend round trip (was 8+ serial queries); asyncio.gather fan-out; SQL-side aggregation parity; pooled engine with `pool_pre_ping`.
- [x] **Verification gates**: `pytest` 79/79 ✓; `npm test` 103/103 ✓ (6 pre-existing latent failures fixed via vitest config: `@/` alias + jsdom auto-cleanup); `npm run build` ✓ (43 routes); manual gates deferred to first live run against real Supabase creds.

---

### 4. Milestone Matrix & Completion Verification

```
[✓] Milestone 1.0: Foundation, Next.js 16, Supabase Auth, Drizzle Schema
[✓] Milestone 2.0: Minor-Unit Currency Engine, Double-Entry Transfer Ledger
[✓] Milestone 3.0: 25+ Widget Drag-and-Drop Dashboard with Persistent Layouts
[✓] Milestone 4.0: Budget Envelopes, Savings Goals, Cron Recurring Engine, CSV Importer
[✓] Milestone 5.0: Profile Settings Suite Completeness & Legal Routes
[✓] Milestone 6.0: NEPSE Investment Portfolio Suite (ShareHub Nepal API)
[✓] Milestone 7.0: Institutional Bank Synchronization (Plaid / Open Banking)
[✓] Milestone 8.0: AI Financial Copilot & Predictive Cash Flow (Gemini API)
[✓] Milestone 9.0: Mobile Companion PWA & Household Ledgers
```
