# Product Requirements Document (PRD)

## FinSpace — Personal Wealth, Cash-Flow Intelligence & Investment Platform

---

### 1. Executive Summary & Product Vision

**FinSpace** is an editorial-grade, privacy-first personal wealth, cash-flow intelligence, and multi-asset investment platform. Designed to bridge the gap between sterile spreadsheets and ad-riddled retail finance trackers, FinSpace blends high-end visual elegance ("Editorial Cinematic Luxury") with institutional-grade double-entry bookkeeping, multi-currency formatting, customizable drag-and-drop workspace widgets, automated recurring ledger execution, and a real-time **Nepal Stock Exchange (NEPSE) Investment Suite** powered by ShareHub Nepal data feeds.

FinSpace equips discerning individuals, active wealth builders, and households with total mastery over their net worth, category envelopes, savings milestones, trailing liquidity, and securities portfolios—built on a decoupled foundation of a **Next.js 16 + React 19 frontend**, a **FastAPI (Python) backend** owning all data access and business logic, and **PostgreSQL (Supabase)** with Row Level Security across every layer.

---

### 2. Target Audience & User Personas

| Persona | Profile & Context | Primary Goals & Needs | FinSpace Value Driver |
| :--- | :--- | :--- | :--- |
| **Julian — The Multi-Account Wealth Builder** | 34, Senior Architect managing checking, savings, retirement, and credit lines across multiple banks. | Aggregate true net worth, execute cross-account transfers without balance drift, track multi-currency holdings. | Atomic double-entry transfer engine, asset vs. liability grouping, integer minor-unit math, multi-currency formatting. |
| **Elena — The Mindful Envelope Budgeter** | 29, Creative Director balancing variable income with structured monthly expenses. | Monitor category envelopes, prevent mid-month budget overspending, maintain visual aesthetic alignment. | Category spending thresholds, monthly/weekly budget progress bars, visual alert badges, editorial UI design. |
| **Marcus — The Goal-Driven Saver** | 26, Product Designer saving for a home down payment, emergency buffer, and international travel. | Dedicated savings targets, deposit velocity tracking, deadline countdowns, progress visualization. | Goal contribution tracking, milestone countdown widgets, dynamic status updates (`active`, `paused`, `completed`). |
| **Aarav — The Active NEPSE Stock Investor** | 31, Financial Analyst & Retail Investor managing multiple equity portfolios in the Nepal Stock Exchange. | Real-time portfolio valuation with live LTP, day's P&L, weighted average cost accounting, sector diversification, dividend tracking. | Real-time ShareHub Nepal NEPSE integration, multi-portfolio tracking, live ticker sparklines, fundamentals, IPO tracker. |
| **Maya & Dev — The Collaborative Household** | 36 & 38, Working couple managing shared household expenses, mortgage, family investments, and individual allowances. | Shared visibility over household budgets without sacrificing personal account autonomy, split bills. | Household workspaces, shared envelope budgets, multi-currency conversion, complete audit export. |

---

### 3. Core Value Propositions

1. **Deterministic Arithmetic (Zero Float Drift)**: All monetary calculations are performed in integer minor units (cents / paisa) using exact mathematical rounding (`Number.EPSILON`), preventing IEEE 754 floating-point drift.
2. **Modular Workspace Customization**: A customizable 12-column widget grid supporting 25+ specialized widget types with persistent database synchronization, drag-and-drop reordering, and dedicated NEPSE investment widgets.
3. **Double-Entry Ledger Integrity**: Outgoing transfers deduct from the source account while a linked transfer leg credits the destination account within a single atomic database transaction.
4. **Live NEPSE Securities Tracking**: Real-time Nepal Stock Exchange portfolio valuation powered by ShareHub Nepal API (official commercial + resilient public fallback layers) with company logos via Arthakendra CDN.
5. **Zero-Friction Onboarding & Interactive Academy**: Built-in 5-step welcome onboarding and an interactive training academy featuring sandbox account/transaction creation.
6. **Universal Multi-Currency Engine**: Full support for global currencies (USD, EUR, GBP, NPR, INR, etc.) with tailored formatting styles (Standard US, Indian/Nepali Lakh & Crore grouping, European period notation, and space-separated formatting).
7. **Comprehensive Profile & Settings Suite**: Granular user control over personal identity, financial formatting, appearance theming, dashboard defaults, custom categories, connected accounts, notifications, and security.
8. **Institutional Bank Sync & Open Banking**: Automated account syncing via Plaid / Teller integration for hands-free ledger reconciliation.
9. **AI Financial Copilot & Smart Insights**: Gemini-powered intelligent transaction categorization, cash-flow forecasting, anomaly detection, and natural language query interface.
10. **Data Sovereignty & Portability**: Full data export (RFC-4180 compliant CSV and structured JSON archive) paired with formula-injection sanitization.

---

### 4. End-to-End User Journey Map

```mermaid
flowchart TD
    A[Visitor Lands on Landing Page] --> B{Authenticated?}
    B -- No --> C[Landing Page Hero / Philosophy / Trust]
    C --> D[Signup / Login with Supabase Auth]
    D --> E[Welcome Tour & Onboarding Wizard]
    E --> F[Select Currency & Seed Default Categories]
    F --> G[Interactive Training Academy Dock]
    B -- Yes --> H[Customizable Dashboard Overview]
    
    H --> I[Manage Accounts & Balances]
    H --> J[Log Transactions & Inter-Account Transfers]
    H --> K[Set Category Budgets & Monitor Envelopes]
    H --> L[Track Savings Goals & Milestone Progress]
    H --> M[Analyze Trailing 12-Month Financial Reports]
    H --> N[Import / Export Financial Data]
    H --> O[Profile Settings Hub /profile/*]
    H --> P[NEPSE Investment Suite /dashboard/investments]
    H --> Q[Automated Bank Synchronization]
    H --> R[AI Financial Copilot & Insights]
    
    O --> O1[Personal Info & Avatar]
    O --> O2[Appearance, Themes & Accent Colors]
    O --> O3[Financial Formatting & Currency]
    O --> O4[Dashboard Defaults & Layout Reset]
    O --> O5[Custom Categories]
    O --> O6[Connected Accounts & Banking]
    O --> O7[Notification Preferences]
    O --> O8[Privacy, Security & Account Deletion]
    O --> O9[Data Archive Export]
    
    P --> P1[Live Market Ticker & Sub-Indices]
    P --> P2[Multi-Portfolio Valuation & Holdings]
    P --> P3[Stock Detail Page & Interactive OHLCV Charts]
    P --> P4[Watchlists, IPO Tracker & Dividend Calendar]
```

---

### 5. Detailed Functional Specifications

#### 5.1 Authentication & Session Security
- **Supabase SSR Authentication**: Secure, cookie-based session verification with PKCE flow.
- **Email & Password Authentication**: Sign up, sign in, email verification, password reset, and authenticated password update.
- **Social OAuth Integration**: Google / GitHub provider hooks via `/auth/callback` route.
- **Session Revocation**: Ability to terminate all other active user sessions (`signOut({ scope: 'others' })`).
- **Account Deletion (Right to Be Forgotten)**: Complete, atomic cascade deletion of user profile, accounts, categories, transactions, budgets, goals, recurring schedules, and layouts.

#### 5.2 Onboarding & Interactive Academy
- **5-Step Welcome Flow**:
  1. *Introduction*: Core value proposition and feature overview.
  2. *Feature Walkthrough*: Interactive preview of widgets, envelopes, and reports.
  3. *Account Creation / Sign In*: Seamless transition for unauthenticated visitors.
  4. *Preferences Setup*: Base currency selection and custom category curation.
  5. *Completion & Handoff*: Redirection to personal dashboard with auto-seeded categories.
- **Interactive Training Academy Dock**: Floating dock on dashboard guiding first-time users through sandbox workflows (Account creation, transaction logging, deletion rollback).

#### 5.3 Account & Portfolio Management
- **Account Classifications**: Checking, Savings, Credit Card, Cash, Investment, Digital Wallet.
- **Asset vs. Liability Grouping**: Automated net worth calculation distinguishing credit obligations from liquid and invested assets.
- **Account Archiving**: Ability to archive inactive accounts while preserving historical ledger records.
- **Balance Masking**: Quick visual privacy toggle for public environments.

#### 5.4 Transaction Ledger & Double-Entry Transfers
- **Transaction Types**: `income`, `expense`, and `transfer`.
- **Atomic Double-Entry Transfers**:
  - Outgoing leg (`amount < 0`) linked to incoming leg (`amount > 0`) via a shared `transferGroupId`.
  - Updating or deleting one leg automatically resynchronizes or reverses partner accounts.
- **Categorization & Merchant Tagging**: Direct association with user-defined or default seeded categories.
- **Input Guardrails**: Prevention of zero, negative, or integer-overflow amounts (`MAX_AMOUNT = 20,000,000`).

#### 5.5 Automated Recurring Engine
- **Frequencies Supported**: Daily, Weekly, Monthly (with short-month day adjustment, e.g., Jan 31 -> Feb 28/29), Yearly.
- **Execution Engine**: Authenticated POST endpoint `/api/cron/process-recurring` triggered via scheduled cron jobs using `CRON_SECRET`.
- **Audit Logs**: Execution logs recorded in `recurring_executions` table detailing execution timestamp, scheduled date, and success/failure status.

#### 5.6 Envelope Budgeting & Expense Control
- **Category Budgets**: Allocation of monthly or weekly spending limits per expense category.
- **Real-Time Spent Tracking**: Aggregate expense computations evaluated against active monthly cycles.
- **Threshold Warnings**: Dynamic progress indicators with customizable warning thresholds (e.g., alert at 85% utilization).

#### 5.7 Savings Goals & Milestones
- **Target Tracking**: Goal name, description, target amount, current amount, category association, and target completion date.
- **Contributions**: Interactive deposit sheet updating current balance and calculating percentage velocity.
- **Automated Status Progression**: Automatic transition from `active` to `completed` upon reaching or exceeding 100% of target amount.

#### 5.8 Financial Analytics & Reports
- **12-Month Trailing Cash Flow**: Concurrent aggregation of monthly income vs. expense.
- **Historical Net Worth Trajectory**: Backward cash-flow delta computation reconstructing historical month-end net worth balances.
- **Quarterly Aggregations**: Rollup of quarterly income, expenses, and savings rates (`Q1`, `Q2`, `Q3`, `Q4`).
- **Category Spending Ranking**: Sorted ranking of highest expense categories over a 12-month trailing horizon.

#### 5.9 Data Portability (Import & Export)
- **RFC-4180 CSV Import**: Drag-and-drop CSV importer with smart column mapping.
- **Atomic Balance Delta Updates**: CSV imports apply balance deltas across accounts within an isolated database transaction.
- **Sanitized CSV Export**: Download transaction history with automatic formula injection neutralization (prefixing `'` on dangerous characters `=, +, -, @, \t, \r`).
- **Full JSON Archive**: Download complete user data archive covering profile, accounts, categories, transactions, budgets, savings goals, and stock portfolios.

#### 5.10 Fully Customizable Dashboard
- **25+ Specialized Widget Types**:
  - *KPI*: Total Balance, Monthly Spending, Monthly Income, Single KPI, Multi-KPI Cards.
  - *Cash Flow & Charts*: Cash Flow Area Chart, Bar Chart, Pie Chart, Donut Chart, Income vs. Expenses.
  - *Breakdown & Metrics*: Category Spending, Category Breakdown Bars, Savings Rate, Net Worth Summary, Insights Feed.
  - *Activity & Milestones*: Recent Activity, Active Goals Summary, Individual Goal Card, Milestone Countdown.
  - *Investment Widgets*: NEPSE Market Ticker, Portfolio Top Holdings, Investment Net Worth Sparkline, Watchlist Mini-Screener.
  - *Structure, Notes & Actions*: Section Header, Visual Divider, Quick Action Links, Rich Text/Notes.
- **Drag-and-Drop Reordering**: Built with `@dnd-kit` supporting pointer dragging and keyboard accessibility.
- **Widget Sizing & Customization**: Small (4 cols), Medium (6 cols), Large (8 cols), Full (12 cols) with custom heights, date ranges, and chart variants.
- **Layout Persistence & Reset**: Automatic sync with `dashboard_layouts` and instant reset to default.

#### 5.11 Unified Navigation & Command Palette
- **Dual Navigation Mode**: Seamless switching between collapsible vertical Sidebar and horizontal Top Navigation.
- **Global Search Palette (`Cmd+K` / `Ctrl+K`)**: Rapid navigation across all pages, quick actions, stock lookup, theme toggles, and navigation layout toggling.

#### 5.12 Comprehensive Profile & Settings Suite (`/profile` + `/settings`)
1. **Personal Information (`/profile/personal-information`)**: Name, phone, country, timezone, bio, and avatar.
2. **Appearance & Theming (`/settings/appearance`)**: Theme Mode (System, Light, Dark), 6 Dynamic Accent Colors with live preview and unmount rollback, Density Mode, Motion Preferences, and Navigation Placement.
3. **Financial Preferences (`/settings/financial-preferences`)**: Primary Currency (NPR, USD, EUR, etc.), Number Grouping (Indian/Nepali Lakh & Crore, US Comma, European Period, Space), Decimal Precision, Fiscal Year Start, Default Reporting Period, Budget Warning Threshold.
4. **Dashboard Preferences (`/settings/dashboard-preferences`)**: Default landing view, default date range, default account filter, and "Reset Layout to Default" button.
5. **Custom Categories (`/settings/categories`)**: List, create, and safely delete custom income and expense categories.
6. **Connected Accounts & Banking (`/settings/connected-accounts`)**: List accounts, connect manual banks, archive/disconnect accounts, and view OAuth providers.
7. **Notification Preferences (`/settings/notifications`)**: Granular Email and In-App push toggles for budgets, large spending, recurring bills, savings goals, security sign-ins, and summaries; Quiet Hours configuration.
8. **Privacy & Security (`/settings/privacy-security`)**: Password change with validation, session termination across other devices, and atomic account deletion cascade.
9. **Data Export & Sovereignty (`/settings/data-export`)**: Sanitized CSV transaction export and complete JSON backup archive download.

#### 5.13 Legal & Compliance Pages
- **Privacy Policy (`/privacy`)**: Informative legal overview covering data retention, zero third-party broker sales, encryption, and deletion rights.
- **Terms of Service (`/terms`)**: Platform terms covering personal finance informational disclaimers, account security, and service availability.

#### 5.14 NEPSE Investment & Securities Portfolio Suite (`/dashboard/investments/*`)
A dedicated, real-time investment tracking suite focused on the Nepal Stock Exchange (NEPSE) integrating data from ShareHub Nepal APIs:

##### 5.14.1 ShareHub Nepal API Integration Layer
The platform implements a resilient, dual-tier API service layer:
1. **Commercial NEPSE Data API (Production Tier)**:
   - Base URL: `https://sharehubnepal.com/data/api/v1/nepse-data`
   - Authentication: Bearer token authentication with access token (30-min lifespan) and refresh token (30-day lifespan) automated renewal.
   - Refresh frequency: ~20 seconds during market hours (11:00 AM – 3:00 PM NPT, Sun–Thu), 5 minutes post-close.
   - Core Endpoints: `/market`, `/stock-prices`, `/sectors`, `/companies`, `/index-charts/{symbol}`, `/stocks`, `/high-low`, `/companies/{symbol}`, `/financial-ratios`, `/price-history/{symbol}`, `/announcements`, `/dividends`, `/public-offerings`, `/heatmap`.
2. **Public / Live Fallback Endpoints (Zero-Auth Fallback Tier)**:
   - `https://sharehubnepal.com/live/api/v2/nepselive/home-page-data`: Complete home-page market snapshot (marketStatus, summary, indices, subIndices, gainers, losers, turnover, and liveCompanyData with LTP).
   - `https://sharehubnepal.com/live/api/v1/nepselive/market-status`: Market open/closed status.
   - `https://sharehubnepal.com/data/api/v1/security/mini-screener`: Mini stock screener with live prices.
   - `https://sharehubnepal.com/data/api/v1/public-offering`: Upcoming and active IPO/FPO/Rights offerings.
   - `https://sharehubnepal.com/data/api/v1/announcement`: Regulatory and corporate announcements.
   - `https://sharehubnepal.com/data/api/v1/dividend`: Recent cash/bonus dividend distributions.
   - `https://sharehubnepal.com/live/api/v1/daily-graph/index/candle/NEPSE`: Intraday candle chart data.
   - Company Logo CDN: `https://cdn.arthakendra.com/...` with fallback placeholder glyphs.

##### 5.14.2 Market Dashboard (`/dashboard/investments`)
- **NEPSE Market Status Header**: Live NEPSE index value, point change, percentage change, and real-time market status badge (`OPEN` pulsing green / `CLOSED` muted slate).
- **Sub-Indices Strip**: Performance cards for Banking, Hydropower, Life Insurance, Non-Life Insurance, Hotels & Tourism, Manufacturing, Microfinance, Investment, Others with mini-sparklines.
- **Market Summary Cards**: Total Turnover (in NPR Crores/Lakhs), Total Traded Shares, Total Transactions, Market Breadth (Advancers / Decliners / Unchanged).
- **Top Gainers & Losers**: Ranked table/cards displaying company logo, symbol, LTP, point change, percentage change, and volume.
- **Stock Quick Search**: Instant ticker search dialog filtering all listed NEPSE securities by symbol or company name.

##### 5.14.3 Multi-Portfolio Management (`/dashboard/investments/portfolios`)
- **Multiple Portfolio Support**: Users can create, edit, and switch between isolated portfolios (e.g., "Main Growth", "SIP Retirement", "High-Yield Dividend", "Speculative Micro-caps").
- **Holdings Management**:
  - Add Holding: Ticker symbol (autocomplete), Quantity, Average Buy Price, Purchase Date, Broker Number, Custom Notes.
  - Buy & Partial Sell Transactions: Record subsequent buy orders or partial sales.
  - Cost Basis Accounting: Automated Weighted Average Cost (WAC) recalculation upon partial sales adhering to standard SEBON capital gains principles.
- **Real-Time Portfolio Valuation**: Total Invested, Current Market Value, Overall Unrealized P&L, Day's P&L, and sector allocation donut charts.
- **Historical Equity Performance Curve**: Daily snapshots stored in `portfolio_snapshots`.

##### 5.14.4 Stock Detail Page (`/dashboard/investments/stocks/[symbol]`)
- **Header Banner**: Arthakendra CDN logo, full company name, sector badge, live LTP, day's change & %.
- **Daily Trading Metrics**: Today's Open, High, Low, Previous Close, Volume, Turnover, Total Trades.
- **Interactive Price Chart**: Switchable intervals (1D, 1W, 1M, 3M, 6M, 1Y, 5Y, ALL) supporting Line and Candlestick renderings.
- **8-Tile Fundamentals Grid**: EPS, P/E, Book Value, P/B, Market Cap, 52w Range, 1-Year Dividend Yield %.
- **Corporate Actions & Dividends**: Chronological table of past cash dividends and bonus shares.
- **Announcements Feed**: Regulatory notices, AGMs, and quarterly earnings reports.

##### 5.14.5 Watchlists, IPO Tracker & Dividend Calendar
- Unlimited custom watchlists with live price refreshes.
- Categorized IPO/FPO/Right Shares tracker with application management.
- Dividend calendar tracking upcoming book closure dates.

#### 5.15 Automated Institutional Bank Synchronization
- **Integration**: Plaid / Teller / GoCardless integration via secure token exchange.
- **Features**: Automatic transaction ingestion, duplicate transaction detection, balance reconciliation, and staged transaction approval queue.

#### 5.16 AI Financial Copilot & Smart Insights
- **Gemini API Integration**: Automated merchant categorization for unclassified transactions.
- **Predictive Cash Flow**: Projected 30-day liquidity based on upcoming recurring obligations and historical spend patterns.
- **Anomaly Detection**: Alerts on unexpected price hikes, subscription duplications, or uncharacteristic charges.
- **Conversational Command Bar**: Natural language query engine embedded in Global Search (`Cmd+K`).

#### 5.18 AI Finance & Expense Intelligence (Phase 11 — shipped 2026-11-22)
- **Scan Bills & Receipts**: upload JPG/PNG/WEBP receipts or PDF bills (≤10 MB) → vision/LLM extraction to a *reviewable draft* (merchant, date, total, tax, currency, suggested category, line items, confidence) → one-click save; nothing enters the ledger without confirmation.
- **Automatic Transaction Categorization**: cheapest-first pipeline (correction cache → merchant history → LLM constrained to the user's categories → keyword rules), bulk "auto-categorize uncategorized", and a background feedback loop that learns every manual category choice per merchant.
- **Unusual Spending Alerts**: deterministic statistics (leave-one-out z-score > 2.5, IQR fences, category frequency spikes, 24h duplicate charges) persisted as dismissable alerts with grounded explanations; dashboard card + flags on affected transactions.
- **Monthly Expense Forecasting**: 12-month history, least-squares trend blended with weighted moving average (graceful degradation below 6/3 months), current-month pace projection, budgets-at-risk, and an AI narrative over the exact figures.
- **AI Financial Reports**: monthly/quarterly/custom executive reports over an exact SQL metrics table (income, expenses, net savings, savings rate, top categories/merchants, MoM), persisted for free re-reading, exported as Markdown or PDF.
- **AI Finance Assistant**: hybrid chat over one's own history — deterministic SQL for quantitative questions, pgvector semantic retrieval for fuzzy ones, grounded synthesis citing real transactions, persisted sessions.
- **Binding invariants**: LLMs never do math (all figures computed in SQL/Python); provider-agnostic client via `AI_BASE_URL`/`AI_API_KEY`/`AI_MODEL`/`AI_VISION_MODEL`/`AI_EMBEDDING_MODEL`; structured outputs validated by Pydantic v2; strict per-user isolation; zero regression on core latency. See [AI_TESTING_CHECKLIST.md](AI_TESTING_CHECKLIST.md).

#### 5.17 Mobile Companion & Offline-First PWA
- Progressive Web App (PWA) manifest and Service Worker caching for instant offline reading.
- Biometric authentication lock (FaceID / TouchID).
- Quick receipt camera scanner with on-device OCR.

---

### 6. Non-Functional Requirements

| Dimension | Specification | Implementation Strategy |
| :--- | :--- | :--- |
| **Data Integrity** | Zero loss, exact accounting precision | Integer minor unit storage; database transactions wrapping all balance changes (SQLAlchemy in FastAPI); foreign key cascades. |
| **Performance** | Server-side render under 150ms; sub-50ms API responses | FastAPI async endpoints with pooled asyncpg connections; parallel queries via `asyncio.gather`; SQL-side aggregation; per-request `X-Process-Time` telemetry to isolate frontend vs backend vs DB latency. |
| **Market Data Caching**| 25-30s cache during market open; 5-10m after close | FastAPI in-process TTL caching of ShareHub responses to avoid API rate limits. |
| **Security** | Zero IDOR; zero formula injection; strict tenant isolation | PostgreSQL Row Level Security (RLS) on all tables (defense in depth); mandatory `user_id` ownership filters on every FastAPI query; JWT validation per request; CSV formula prefixing. |
| **Accessibility** | WCAG 2.1 AA Compliance | Contrast ratios meeting 4.5:1; tabular numbers font for financial figures; keyboard navigation; complete reduced-motion mode. |
| **Maintainability** | Clean modularity, strict typing | 100% TypeScript; strict Zod schema validation; shared utility modules; comprehensive Vitest test suite. |

---

### 7. Success Metrics & Key Performance Indicators (KPIs)

1. **Financial Accuracy**: 0% math drift or rounding discrepancies across multi-currency operations and portfolio valuations.
2. **Onboarding Conversion**: >85% of newly registered users completing the 5-step welcome onboarding.
3. **Engagement Depth**: >3 custom dashboard widgets configured per active user.
4. **Investment Engagement**: Real-time portfolio valuation latency under 200ms using cached NEPSE LTP prices.
5. **Platform Stability**: Zero unhandled Server Action errors and 100% unit test pass rate across financial modules.
6. **Zero Broken Routes**: Clean `npm run build` with 0 type-check or validator errors across all routes.

---

### 8. All-Inclusive Goal Mode Execution & Verification Protocol

When running the `/goal` task, the executing agent must verify and satisfy all verification gates across all platform phases:
1. **Gate 1: Build & Route Sanity**: `npm run build` compiles with 0 errors across all routes, including `/privacy` and `/terms`.
2. **Gate 2: Unit Test Suite**: `npm run test` passes 100% of tests.
3. **Gate 3: Profile Settings Completeness**: All 9 form actions under `/profile/*` successfully persist and update client context.
4. **Gate 4: Customizable Dashboard**: All 25+ widget types render cleanly, library dialog adds widgets, config dialog modifies widgets, drag-and-drop sortable events persist to `dashboard_layouts`, and reset restores defaults.
5. **Gate 5: NEPSE Investment Suite**: ShareHub API service layer connects with public fallback, portfolio calculation engine computes WAC and P&L accurately, stock details render interactive charts and fundamentals, and watchlists work smoothly.
6. **Gate 6: Core Ledger & Double-Entry Transfers**: Inter-account transfers maintain double-entry balancing and atomic rollbacks.
7. **Gate 7: Design & UX Polish**: Luxury editorial aesthetics, smooth transitions, skeleton loaders, and responsive layouts across all viewports.
