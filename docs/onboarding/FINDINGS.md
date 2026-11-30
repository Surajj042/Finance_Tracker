# Onboarding — Phase 0 Findings

Captured 2026-11-30 before implementation.

## 1. Stack and structure

- **Framework**: Next.js 16.4.6 App Router with React 19.3, TypeScript 5 strict mode, Tailwind CSS v4, Turbopack.
- **Package manager**: npm (`package-lock.json`). Path alias `@/* -> ./src/*`.
- **Routing**: route folders under `src/app`; protected app lives under `/dashboard`, `/settings`, `/profile`. `src/proxy.ts` delegates to `src/utils/supabase/middleware.ts` for session refresh and route protection.
- **Auth**: Supabase Auth (GoTrue) only. `getCurrentUser()` (`src/utils/supabase/server.ts`) is the server-side identity helper. Signup/login live in server actions (`src/app/signup/actions.ts`, `src/app/login/actions.ts`) and currently redirect to `/dashboard`.
- **Data layer**: FastAPI `/api/v1`, accessed only through `src/lib/api/server.ts` (server) and `src/lib/api/client.ts` (browser). No frontend Postgres access.
- **State**: React local state + `PreferencesProvider` context (`src/components/providers/preferences-provider.tsx`), backed by the `finspace_ui_prefs` cookie and `profiles.preferences` JSONB.
- **Forms/validation**: native form state in settings forms, Zod client schemas in `src/lib/schemas.ts`, Pydantic on the backend.
- **Tests**: Vitest + Testing Library (`src/**/*.test.ts[x]`), Playwright (`e2e/`, projects: small phone 320, phone 390, tablet 768). ESLint 9.

## 2. Design system and theme

- **Tokens** (`src/app/globals.css`): warm linen light / obsidian dark; `--background`, `--card`, `--primary` (#5B8CFF default), `--muted`, `--border`, `--radius: 0.75rem`; charts 1–5; density via `data-density`, reduced motion via `data-reduced-motion`. No hard-coded colors should be added.
- **Type**: Inter (sans) from `next/font`; `.font-numbers` for tabular money; editorial headings use the same family with tight tracking in-app (Playfair is landing-only).
- **Primitives**: shadcn-style components over `@base-ui/react` in `src/components/ui` — Button, Input, Select, Card, Sheet, Dialog, Badge, Progress, Tabs, Skeleton, Sonner. Reuse these; no parallel primitives.
- **Icons**: `lucide-react` only.
- **Voice**: short, calm, editorial, second person ("Your money, finally in clear focus"). Avoid exclamation marks and emojis in UI copy.
- **Theme**: `next-themes` with class strategy; `ThemeToggle` exists and is keyboard accessible.
- **Motion**: Framer Motion is already installed (v14). CSS transitions use 250ms cubic-bezier. `prefers-reduced-motion` and `data-reduced-motion` are already neutralised globally.
- **Breakpoints**: Tailwind defaults (`sm 640`, `md 768`, `lg 1024`, `xl 1280`, `2xl 1536`) are used throughout. `useIsDesktopViewport()` is the existing SSR-safe media hook (mobile-first server snapshot).

## 3. Domain and data

- **Money**: integer minor units everywhere (`src/lib/financial.ts`), `MAX_AMOUNT = 20_000_000`; formatting via `src/lib/currency.ts` (`formatMoney`, currency configs, Indian/European/space grouping).
- **Accounts**: `GET/POST /accounts`, types used by the UI: `Bank Account`, `Savings`, `Credit Card`, `Investment`, `Cash`. Balance is signed minor units.
- **Categories**: default 13 categories are seeded by `POST /categories/ensure-defaults`; CRUD via `/categories`.
- **Budgets**: per-category monthly/weekly `GET/POST /budgets`; `src/lib/schemas.ts` validates.
- **Budget cycle**: fully built in `src/lib/budget-cycle.ts` — custom start day 1–31, weekend→Friday shift, live cycle ranges.
- **Privacy mode**: fully built — `privacyMask`, `startInPrivacyMode`, `peekOnHold`, `blurCharts`, cookie + `profiles.preferences.privacy`, global Shift+P toggle.
- **Quick-add**: deterministic natural-language parser in `src/lib/quick-add/parser.ts` (`parseQuickAdd`) with amount/merchant/category/account/date extraction. Already surfaced by the global search and transactions page.
- **Not yet built** (so no onboarding step): hours-worked toggle, virtual round-ups, trip/event tags, smart transfer matching, monthly "Wrapped". IOUs, recurring bills, multi-currency conversion, splits, presets and investments exist but do not need setup.
- **Preferences**: `profiles.preferences` JSONB, merge-patched through `PATCH /profile/preferences`; mirrored to the compact `finspace_ui_prefs` cookie for SSR. Reuse this store — do not add a second one.

## 4. Existing onboarding / empty states

- `src/app/welcome/page.tsx` currently redirects every visitor to `/dashboard`; `welcome-client.tsx` and its 5 step components are unreachable dead code.
- There is no `hasOnboarded` flag and no first-run redirect. `preferences.hasSeenWelcomeTour` is referenced only by the dead welcome actions.
- Decision: replace the dead `/welcome` route with a redirect to the new `/onboarding/welcome`, delete the dead client/steps/actions, and persist progress in `profiles.preferences.onboarding` (versioned object).

## 5. Git hygiene

- Repository is on `main`, with pre-existing uncommitted work across 73 files. **No branch switch or commits were made** to avoid disturbing the user's working tree.
- Commit convention observed: `feat: ...`, `fix: ...`, `refactor: ...`, lowercase, imperative, no scopes.

## Assumptions

1. Only accounts created on/after the onboarding cutover (`2026-11-30T00:00:00Z`) with no ledger data are forced into onboarding. Existing users are grandfathered and can replay from Settings.
2. The primary currency cannot be truly skipped; it is auto-detected from the browser locale and always has a value.
3. Default categories are already seeded at signup, so the category step configures budgets and optional custom categories rather than deleting seeded data.
4. No analytics vendor exists; a single no-op `trackOnboardingEvent()` hook is provided.
