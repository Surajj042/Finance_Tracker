# FinSpace — Personal Finance & NEPSE Investment Tracker

FinSpace is an editorial-grade, privacy-first personal finance platform and investment tracker built with **Next.js 16 (App Router)**, **React 19**, **Tailwind CSS v4**, **Drizzle ORM**, and **Supabase PostgreSQL**.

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

---

## Tech Stack

| Layer | Technologies |
| :--- | :--- |
| **Framework** | Next.js 16 (App Router with Turbopack, React Server Components, Server Actions) |
| **Frontend** | React 19, Tailwind CSS v4, Framer Motion, `@dnd-kit` (Sortable Widgets) |
| **Visualizations** | Recharts, Lucide React Icons |
| **ORM & Database** | Drizzle ORM, PostgreSQL (Supabase with Row Level Security), Postgres.js connection pooler |
| **Authentication** | Supabase Auth SSR (`@supabase/ssr`, GoTrue JWT) |
| **Validation** | Zod schemas with strict integer boundary guards (`MAX_AMOUNT = 20_000_000`) |
| **Testing & Quality** | Vitest, Testing Library, ESLint 9 (Flat Config), TypeScript 5 |

---

## Calculation & Accounting Conventions

FinSpace enforces strict financial mathematics to eliminate floating-point drift and reporting discrepancies:

1. **Integer Minor Units**: All monetary values in the database, server actions, and calculation utilities are stored and manipulated as integers representing minor units (`cents` for USD/EUR or `paisa` for NPR/INR: `1.00 = 100`).
2. **Deterministic Rounding**: Any display conversion or fee calculation uses `Math.round()` on minor units, avoiding cumulative precision errors (`0.1 + 0.2 != 0.3`).
3. **Double-Entry Transfers**: Transfers generate balanced debit and credit legs linked via a shared `transferGroupId`. Transfer legs are explicitly excluded from income and expense cash flow aggregates.
4. **Timezone & Month Boundaries**: Monthly filters and aggregations use strict UTC month boundaries (`getUTCMonthRange`, `Date.UTC`) to prevent timezone drift on the 1st and 31st of each month.
5. **Recurring Anchor Day Preservation**: Recurring date calculations (`calculateNextRecurringDate`) preserve anchor month-end days (e.g., Jan 31 -> Feb 28 -> Mar 31) and leap-year boundaries (Feb 29).
6. **Robust Input Parsing**: `parseUserAmount` sanitizes user input, stripping currency symbols, safely parsing both Western thousands commas (`"1,234.56" -> 1234.56`) and South Asian formats (`"12,34,567.89"`), and handling European comma decimals.
7. **CSV Formula Injection Mitigation**: All exported CSV fields are neutralized against formula injection triggers (`=`, `+`, `-`, `@`, `\t`, `\r`).
8. **NEPSE Securities Basis**: Cost basis follows SEBON regulatory guidelines using Weighted Average Cost (WAC):
   $$\text{New WAC} = \frac{(\text{Current Qty} \times \text{Current WAC}) + (\text{New Qty} \times \text{New Buy Price})}{\text{Current Qty} + \text{New Qty}}$$
   Broker commissions and SEBON regulatory fees are calculated on integer paisa.

---

## Getting Started

### 1. Prerequisites

- Node.js 20+ (recommended: Node.js 22 LTS)
- npm, pnpm, or yarn
- A Supabase PostgreSQL project with authentication enabled

### 2. Environment Setup

Copy `.env.example` to `.env.local` and populate the required keys:

```bash
cp .env.example .env.local
```

Configure your variables:

```env
# Next.js Supabase Configuration
NEXT_PUBLIC_SUPABASE_URL=https://your-project.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=your-anon-key

# Database Connection String (Transaction Pooler - Port 6543)
DATABASE_URL=postgres://postgres.[PROJECT-REF]:[PASSWORD]@aws-0-[REGION].pooler.supabase.com:6543/postgres

# Cron Secret for /api/cron/process-recurring
CRON_SECRET=your-secure-cron-secret

# Application URL
NEXT_PUBLIC_SITE_URL=http://localhost:3000
```

### 3. Database Migration

Run database migrations to initialize tables and schemas:

```bash
npx drizzle-kit migrate
# or run the migration helper:
npx tsx scripts/migrate-db.ts
```

### 4. Running the App

```bash
# Start development server with extended header size for auth cookies
npm run dev

# Open in browser
http://localhost:3000
```

---

## Available Scripts

| Command | Description |
| :--- | :--- |
| `npm run dev` | Starts development server on `http://localhost:3000` |
| `npm run build` | Builds the production Next.js bundle |
| `npm run start` | Runs the production build server |
| `npm run lint` | Runs ESLint 9 validation across all project files |
| `npm test` | Runs the unit test suite via Vitest |
| `npm run test:watch` | Runs Vitest in interactive watch mode |

---

## Project Structure

```
├── public/                 # Static branding, logos, and illustration assets
├── scripts/                # Database migration scripts and administrative utilities
│   ├── legacy/             # Archived one-off migration scripts
│   └── migrate-db.ts       # Unified migration runner
├── src/
│   ├── app/                # Next.js App Router (pages, layouts, API routes)
│   │   ├── (auth)/         # Login, register, forgot-password routes
│   │   ├── api/            # Route handlers (cron, export, plaid, nepse)
│   │   ├── dashboard/      # Protected dashboard workspaces
│   │   │   ├── accounts/   # Bank, cash, and credit card accounts
│   │   │   ├── budgets/    # Budget planning and category allocations
│   │   │   ├── goals/      # Financial savings goals
│   │   │   ├── investments/# NEPSE market, portfolios, stocks, watchlists, IPO
│   │   │   ├── reports/    # Cash flow, net worth, and spending reports
│   │   │   └── transactions/# Ledger, filtering, pagination, and CSV import
│   │   ├── profile/        # Preferences, security, connected accounts, data export
│   │   ├── globals.css     # Tailwind CSS v4 design tokens and theme variables
│   │   └── proxy.ts        # Next.js 16 request interceptor & session updater
│   ├── components/         # Reusable UI components & dashboard widgets
│   │   ├── auth/           # Authentication forms and OAuth buttons
│   │   ├── dashboard/      # Custom dashboard canvas and widget grid
│   │   ├── investments/    # Charts, market status badges, buy/sell modal
│   │   ├── layout/         # Navigation header, sidebar, global search
│   │   ├── providers/      # Preferences and theme context providers
│   │   └── ui/             # Shadcn UI primitives
│   ├── db/                 # Drizzle ORM client, schemas, and relational models
│   ├── lib/                # Domain logic, financial calculations, and services
│   │   ├── currency.ts     # Multi-currency formatting and symbols
│   │   ├── financial.ts    # Minor-unit arithmetic, parsing, date boundaries
│   │   ├── nepse-wac.ts    # Weighted Average Cost and SEBON commission engine
│   │   ├── schemas.ts      # Zod validation schemas
│   │   └── services/       # ShareHub Nepal live market data service
│   └── utils/              # Supabase client helpers and middleware
├── drizzle.config.ts       # Drizzle schema and migration configuration
├── eslint.config.mjs       # ESLint 9 flat configuration
├── package.json            # Project manifest and dependencies
├── tsconfig.json           # TypeScript configuration
└── vitest.config.mts       # Vitest test configuration
```
