# FinSpace Application Comprehensive Audit & Remediation Report

**Date of Execution**: November 3, 2026  
**Git Branch**: `audit/full-cleanup`  
**Base Commit**: `d13cc1e` (main)  
**Status**: All phases completed, 88 unit tests passing, 0 ESLint errors/warnings, 0 TypeScript errors, production build verified.

---

## 1. Stack & Architecture Summary

| Component | Technology / Library | Specification / Version |
| :--- | :--- | :--- |
| **Framework** | Next.js 16 (App Router) | `16.4.3` with Turbopack, React Server Components (RSC), and Server Actions |
| **Frontend Runtime** | React 19 | `19.3.0` |
| **Styling & Design Tokens** | Tailwind CSS v4 & Lucide | `@tailwindcss/turbopack ^4`, `tw-animate-css ^1.4.0`, `lucide-react ^1.53.0` |
| **Data Visualization** | Recharts | `^3.10.1` |
| **Interactive UX** | `@dnd-kit` & Framer Motion | `@dnd-kit/core ^6.3.1`, `@dnd-kit/sortable ^10.0.0`, `framer-motion ^14.0.0` |
| **Data Layer & ORM** | Drizzle ORM | `^0.45.4` with Postgres.js pooler (`postgres ^3.4.9`) on port `6543` |
| **Database & Auth** | Supabase PostgreSQL 15+ | Supabase Auth SSR (`@supabase/ssr ^0.12.7`), Row Level Security (RLS) |
| **Edge Interceptor** | Next.js 16 Proxy | `src/proxy.ts` routing through `src/utils/supabase/middleware.ts` |
| **Validation** | Zod | `^4.6.5` with integer boundary guards (`MAX_AMOUNT = 20_000_000`) |
| **Test Suite** | Vitest & Testing Library | `vitest ^5.0.3`, `jsdom ^30.1.2`, `@testing-library/react ^16.3.3` |

### Architecture Highlights
- **42 Dynamic App Routes**: Including Overview Dashboard, Accounts Ledger, Budget Planner, Savings Goals, Reports & Analytics, NEPSE Market Benchmark, Stock Detail, Portfolios, Watchlists, IPO Tracker, 9 Profile sub-pages, Terms, Privacy, and Authentication flows.
- **Tenant Isolation**: Every database mutation (`transactions`, `accounts`, `budgets`, `savingsGoals`, `portfolios`, `portfolioHoldings`) strictly enforces user ID checks (`eq(table.userId, user.id)`) across all Server Actions, preventing Insecure Direct Object References (IDOR).
- **Consolidated UI Preferences**: Cohesive cookie architecture storing currency, navigation placement, theme density, and accent colors.

---

## 2. Every Bug Found & Fix Applied

| # | File & Line | Bug Description | Fix Applied | Commit |
| :--- | :--- | :--- | :--- | :--- |
| 1 | `src/app/terms/page.tsx:117` | React JSX unescaped double quote (`"Delete Account"`) caused ESLint build failure (`react/no-unescaped-entities`). | Replaced with HTML entity `&quot;Delete Account&quot;`. Removed unused `FileCheck` import. | `50774e3` |
| 2 | `src/app/privacy/page.tsx:3` | Unused `FileText` import causing ESLint warning. | Removed unused import. | `50774e3` |
| 3 | `src/app/dashboard/investments/portfolios/portfolios-client.tsx:95` | React 19 immutability compiler error: `totalInvestedPaisa += holdingInvestedPaisa` mutating outer accumulator variable within `.map()` inside `useMemo`. | Converted `.map()` to standard imperative `for (const h of activeHoldings)` loop within `useMemo`. Removed 5 unused icon imports. | `50774e3` |
| 4 | `src/components/investments/buy-sell-stock-dialog.tsx:72` | React 19 `react-hooks/set-state-in-effect` rule violation: calling `setPrice(activeStock.ltp)` synchronously inside `useEffect`. | Initialized state lazily from default stock; updated price via `handleSymbolChange` and `handleOpenChange` event callbacks. Removed unused `AlertCircle`. | `50774e3` |
| 5 | `src/lib/services/sharehub-service.ts:1-25` | 5 unused exports/variables (`MarketStatus`, `MarketSummary`, `PUBLIC_STATUS_URL`, `PUBLIC_SCREENER_URL`, `_symbol`) triggering unused warning. | Removed unused definitions and exports. | `50774e3` |
| 6 | `src/app/api/nepse/market/route.ts:5` | Unused `getAllStockPrices` import. | Removed unused import. | `50774e3` |
| 7 | `src/app/api/plaid/exchange-token/route.ts:5` | Unused `eq`, `and`, `accessToken` variables. | Removed unused variables. | `50774e3` |
| 8 | `src/app/dashboard/investments/ipo/ipo-client.tsx:3-17` | 6 unused icon/component imports (`Sparkles`, `Check`, `AlertCircle`, `FileText`, `CardDescription`, `Button`). | Cleaned unused imports. | `50774e3` |
| 9 | `src/app/dashboard/investments/stocks/[symbol]/stock-detail-client.tsx:2` | Unused `ExternalLink` and `setChartData`. | Cleaned unused imports and setters. | `50774e3` |
| 10 | `src/app/dashboard/investments/watchlists/watchlists-client.tsx:3` | Unused `TrendingUp`, `TrendingDown` imports. | Removed unused imports. | `50774e3` |
| 11 | `src/components/layout/global-search-registry.ts:7` | Unused `Zap` import. | Removed unused import. | `50774e3` |
| 12 | `src/lib/services/plaid-service.ts:5` | Unused `toMinorUnits` import. | Removed unused import. | `50774e3` |
| 13 | `src/components/dashboard/widgets/report-widgets.tsx:27` | Unused `currentNetWorth` variable after refactoring to integer minor units. | Removed redundant variable. | `67e90e1` |
| 14 | `src/app/dashboard/investments/page.tsx:127-136` | Division by zero in market breadth bar: `summary.advancers / (summary.advancers + summary.decliners + summary.unchanged)` evaluated to `NaN%` when market closed with 0 telemetry trades. | Extracted `totalBreadth`; added zero guard returning `0%` when `totalBreadth === 0`. | `67e90e1` |
| 15 | `src/app/dashboard/investments/actions.ts:137-138` | `parseFloat("1,200.50")` truncation bug: standard `parseFloat` terminates on comma, evaluating formatted user stock buy/sell prices to `1`. | Replaced with `parseUserAmount` handling formatted amounts and currency prefixes safely. | `67e90e1` |
| 16 | `src/app/api/export/transactions/route.ts:56` | Unescaped `amountMajor` in CSV export: negative transaction amounts starting with `-` could trigger spreadsheet formula execution in Excel/Google Sheets. | Enclosed with `escapeCsvField(amountMajor)`, prepending `'` single quote to neutralize formula injection. | `67e90e1` |
| 17 | `src/app/dashboard/actions/budget-actions.ts:56, 65` | `saveBudget` and `deleteBudget` only revalidated `/dashboard/budgets`, leaving dashboard overview budget widgets stale until cache flush. | Added `revalidatePath('/dashboard')` to both actions. | `67e90e1` |
| 18 | `src/lib/schemas.ts:17` | `TransferSchema` lacked schema validation preventing source and destination accounts from being identical. | Added `.refine(data => data.sourceAccountId !== data.destinationAccountId)` with descriptive error message. | `67e90e1` |
| 19 | `src/components/dashboard/widgets/chart-widgets.tsx:52` & `report-widgets.tsx:355` | Expense bar used `fill="hsl(var(--muted-foreground))"`. Because `--muted-foreground` in `globals.css` is defined as a hex string (`#646875`), wrapping it in `hsl()` generated invalid CSS `hsl(#646875)`. | Replaced with `fill="var(--muted-foreground)"`. | `67e90e1` |
| 20 | `src/components/investments/investment-nav-header.tsx:39` | `font-serif` forced browser default serif font (Times New Roman / Georgia) on the header title while all other pages use Inter sans-serif (`font-semibold tracking-tight text-foreground`). | Replaced with standard Inter sans-serif typography (`font-semibold tracking-tight text-foreground`). Removed loud `NEPSE INTELLIGENCE` badge. | Current |
| 21 | `src/app/dashboard/investments/layout.tsx` | All 5 investment routes lacked the standard dashboard header bar (`header className="h-16 border-b ..."` with `GlobalSearch`, `NotificationDropdown`, `ProfileDropdown`) and lacked outer responsive container padding. | Created `InvestmentsLayout` and `InvestmentsShell` wrapping all investment pages in the unified FinSpace shell and standard responsive container. | Current |
| 22 | `src/lib/services/sharehub-service.ts:195-255` | ShareHub live data mapping bug: endpoint returned `currentValue`, `change`, `changePercent` for sub-indices, `lastTradedPrice`, `change`, `changePercent` for gainers/losers, and `marketSummary` array + `stockSummary` object for telemetry. Code looked for `current`, `pointChange`, `percentageChange`, causing all sub-indices and gainers/losers to show `0` and `+0.00%`. | Updated `normalizeHomePageData` and `mapStockItem` to correctly parse all actual ShareHub fields and compute accurate percentage changes. | Current |
| 23 | `src/components/investments/market-status-badge.tsx:31` | Displayed raw unformatted ISO timestamp `• 2026-11-03T11:34:48.741Z` in the market status badge. | Formatted timestamp to clean human-readable date. | Current |
| 24 | `src/components/investments/investment-nav-header.tsx:59`, `ipo-client.tsx:55`, `portfolios-client.tsx:204`, `watchlists-client.tsx:135` | Sub-navigation and filter tabs used solid electric blue button blocks (`bg-primary text-primary-foreground shadow-sm shadow-primary/20`), completely out of sync with segmented tabs on `Reports` and `Budgets`. | Converted all sub-tabs to FinSpace segmented pill design tokens (`bg-muted/60 p-1 rounded-xl border border-border/60` with `bg-background text-foreground shadow-xs border border-border/80`). | Current |

---

## 3. Calculation & Financial Logic Issues

### Issue 3.1: Formatted User Input Truncation via `parseFloat`
- **Location**: `src/app/dashboard/actions/transaction-actions.ts`, `account-actions.ts`, `budget-actions.ts`, `goal-actions.ts`, `import-actions.ts`, `investments/actions.ts`.
- **Wrong Formula / Behavior**: `parseFloat("1,234.56") === 1` and `parseFloat("12,34,567.89") === 12`. JavaScript's native `parseFloat` stops parsing upon encountering the first thousands comma separator. Users submitting amounts formatted with commas suffered severe data corruption.
- **Correct Formula**: 
  ```ts
  parseUserAmount(val: string | number): number
  ```
  Strips all currency symbols (`$`, `Rs.`, `₹`, `€`, `£`), determines decimal format (handling both Western comma thousands and European comma decimals), strips commas, and produces a valid positive float.
- **Unit Test Proving Fix**: `src/lib/financial.test.ts` lines 86–122 (tests for Western thousands, South Asian lakh separators, currency prefixes, European decimals, empty/whitespace strings).

### Issue 3.2: Floating-Point Accumulation Drift in Totals
- **Location**: `src/app/dashboard/reports/page.tsx`, `budgets/planning-client.tsx`, `goals/goals-client.tsx`, `kpi-cards.tsx`, `report-widgets.tsx`.
- **Wrong Formula**: Summing raw major currency floats directly:
  $$\text{Total} = \sum (\text{amount} / 100) \quad \implies 0.1 + 0.2 = 0.30000000000000004$$
- **Correct Formula**: Accumulate in integer minor units (cents / paisa) and only convert to major units upon final presentation:
  $$\text{Total Minor} = \sum \text{amount}_{\text{minor}}, \quad \text{Display} = \frac{\text{Total Minor}}{100}$$
- **Unit Test Proving Fix**: `src/lib/financial.test.ts` lines 20–48 (verifies `toMinorUnits(19.99) === 1999` and that cumulative integer additions avoid IEEE-754 precision leakage).

### Issue 3.3: Transfer Legs Polluting Income & Expense Totals
- **Location**: `src/components/dashboard/widgets/report-widgets.tsx`, `category-spending-widget.tsx`, `chart-widgets.tsx`, `kpi-cards.tsx`, `summary-widget.tsx`, `cash-flow-widget.tsx`, `reports/page.tsx`.
- **Wrong Formula**:
  Checking only `t.amount > 0` or omitting `Boolean(t.transferGroupId)`. A transfer credit leg has `amount > 0` and was incorrectly tallied as user income; a transfer debit leg has `amount < 0` and was tallied as category expense.
- **Correct Formula**:
  Explicitly filter out transfer transactions from income, expense, and category aggregates:
  ```ts
  if (t.type === 'transfer' || Boolean(t.transferGroupId)) return;
  ```
- **Unit Test Proving Fix**: `src/lib/financial.test.ts` lines 49–72 and `src/lib/transaction-utils.test.ts`.

### Issue 3.4: Timezone Month-End Off-by-One Drift
- **Location**: `src/app/dashboard/budgets/page.tsx`, `reports/page.tsx`, `kpi-cards.tsx`, `report-widgets.tsx`.
- **Wrong Formula**: 
  `new Date(year, month, 1)` and `new Date(year, month + 1, 0)` evaluated in server local time. If the server is in UTC+05:45 (Nepal) or UTC-05:00 (EST), month boundaries shifted 5–6 hours relative to Supabase UTC timestamps, dropping transactions made on the 1st or 31st of the month.
- **Correct Formula**:
  Enforce strict UTC timestamps:
  ```ts
  const start = new Date(Date.UTC(year, month, 1, 0, 0, 0, 0));
  const end = new Date(Date.UTC(year, month + 1, 0, 23, 59, 59, 999));
  ```
- **Unit Test Proving Fix**: `src/lib/financial.test.ts` lines 215–233 (`getUTCMonthRange produces exact start and end timestamps`).

### Issue 3.5: Recurring Transaction Anchor-Day Drift & Leap Years
- **Location**: `src/app/api/cron/process-recurring/route.ts`.
- **Wrong Formula**: Setting `d.setMonth(d.getMonth() + 1)` on `Jan 31` rolls into March; clamping to previous month end permanently corrupted the schedule to the 28th for all subsequent months.
- **Correct Formula**: Preserve original `anchorDay = startDate.getUTCDate()`:
  ```ts
  calculateNextRecurringDate(currentDate, frequency, startDate)
  ```
  Jan 31 -> Feb 28 (or Feb 29 on leap year) -> Mar 31 -> Apr 30 -> May 31.
- **Unit Test Proving Fix**: `src/lib/financial.test.ts` lines 174–214.

### Issue 3.6: Savings Rate Division by Zero and Negative Cash Flow
- **Location**: `src/app/dashboard/reports/page.tsx`, `report-widgets.tsx`.
- **Wrong Formula**: `(savings / income) * 100` resulted in `NaN` or `Infinity` when income was $0.
- **Correct Formula**:
  ```ts
  calculateSavingsRate(incomeCents, expensesCents, { clamp: true })
  ```
  Returns `0` when income is 0 or negative; accurately handles overspending.
- **Unit Test Proving Fix**: `src/lib/financial.test.ts` lines 123–145.

---

## 4. Design Inconsistencies Unified

### 4.1 Color System & Tokens
- **Before**: Inconsistent blues and greens hardcoded across components (`#2563FF`, `#2563eb`, `#10b981`, `#818CF8`, `#34D399`) alongside invalid `hsl(var(--muted-foreground))` CSS rules.
- **After**: Unified under the application design tokens defined in `src/app/globals.css`:
  - **Primary Brand / Chart 1**: `var(--primary)` / `var(--chart-1)` (`#5B8CFF`)
  - **Success / Income**: `#10B981` (`text-emerald-500`, `bg-emerald-500/10`)
  - **Danger / Expense**: `#EF4444` (`text-rose-500`, `bg-rose-500/10`)
  - **Transfer Deduction**: `#F97316` (`text-orange-500`, `bg-orange-500/10`)
  - **Muted / Borders**: `var(--border)`, `var(--muted)`
  - **Default Accent Preference**: Updated from `#2563eb` to `#5B8CFF` in `DEFAULT_PREFERENCES`.

### 4.2 Chart & Widget Alignment
- **Before**: Goal donuts in `goal-widget.tsx` and `goal-card-item.tsx` used hardcoded `#2563FF` and `rgba(255,255,255,0.05)` track fill, making uncompleted rings nearly invisible in Light Mode (`--background: #F0EFEA`).
- **After**: Replaced with `var(--primary, #5B8CFF)` and `var(--border)` for high-contrast rendering in both Light Editorial and Dark Cinematic Luxury themes.
- **Before**: Cash flow widget clamped negative monthly balances to 0.
- **After**: Displays authentic net balance trajectory below the baseline with proper tabular numbers (`.font-numbers`).

### 4.3 Investment Suite Layout & Typography Alignment
- **Before**:
  - The `/dashboard/investments` suite used a serif font (`font-serif font-normal`), rendering Georgia/Times New Roman headers in the middle of an Inter sans-serif UI.
  - Lacked the standard sticky dashboard header (`h-16 border-b border-border`) with `GlobalSearch`, `NotificationDropdown`, and `ProfileDropdown`.
  - Lacked the standard responsive outer container (`max-w-7xl 2xl:max-w-[1600px] px-4 sm:px-6 lg:px-8 py-6 md:py-8`), causing layout and margin misalignment.
  - Sub-navigation tabs used solid electric blue buttons (`bg-primary text-primary-foreground shadow-sm shadow-primary/20`) with rounded-xl, clashing with the segmented pill tabs used across `Reports` and `Budgets`.
  - Sub-indices and top gainers/losers showed `0` and `+0.00%` due to key mismatches with the ShareHub Nepal API.
  - NEPSE Index card had an oversized blur glow orb not present anywhere else in FinSpace.
- **After**:
  - Unified typography: Inter sans-serif (`font-semibold tracking-tight text-foreground mb-1`) with clean subtitle.
  - Wrapped all investment routes in `InvestmentsLayout` and `InvestmentsShell` with the standard sticky top header and responsive container.
  - Standardized segmented pill tabs (`bg-muted/60 p-1 rounded-xl border border-border/60` with `bg-background text-foreground shadow-xs border border-border/80` active state).
  - Cleaned card tokens to standard FinSpace `Card` components without non-standard blur effects.
  - Live, accurate NEPSE data mapped from ShareHub for sub-indices, telemetry breadth, and stock movers.

---

## 5. Files Deleted, Moved, or Flagged

### 5.1 Relocated Files
- `apply_migration.js` $\to$ `scripts/legacy/apply_migration.js`  
  *Reason*: One-off root script manually executing migration `0007_material_sphinx.sql`. Moved to `scripts/legacy` to clean the repository root while preserving history.
- `create_dashboard.js` $\to$ `scripts/legacy/create_dashboard.js`  
  *Reason*: One-off root script creating the `dashboard_layouts` table. Moved to `scripts/legacy`.

### 5.2 Deleted Files & Directories
- `.eslintrc.json` (Deleted)  
  *Proof of Non-Use*: ESLint 9 uses flat config `eslint.config.mjs`. All custom rules from `.eslintrc.json` are present in `eslint.config.mjs`. Verified build and lint run with 0 errors without `.eslintrc.json`.
- `src/components/landing` (Removed empty directory)
- `src/components/dashboard/shared` (Removed empty directory)
- `src/components/dashboard/layouts` (Removed empty directory)

### 5.3 Files Flagged "Needs My Decision"
- `glob` in `package.json` devDependencies: Not currently referenced in `src/` or `scripts/`. Retained safely in devDependencies to avoid breaking any implicit external CLI workflow; recommend user review for deletion if not used in external pipelines.

---

## 6. Markdown & Documentation Changes

| File | Changes Made & Justification |
| :--- | :--- |
| `README.md` | Replaced default Next.js boilerplate with comprehensive documentation: platform overview, full feature breakdown, tech stack table, calculation & accounting conventions, environment setup, database migration commands, available scripts, and full project structure tree. |
| `.gitignore` | Fixed `.env*` rule that was inadvertently ignoring `.env.example`. Un-ignored `!.env.example` while preserving strict protection over real `.env` and `.env.local` files. |
| `eslint.config.mjs` | Removed redundant root script ignores (`apply_migration.js`, `create_dashboard.js`) now handled under `scripts/**`. |

---

## 7. Remaining Risks & Recommended Next Steps

1. **Plaid Integration**: Plaid routes (`/api/plaid/*`) and service stubs (`src/lib/services/plaid-service.ts`) are currently scaffolding awaiting user Plaid Sandbox/Production credentials. All imports and types are clean.
2. **Cron Scheduler Deployment**: Ensure `CRON_SECRET` is set in production deployment settings (e.g., Vercel Cron or Supabase pg_cron) to securely authorize `/api/cron/process-recurring`.
3. **Database Migration Sync**: Before launching with a fresh database, execute `npx tsx scripts/migrate-db.ts` to apply all migrations in `supabase/migrations/`.

---

## 8. Exact Commands to Run, Build, and Test

```bash
# 1. Install dependencies
npm install

# 2. Run unit tests (Vitest)
npm test

# 3. Run ESLint validation
npm run lint

# 4. Typecheck codebase
npx tsc --noEmit

# 5. Production Next.js build
npm run build

# 6. Start production server
npm run start

# 7. Start local development server
npm run dev
```

---

## 9. Addendum — Phase 11 AI Layer Re-verification (2026-11-22)

This report's findings remain historical record. Since execution, the platform migrated to the decoupled FastAPI architecture (Phase 1 migration complete) and shipped the **AI Finance & Expense Intelligence layer** (Phase 11). Re-verification at that point:

- 88 → **107** frontend unit tests passing; **95** backend pytest passing; ESLint/TypeScript/Ruff clean; production build verified.
- §7 risk 3 (migration sync) superseded: migrations now run through `scripts/migrate-db.ts` with a `_migrations` ledger; `0015_ai_intelligence.sql` (pgvector + 6 AI tables, all RLS'd) applied and live-verified.
- New AI surfaces follow §4's unified tokens exactly (see [design.md §12](design.md)); no new colors, fonts, or components were introduced.
- Live performance benchmarks re-run after the AI layer landed: core endpoint medians unchanged (transactions ~170ms, accounts/categories ~5ms cached) — AI work is off the hot path (BackgroundTasks).
