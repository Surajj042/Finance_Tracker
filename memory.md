# Institutional Memory & Architectural Context

## FinSpace Knowledge Base

---

### 1. Project Identity & Overview

- **Project Name**: FinSpace
- **Repository Slug**: `finance-app` (Finance Tracker)
- **Product Definition**: An editorial-grade, personal wealth, budgeting, and financial ledger platform designed with high aesthetic standards ("Editorial Cinematic Luxury"), institutional-grade financial mechanics, and real-time **Nepal Stock Exchange (NEPSE)** investment intelligence powered by ShareHub Nepal data feeds.
- **Repository Path**: `/home/surajj/Documents/Projects/Finance Tracker`
- **Current Production Version**: `0.1.0`

---

### 2. Technology Stack & Dependency Matrix

| Layer / Concern | Technology | Version | Purpose & Strategic Rationale |
| :--- | :--- | :--- | :--- |
| **Framework** | Next.js | `16.4.3` | App Router, Server Actions, Turbopack, and `src/proxy.ts` routing interceptors. |
| **Runtime UI** | React | `19.3.0` | React 19 Server Components, `cache()` request deduplication, and modern hooks. |
| **Styling & Design** | Tailwind CSS | `^4.0.0` | CSS-first configuration via `@import "tailwindcss";`, `@theme inline`, and dynamic custom properties. |
| **Database & ORM** | Drizzle ORM | `^0.45.4` | TypeScript-first ORM with relations, schema migrations, and type inference. |
| **Database Driver** | postgres (Postgres.js) | `^3.4.9` | Lightweight, fast PostgreSQL client configured for Supabase Transaction Pooler (`prepare: false`). |
| **Authentication & BaaS** | Supabase SSR / JS | `@supabase/ssr ^0.12.7`, `@supabase/supabase-js ^2.117.3` | Cookie-based session validation, PKCE flow, and PostgreSQL Row Level Security. |
| **Market Data Feeds** | ShareHub Nepal API | Hybrid Dual-Tier | Official Commercial NEPSE Data API + zero-auth Public Live fallback layer. |
| **Asset CDN** | Arthakendra CDN | `cdn.arthakendra.com` | Official logos for NEPSE listed companies. |
| **AI Intelligence** | Google Gemini API | `@google/genai` | Intelligent transaction categorization, predictive cash flow, and command search. |
| **Component Primitives** | Base UI / Shadcn UI | `@base-ui/react ^1.8.0`, `shadcn ^4.21.4` | Unstyled, accessible UI primitives styled with Tailwind CSS. |
| **Drag & Drop** | @dnd-kit | `@dnd-kit/core ^6.3.1`, `@dnd-kit/sortable ^10.0.0` | Pointer & keyboard accessible layout grid for dashboard widgets. |
| **Data Visualization** | Recharts | `^3.10.1` | Declarative SVG charting for cash flow, trend lines, and stock OHLCV charts. |
| **Animation** | Framer Motion | `^14.0.0` | Smooth UI transitions, modals, and landing page interactive reveals. |
| **Validation** | Zod | `^4.6.5` | Type-safe schema validation for form submissions, CSV imports, and API payloads. |
| **Notifications** | Sonner | `^2.0.8` | Elegant, non-blocking toast notifications. |
| **Testing** | Vitest | `^5.0.3` | Fast Vite-native unit testing runner with jsdom support. |

---

### 3. Architectural Decision Records (ADRs) & Bug Fix History

#### ADR-001: Monetary Representation via Integer Minor Units (Cents / Paisa)
- **Context**: Floating-point arithmetic produces precision drift (`0.1 + 0.2 = 0.30000000000000004`), which corrupts ledger balances.
- **Decision**: All balances and transaction amounts in PostgreSQL are stored as signed integers representing minor units (`toMinorUnits` and `fromMinorUnits` with `Number.EPSILON`). Enforced `MAX_AMOUNT = 20_000_000` to prevent 32-bit signed integer overflow.

#### ADR-002: Supabase Connection Pooling & `prepare: false`
- **Context**: Connecting to Supabase Transaction Pooler on port `6543` causes errors if prepared statements are active.
- **Decision**: Configured `postgres()` with `prepare: false`, connection timeouts, and cached the query client instance on `globalThis._postgresClient` in development.

#### ADR-003: Resolution of HTTP 431 via Consolidated Preferences Cookie
- **Context**: 9 individual preference cookies caused HTTP 431 Request Header Fields Too Large errors.
- **Decision**: Consolidated all UI preferences into a single compact JSON cookie named `finspace_ui_prefs`.

#### ADR-004: GoTrue 500 Fix — Decoupling Base64 Avatars from Supabase Auth
- **Context**: Base64 avatars inside Supabase Auth `user_metadata` caused HTTP 500 errors by bloating JWT token payloads.
- **Decision**: Stored base64 avatar strings exclusively in `profiles.avatar_url` database column.

#### ADR-005: Systematic IDOR Elimination Across All Server Actions
- **Context**: Unverified entity IDs in server actions posed IDOR risks.
- **Decision**: Enforced strict multi-clause lookups across all actions: `where: and(eq(table.id, id), eq(table.userId, user.id))`.

#### ADR-006: Row Level Security Remediation for Missing Tables
- **Context**: Tables `dashboard_layouts` and `recurring_executions` lacked explicit RLS policies.
- **Decision**: Applied migration `0009_enable_rls_missing_tables.sql` establishing full tenant isolation across all tables.

#### ADR-007: RFC-4180 Streaming CSV Parser & Formula Injection Defense
- **Context**: Naive CSV splitting broke on quoted commas, and formulas posed DDE attack risks in spreadsheet software.
- **Decision**: Built an RFC-4180 state machine parser in `import-dialog.tsx` and prefixed dangerous characters (`=, +, -, @, \t, \r`) with `'`.

#### ADR-008: Next.js 16 Proxy Architecture (`src/proxy.ts`)
- **Context**: Standard middleware needs to bypass router prefetch requests and static assets cleanly.
- **Decision**: Standardized routing logic in `src/proxy.ts` invoking `updateSession(request)` with fast-path bypassing.

#### ADR-009: Profile Deletion Cascade & Explicit Transactional Erasure
- **Context**: Complete user data eradication required clean cascading across all connected tables.
- **Decision**: Wrapped explicit deletion queries across all tables inside an atomic `db.transaction()` before calling `supabase.auth.signOut()`.

#### ADR-010: Floating Point Drift Remediation in 12-Month Net Worth & Reporting
- **Context**: Converting to dollars before subtracting monthly cash flows caused cumulative decimal inaccuracies.
- **Decision**: Preserved integer cents arithmetic throughout the backward traversal loop (`runningNWCents -= cashFlowCents`).

#### ADR-011: `/profile` Settings Architecture & Dual-Write Synchronization
- **Context**: Settings in `/profile` need to persist across devices and hydrate instantly without page flashes.
- **Decision**: Dual-write pattern: write to both `finspace_ui_prefs` cookie and `profiles.preferences` JSONB column.

#### ADR-012: Dashboard Customization Contract & Widget Registry
- **Context**: 25+ widgets required a unified contract for sizing, placement, and persistence.
- **Decision**: Standardized on `WidgetConfig` schema stored in `dashboard_layouts`.

#### ADR-013: Next.js 16 Route Integrity & Empty Directory Prohibition
- **Context**: Empty route directories without `page.tsx` cause build failures in Next.js 16 `.next/dev/types/validator.ts`.
- **Decision**: Every route folder in `src/app/` must be paired with an exported React server component `page.tsx`.

#### ADR-014: NEPSE Stock Market Integration via ShareHub Nepal APIs
- **Context**: Users tracking wealth in Nepal need real-time portfolio valuation based on Nepal Stock Exchange (NEPSE) prices.
- **Decision**: Implemented a hybrid dual-layer service layer (`src/lib/services/sharehub-service.ts`):
  1. *Commercial Tier*: Official ShareHub NEPSE Data API (`https://sharehubnepal.com/data/api/v1/nepse-data`) with Bearer token authentication and automated refresh tokens.
  2. *Public Fallback Tier*: Zero-auth public endpoints (`/live/api/v2/nepselive/home-page-data`, `/data/api/v1/security/mini-screener`, `/live/api/v1/nepselive/market-status`) for immediate, out-of-the-box functionality without requiring commercial API keys.
  3. *Cache Strategy*: 25–30 seconds during market hours (Sun–Thu 11:00 AM – 3:00 PM NPT), 5–10 minutes after market close.

#### ADR-015: Investment Portfolio Cost-Basis Architecture & WAC Calculation
- **Context**: Partial stock sales in NEPSE require precise capital gains tax and cost-basis tracking under Securities Board of Nepal (SEBON) guidelines.
- **Decision**: Implemented Weighted Average Cost (WAC) tracking in `portfolio_holdings`. When recording a sell order in `portfolio_transactions`, the realized gain/loss is computed against the holding's current WAC, and the remaining shares retain that same average cost basis.

#### ADR-016: Institutional Open Banking Integration (Plaid / Teller)
- **Context**: Manual CSV imports can be tedious for high-volume banking users.
- **Decision**: Architectural integration hooks for Plaid / Teller with encrypted access tokens and a staged transaction reconciliation review queue.

#### ADR-017: AI Copilot Architecture via Gemini API
- **Context**: Automated transaction categorization and predictive cash flow insights provide high user value.
- **Decision**: Integrated Gemini API server-side action to categorize unrecognized merchants into standard user categories and anticipate liquidity spikes.

#### ADR-018: PWA & Mobile Offline Architecture
- **Context**: Fast mobile access and offline viewing require service worker caching.
- **Decision**: Designed PWA manifest, service worker asset caching, and offline local fallback using IndexedDB for portfolio holdings.

---

### 4. Codebase Directory Map

```
/home/surajj/Documents/Projects/Finance Tracker
├── src/
│   ├── app/                               # Next.js 16 App Router
│   │   ├── (auth)/                        # Auth routes: /login, /signup, /forgot-password, /update-password
│   │   ├── api/
│   │   │   ├── cron/process-recurring/    # Scheduled recurring ledger processor
│   │   │   ├── cron/sync-nepse/           # Scheduled NEPSE market snapshot sync
│   │   │   ├── export/                    # CSV & JSON data archive endpoints
│   │   │   └── nepse/                     # Internal proxy & cached market data route
│   │   ├── dashboard/
│   │   │   ├── accounts/                  # Multi-account management
│   │   │   ├── budgets/                   # Category envelopes & monthly spending
│   │   │   ├── goals/                     # Savings goals & contribution sheets
│   │   │   ├── investments/               # NEPSE market dashboard, portfolios, stock detail
│   │   │   │   ├── portfolios/            # Multi-portfolio manager & holdings
│   │   │   │   ├── stocks/[symbol]/       # Stock detail page with OHLCV & fundamentals
│   │   │   │   ├── watchlists/            # Custom stock watchlists
│   │   │   │   └── ipo/                   # IPO & public offerings tracker
│   │   │   ├── reports/                   # 12-month analytics & cash-flow reports
│   │   │   ├── transactions/              # Ledger view, search, filter, CSV import
│   │   │   └── actions/                   # Scoped server actions
│   │   ├── profile/                       # Personal info, appearance, export, security
│   │   ├── privacy/                       # Privacy policy page
│   │   ├── terms/                         # Terms of service page
│   │   ├── welcome/                       # 5-step onboarding walkthrough & sandbox actions
│   │   ├── design-system/                 # Live UI showcase & visual component sandbox
│   │   ├── globals.css                    # Tailwind CSS v4 tokens, themes, utilities
│   │   ├── layout.tsx                     # Root HTML shell, fonts, theme & preference hydration
│   │   └── page.tsx                       # High-converting landing page
│   ├── components/
│   │   ├── auth/                          # Split-layout authentication forms
│   │   ├── dashboard/                     # Widget wrapper, 25+ widgets, library dialog
│   │   ├── goals/                         # Goal cards, deposit sheets, stats summary
│   │   ├── investments/                   # NEPSE ticker, holdings table, stock charts, buy/sell modal
│   │   ├── layout/                        # Sidebar, top-nav, mobile-nav, global-search
│   │   ├── onboarding/                    # Welcome modal, guided academy lessons
│   │   ├── transactions/                  # Transaction table, filter bar, recurring grid
│   │   └── ui/                            # Base UI / Shadcn accessible primitives
│   ├── db/
│   │   ├── index.ts                       # Postgres.js client & Drizzle ORM instance
│   │   └── schema.ts                      # PostgreSQL tables with relations & indexes
│   ├── lib/
│   │   ├── currency.ts                    # Multi-currency formatting & grouping engine
│   │   ├── default-categories.ts          # Seed categories & fallback creation logic
│   │   ├── financial.ts                   # Minor-unit conversion & transfer calculation
│   │   ├── schemas.ts                     # Zod input validation schemas
│   │   ├── services/
│   │   │   └── sharehub-service.ts        # ShareHub Nepal API service with public fallback
│   │   ├── transaction-utils.ts           # Icon mapping, transaction kind resolution
│   │   └── ui-preferences.ts              # Consolidated preference cookie parser & writer
│   ├── proxy.ts                           # Next.js 16 request interceptor & session handler
│   ├── types/
│   │   ├── finance.ts                     # Inferred Drizzle entity types
│   │   └── nepse.ts                       # Typed ShareHub API responses, market summary, OHLCV
│   └── utils/
│       └── supabase/                      # SSR client, server client, and session middleware
├── supabase/
│   └── migrations/                        # SQL migration files with RLS & triggers
├── scripts/
│   └── migrate-db.ts                      # Database migration runner script
└── package.json                           # Dependencies & run scripts
```

---

### 5. Unit Test Coverage & Verification

Vitest test suite runs automated tests across dedicated test suites:
- `src/lib/currency.test.ts`: Standard US, Indian/Nepali lakh/crore, European period, and space formatting.
- `src/lib/repairs.test.ts`: RFC-4180 CSV parser, formula injection neutralization, quarterly aggregation.
- `src/lib/ui-preferences.test.ts`: Consolidated cookie parsing and fallback handling.
- `src/lib/financial.test.ts`: Integer minor unit conversions and double-entry transfer amounts.
- `src/lib/transaction-utils.test.ts`: Transaction kind resolution, icon mapping, and category lookups.
- `src/utils/supabase/middleware.test.ts`: Session route protections, prefetch bypassing, public route logic.

*Execution Command*: `npm run test` (100% passing).

---

### 6. Environment Configuration & Secrets

| Variable Name | Exposure | Purpose |
| :--- | :--- | :--- |
| `NEXT_PUBLIC_SUPABASE_URL` | Client & Server | Supabase project URL for authentication and API calls. |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Client & Server | Supabase anonymous public key. |
| `DATABASE_URL` | Server Only | Direct/pooled PostgreSQL connection string for Drizzle ORM. |
| `CRON_SECRET` | Server Only | Bearer token required to trigger `/api/cron/*` endpoints. |
| `SHAREHUB_API_KEY` | Server Only | (Optional) Commercial ShareHub NEPSE Data API Bearer token. |
| `SHAREHUB_BASE_URL` | Server Only | (Optional) Override for ShareHub API base URL. |
| `GEMINI_API_KEY` | Server Only | (Optional) Google Gemini API key for AI Copilot & auto-categorization. |
| `PLAID_CLIENT_ID` / `PLAID_SECRET` | Server Only | (Optional) Plaid credentials for automated bank sync. |

---

### 7. Goal Mode Task Execution Target & Status

The active goal for the application is **Complete System Excellence, All-Phase Implementation, Settings Completeness, Dashboard Customization & NEPSE Investment Suite Delivery**:
- All sub-pages under `/profile/*` operational and verifying data synchronization.
- Customizable dashboard supporting all widget varieties, persistent sorting, adding, configuring, resizing, and resetting.
- NEPSE Investment module connected to ShareHub Nepal APIs with multi-portfolio management, stock detail views, and real-time valuation.
- Comprehensive polish across Design, Performance, Security, and Code Quality.
- 100% pass on `npm run test` and `npm run build`.
