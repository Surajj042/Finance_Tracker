# Engineering Rules & Architectural Conventions

## FinSpace Codebase Standards

---

### 1. Core Engineering Principles

1. **Security by Default**: Every database mutation and query MUST verify user ownership. Never rely exclusively on client-side parameters.
2. **Deterministic Arithmetic**: Never store floating-point currency in the database. Perform all financial math in integer minor units (cents / paisa).
3. **Atomic State Mutations**: Multi-table updates (e.g., creating a transaction and adjusting account balance, or executing a stock sale) MUST execute within a database transaction (`db.transaction`).
4. **Zero Client Secret Leaks**: Server secrets (`DATABASE_URL`, `CRON_SECRET`, `SUPABASE_SERVICE_ROLE_KEY`, `SHAREHUB_API_KEY`, `GEMINI_API_KEY`, `PLAID_SECRET`) must never be prefixed with `NEXT_PUBLIC_` or imported into client components.
5. **Strict TypeScript & Zod Validation**: All inputs across Server Actions and Route Handlers must be parsed and sanitized with Zod schemas.
6. **No Breaking Placeholders**: Every feature, form, button, and navigation link must be functional, error-handled, and provide user feedback (toasts, loading spinners, optimistic UI).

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

#### 2.3 Server Actions Architecture
- Server Actions must declare `'use server'` at the top of the file or function scope.
- Always parse incoming `FormData` or arguments using the appropriate Zod schema from `@/lib/schemas`.
- Handle revalidation cleanly: call `revalidatePath('/target-route')` after successful database mutations.
- Throw explicit, sanitized error messages or return structured result objects `{ success: boolean, error?: string }`.

#### 2.4 React 19 `cache()` for Request Deduplication
- Wrap authentication and user getters with React's `cache()` to eliminate duplicate calls across the Server Component render tree:
  ```ts
  import { cache } from 'react';
  
  export const getCurrentUser = cache(async (): Promise<User | null> => {
    // Authenticates user once per request
  });
  ```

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
  - The API service (`src/lib/services/sharehub-service.ts`) must support both tiers.
  - If `SHAREHUB_API_KEY` is configured in environment variables, use the commercial endpoint `https://sharehubnepal.com/data/api/v1/nepse-data` with Bearer auth and token refresh.
  - If credentials are not supplied or rate-limited, fail over seamlessly to public endpoints (`/live/api/v2/nepselive/home-page-data` and `/data/api/v1/security/mini-screener`).
- **Cache Strategy & Rate-Limit Prevention**:
  - During NEPSE Trading Hours (Sun–Thu, 11:00 AM – 3:00 PM NPT): Cache live market data for **25–30 seconds**.
  - Outside Trading Hours (evenings, weekends, holidays): Cache market data for **5–10 minutes**.
  - Cache results in server-side memory or Next.js `unstable_cache` with tags `['nepse-live', 'nepse-market']`.
- **Company Logos**:
  - Use company logo URLs from Arthakendra CDN (`https://cdn.arthakendra.com/...`).
  - Always implement an `onError` fallback to a styled ticker initials badge (e.g., `NABIL` -> `NA`).

---

### 5. Database & ORM Rules (Drizzle ORM & PostgreSQL)

#### 5.1 IDOR Prevention (Mandatory Ownership Verification)
- **Rule**: Every query or mutation modifying an entity MUST enforce `eq(table.userId, user.id)` or verify portfolio ownership.
- Never rely on an entity ID alone:
  ```ts
  // CORRECT:
  await db.update(portfolios)
    .set({ name })
    .where(and(eq(portfolios.id, portfolioId), eq(portfolios.userId, user.id)));

  // FORBIDDEN (Vulnerable to IDOR):
  await db.update(portfolios).set({ name }).where(eq(portfolios.id, portfolioId));
  ```

#### 5.2 Supabase Connection Pooler Configuration
- Supabase Transaction Pooler runs on port `6543`. Prepared statements are not supported in transaction pool mode.
- Set `prepare: false` in the database client configuration:
  ```ts
  const queryClient = globalThis._postgresClient || postgres(process.env.DATABASE_URL!, {
    prepare: false,
    max: 10,
    idle_timeout: 20,
    connect_timeout: 10,
  });

  if (process.env.NODE_ENV !== 'production') {
    globalThis._postgresClient = queryClient;
  }
  ```

#### 5.3 Database Transactions for Ledger Consistency
- Operations modifying portfolio holdings and cash balances simultaneously must execute within `db.transaction(async (tx) => ...)`.

#### 5.4 Mandatory Row Level Security (RLS)
- Every table created in PostgreSQL MUST have RLS enabled with explicit `SELECT`, `INSERT`, `UPDATE`, and `DELETE` policies matching `auth.uid() = user_id`.

---

### 6. Profile Settings & Preferences Engineering Rules

#### 6.1 Dual-Write Synchronization Pattern
- User preferences must synchronize seamlessly between fast HTTP request cookies (`finspace_ui_prefs`) and permanent storage in `profiles.preferences` (PostgreSQL JSONB column).
- Cookie writes allow instant SSR theme/accent/navigation hydration without extra database round trips.
- Database writes preserve user preferences across different browsers and devices.

#### 6.2 Appearance Live Preview & Revert Rule
- When a user modifies themes, accent colors, or navigation placement in `/profile/appearance`:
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

### 9. All-Inclusive Goal Mode Execution Checklist & Verification Protocol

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
