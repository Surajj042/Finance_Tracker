# System Architecture & Technical Specifications

## FinSpace Platform Architecture

---

### 1. High-Level System Architecture

FinSpace is designed as a modern, full-stack server-first web application powered by **Next.js 16 App Router**, **React 19**, **Drizzle ORM**, and **Supabase PostgreSQL**. The architecture prioritizes data isolation, sub-millisecond in-memory financial calculations, and secure server-to-database communication. It integrates a dedicated **NEPSE Investment Engine** interfacing with ShareHub Nepal's commercial and public live data services.

```mermaid
flowchart TB
    subgraph Client ["Client Tier (Browser)"]
        UI[React 19 Client Components]
        DND[Drag & Drop Grid @dnd-kit]
        Motion[Framer Motion Animations]
        Charts[Recharts Data Visualizations]
        Prefs[PreferencesProvider Context]
    end

    subgraph Edge ["Edge & Routing Tier (Next.js 16)"]
        Proxy["Proxy Interceptor (src/proxy.ts)"]
        Cookies["Consolidated Cookie Parser (finspace_ui_prefs)"]
    end

    subgraph Server ["Server Application Tier (Node.js / App Router)"]
        RSC[React Server Components (RSC)]
        Actions["Server Actions (Dashboard, Profile & Investment Actions)"]
        CronAPI["Cron Route Handlers (/api/cron/*)"]
        ExportAPI["Data Export Route Handlers (/api/export/*)"]
        ShareHubAPI["ShareHub Nepal API Service Layer"]
        Domain["Domain Engine (Financial Math, WAC Accounting, Schemas)"]
    end

    subgraph External ["External Market Data Feeds"]
        ShareHubCommercial["ShareHub Commercial API (api/v1/nepse-data)"]
        ShareHubPublic["ShareHub Public Live Endpoints (nepselive/home-page-data)"]
        ArthakendraCDN["Arthakendra Logo CDN (cdn.arthakendra.com)"]
    end

    subgraph ORM ["Data Access Tier (Drizzle ORM)"]
        DrizzleClient["Drizzle Query & Mutation Engine"]
        PgPool["Postgres.js Connection Pooler (prepare: false)"]
    end

    subgraph Storage ["Cloud Infrastructure (Supabase)"]
        Auth["Supabase GoTrue Auth (JWT, PKCE)"]
        DB[(Supabase PostgreSQL 15+)]
        RLS["PostgreSQL Row Level Security (RLS Policies)"]
    end

    UI <--> |HTTP / JSON / Server Actions| Proxy
    Proxy --> RSC
    Proxy --> Actions
    Proxy --> CronAPI
    Proxy --> ExportAPI

    RSC --> Domain
    Actions --> Domain
    Domain --> DrizzleClient
    Domain <--> ShareHubAPI
    CronAPI --> DrizzleClient
    CronAPI <--> ShareHubAPI
    ExportAPI --> DrizzleClient

    ShareHubAPI <--> |Bearer Auth / 20-30s Cache| ShareHubCommercial
    ShareHubAPI <--> |Zero-Auth Fallback| ShareHubPublic
    UI <--> |Image Assets| ArthakendraCDN

    DrizzleClient --> PgPool
    PgPool <--> |Port 6543 / SSL| DB
    DB --- RLS
    Actions <--> |Session Tokens & User Context| Auth
    Cookies <--> Prefs
```

---

### 2. Layered Architecture & Responsibilities

#### 2.1 Presentation Tier (Client)
- **Framework**: React 19 Client Components marked with `'use client'`.
- **Responsibilities**:
  - Render dynamic UI widgets, modals, slide-out sheets, filter bars, and investment dashboards.
  - Handle interactive drag-and-drop widget arrangement using `@dnd-kit/core` and `@dnd-kit/sortable`.
  - Execute client-side form interactions, toast alerts (`sonner`), and theme/density toggles.
  - Stream SVG visualizations via `recharts` (cash flow area charts, stock candlestick & OHLCV line charts, sector allocation donuts).
  - Maintain in-memory client preferences state through `PreferencesProvider`.

#### 2.2 Routing & Edge Interceptor Tier
- **Module**: `src/proxy.ts` invoking `src/utils/supabase/middleware.ts`.
- **Responsibilities**:
  - Intercept incoming requests before server rendering.
  - Fast-path router prefetch requests (`next-router-prefetch: 1`) without session blocking.
  - Refresh expired Supabase authentication cookies seamlessly via `@supabase/ssr`.
  - Protect authenticated routes (`/dashboard/*`, `/profile/*`) from unauthorized access and redirect logged-in users away from auth pages (`/login`, `/signup`).

#### 2.3 Application & Domain Logic Tier
- **Modules**: `src/app/**/actions*.ts`, `src/lib/financial.ts`, `src/lib/currency.ts`, `src/lib/services/sharehub-service.ts`, `src/lib/schemas.ts`.
- **Responsibilities**:
  - **Server Actions**: Direct server-side mutation endpoints parsing `FormData` or structured objects.
  - **Zod Validation**: Guardrail all inputs against malformed payloads, non-positive amounts, and integer overflow (`MAX_AMOUNT = 20_000_000`).
  - **Tenant Ownership Enforcer**: Verify that target accounts, categories, transactions, and portfolios belong to the requesting user ID.
  - **Financial Math Engine**: Convert major currency units to minor units (integer cents / paisa) using `Number.EPSILON`.
  - **Double-Entry Coordinator**: Manage `transferGroupId` pairings and synchronize opposing account balances.
  - **Investment Valuation Engine**: Fetch cached NEPSE LTP prices, calculate Weighted Average Cost (WAC), compute realized and unrealized P&L, and evaluate sector allocations.

#### 2.4 Data Access Tier
- **Modules**: `src/db/index.ts`, `src/db/schema.ts`.
- **Responsibilities**:
  - Manage PostgreSQL connection pooling with Supabase Transaction Pooler (port `6543`) using `prepare: false`.
  - Cache query clients on `globalThis._postgresClient` during development to prevent connection bloat during HMR reloads.
  - Provide strongly typed Drizzle schema definitions, relations, and transactional boundaries (`db.transaction`).

#### 2.5 Persistence & Security Tier
- **Infrastructure**: Supabase Managed PostgreSQL.
- **Responsibilities**:
  - Enforce Row Level Security (RLS) across all database tables.
  - Execute database triggers (`on_auth_user_created`) to seed initial user profiles and default categories upon registration.
  - Foreign key referential integrity with cascading deletes (`onDelete: 'cascade'`).

---

### 3. Database Schema & Relational Model

#### 3.1 Entity-Relationship (ER) Diagram (Core + Investment Suite)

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
    ACCOUNTS ||--o{ RECURRING_TRANSACTIONS : "funds"
    
    CATEGORIES ||--o{ TRANSACTIONS : "classifies"
    CATEGORIES ||--o{ BUDGETS : "limits"
    CATEGORIES ||--o{ SAVINGS_GOALS : "categorizes"
    
    RECURRING_TRANSACTIONS ||--o{ RECURRING_EXECUTIONS : "logs"

    PORTFOLIOS ||--o{ PORTFOLIO_HOLDINGS : "contains"
    PORTFOLIOS ||--o{ PORTFOLIO_TRANSACTIONS : "records"
    PORTFOLIOS ||--o{ PORTFOLIO_SNAPSHOTS : "tracks"
    PORTFOLIO_HOLDINGS ||--o{ PORTFOLIO_TRANSACTIONS : "adjusts"
    WATCHLISTS ||--o{ WATCHLIST_ITEMS : "contains"

    PROFILES {
        uuid id PK
        text email
        text currency
        text theme_preference
        text full_name
        text avatar_url
        jsonb preferences
        timestamp created_at
        timestamp updated_at
    }

    PORTFOLIOS {
        uuid id PK
        uuid user_id FK
        text name
        text description
        boolean is_default
        timestamp created_at
        timestamp updated_at
    }

    PORTFOLIO_HOLDINGS {
        uuid id PK
        uuid portfolio_id FK
        uuid user_id FK
        text symbol
        text company_name
        text sector
        integer quantity
        integer avg_buy_price
        integer total_invested
        text broker
        text notes
        timestamp created_at
        timestamp updated_at
    }

    PORTFOLIO_TRANSACTIONS {
        uuid id PK
        uuid holding_id FK
        uuid portfolio_id FK
        uuid user_id FK
        text type
        text symbol
        integer quantity
        integer price
        integer fees
        integer total_amount
        integer realized_pnl
        timestamp transaction_date
        text notes
        timestamp created_at
    }

    PORTFOLIO_SNAPSHOTS {
        uuid id PK
        uuid portfolio_id FK
        uuid user_id FK
        timestamp date
        integer total_invested
        integer current_value
        integer unrealized_pnl
        integer realized_pnl
        timestamp created_at
    }

    WATCHLISTS {
        uuid id PK
        uuid user_id FK
        text name
        timestamp created_at
    }

    WATCHLIST_ITEMS {
        uuid id PK
        uuid watchlist_id FK
        text symbol
        timestamp added_at
    }
```

#### 3.2 Key Indexes Strategy
- `portfolios`: Index on `user_id`.
- `portfolio_holdings`: Indexes on `portfolio_id`, `user_id`, and `symbol`.
- `portfolio_transactions`: Indexes on `portfolio_id`, `holding_id`, `user_id`, and `transaction_date`.
- `portfolio_snapshots`: Composite index on `(portfolio_id, date)`.
- `watchlists` & `watchlist_items`: Indexes on `user_id` and `watchlist_id`.

---

### 4. Row Level Security (RLS) Architecture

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
| `recurring_executions` | SELECT, INSERT, UPDATE, DELETE | `EXISTS (SELECT 1 FROM recurring_transactions WHERE recurring_transactions.id = recurring_executions.recurring_id AND recurring_transactions.user_id = auth.uid())` |
| `portfolios` | SELECT, INSERT, UPDATE, DELETE | `auth.uid() = user_id` |
| `portfolio_holdings` | SELECT, INSERT, UPDATE, DELETE | `auth.uid() = user_id` |
| `portfolio_transactions` | SELECT, INSERT, UPDATE, DELETE | `auth.uid() = user_id` |
| `portfolio_snapshots` | SELECT, INSERT, UPDATE, DELETE | `auth.uid() = user_id` |
| `watchlists` | SELECT, INSERT, UPDATE, DELETE | `auth.uid() = user_id` |
| `watchlist_items` | SELECT, INSERT, UPDATE, DELETE | `EXISTS (SELECT 1 FROM watchlists WHERE watchlists.id = watchlist_items.watchlist_id AND watchlists.user_id = auth.uid())` |

---

### 5. Core Operational Workflows & Sequence Diagrams

#### 5.1 ShareHub Nepal Live Valuation & Caching Flow

```mermaid
sequenceDiagram
    autonumber
    actor User as User viewing /dashboard/investments
    participant Page as InvestmentsPage (Server Component)
    participant Service as sharehub-service.ts
    participant Cache as In-Memory Server Cache
    participant API as ShareHub Nepal API (Commercial / Public)
    participant DB as PostgreSQL (portfolio_holdings)

    User->>Page: Request Investments Dashboard
    Page->>DB: Fetch user portfolios & holdings
    Page->>Service: getLiveMarketPrices()
    Service->>Cache: Check Cached NEPSE Snapshot (<30s old?)
    alt Cache Hit
        Cache-->>Service: Return Cached Market Data
    else Cache Miss / Expired
        Service->>API: Fetch /nepse-data or /nepselive/home-page-data
        API-->>Service: Fresh Market JSON (LTPs, indices, movers)
        Service->>Cache: Save with 30s TTL
    end
    Service-->>Page: Map of Symbols to Live LTPs
    Page->>Page: Calculate Real-time Current Values & Total P&L
    Page-->>User: Render Market Ticker, Holdings Table & Charts
```

#### 5.2 Stock Purchase & WAC Cost-Basis Update Flow

```mermaid
sequenceDiagram
    autonumber
    actor User as Client User
    participant Action as recordStockBuy() Server Action
    participant Zod as Zod Schema Validator
    participant DB as PostgreSQL (db.transaction)

    User->>Action: Submit Buy Form (portfolioId, symbol, qty, price, broker, notes)
    Action->>Action: Verify user owns portfolioId
    Action->>Zod: Validate input (qty > 0, price > 0)
    Action->>DB: Begin db.transaction()
    alt Holding Exists
        DB->>DB: Calculate New WAC = ((OldQty * OldWAC) + (NewQty * BuyPrice)) / (OldQty + NewQty)
        DB->>DB: UPDATE portfolio_holdings SET quantity = OldQty + NewQty, avg_buy_price = NewWAC
    else New Holding
        DB->>DB: INSERT INTO portfolio_holdings (portfolio_id, symbol, qty, avg_buy_price)
    end
    DB->>DB: INSERT INTO portfolio_transactions (type='buy', qty, price, total_amount)
    DB-->>Action: Commit Transaction
    Action->>Action: revalidatePath('/dashboard/investments')
    Action-->>User: { success: true }
```

---

### 6. API Route Handlers

| Route | Method | Access Control | Purpose |
| :--- | :--- | :--- | :--- |
| `/api/cron/process-recurring` | `POST` | Bearer `CRON_SECRET` Header | Scans for due recurring schedules, logs transactions, updates account balances, logs execution history, and advances `nextDate`. |
| `/api/cron/sync-nepse` | `POST` | Bearer `CRON_SECRET` Header | Cron job executing daily at market close to record end-of-day portfolio valuation snapshots in `portfolio_snapshots`. |
| `/api/export/transactions` | `GET`, `POST` | Authenticated User Session | Streams an RFC-4180 compliant CSV export of all user transactions with formula injection protection (`'`). |
| `/api/export/archive` | `GET`, `POST` | Authenticated User Session | Generates a structured JSON archive containing the user's complete profile, accounts, categories, transactions, budgets, savings goals, and stock portfolios. |
| `/api/nepse/market` | `GET` | Authenticated User Session | Internal cached proxy delivering live NEPSE index, turnover, top movers, and stock LTPs. |
| `/auth/callback` | `GET` | Public / PKCE Callback | Exchanges Supabase OAuth code or email verification token for a secure authenticated session cookie. |

---

### 7. Performance & Scalability Design

1. **ShareHub API Resilient Caching**: Market data cached for 25–30 seconds during active trading hours (Sun–Thu 11am–3pm NPT) and 5–10 minutes outside trading hours, minimizing external network requests and avoiding rate limits.
2. **Parallelized Server Component Queries**: Concurrent `Promise.all` data fetching for accounts, categories, transactions, and portfolio holdings.
3. **Request-Scoped Session Memoization**: User authentication memoized via React `cache()` in `getCurrentUser()`.
4. **Database Connection Pooling**: Pooled with `prepare: false` to seamlessly cooperate with Supabase's transaction-mode PgBouncer pooler on port `6543`.
5. **Cookie Size Minimization**: All presentation preferences consolidated in `finspace_ui_prefs` to prevent HTTP 431 header overflow.
