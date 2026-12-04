# Responsive Audit Inventory

Generated for **FinSpace** (`finance-app` v0.1.0) on branch `fix/responsive-audit`.

## 1. Detected Stack

- **Framework & Router:** Next.js `16.4.6` (App Router + Turbopack, React `19.3.0`, Server Components + Client Components)
- **Session & Route Guard:** `src/proxy.ts` → `src/utils/supabase/middleware.ts` (Supabase Auth JWT via `@supabase/ssr`)
- **Backend API:** FastAPI (`http://localhost:8000`) + Supabase PostgreSQL
- **CSS & Design System:** Tailwind CSS v4 (`@tailwindcss/turbopack`), `src/app/globals.css`, `src/app/shadcn-tailwind.css` (vendored shadcn v4.23.0 + `@base-ui/react` `1.8.0`), `tw-animate-css`
- **UI / Motion / Charts:** `lucide-react`, `framer-motion` v14, `recharts` v3, `@dnd-kit`, `sonner`, `vaul`, `next-themes`
- **Image Components:** `next/image` (`<Image>`), inline `<svg>`, `<img>` (check `CompanyLogo` / `AvatarImage`)

## 2. Extracted Breakpoints & Media Queries

### CSS / Tailwind Breakpoints
| Token / Query | CSS Width / Condition | Source |
|---|---|---|
| `min-[380px]` | `>= 380px` | `DashboardDateFilter.tsx`, `ProfileDropdown.tsx`, `AppearanceForm.tsx` |
| `sm:` / `max-sm:` | `640px` (`< 640px` / `>= 640px`) | Global Tailwind v4 + `globals.css` (`pb-safe`) |
| `md:` / `max-md:` | `768px` (`< 768px` / `>= 768px`) | Tailwind v4 across pages, `design-system/page.tsx` |
| `lg:` / `max-lg:` | `1024px` (`< 1024px` / `>= 1024px`) | Shell switch (`MobileNav` `<1024px` vs `Sidebar`/`TopNav` `>=1024px`), `SettingsLayoutShell` |
| `xl:` | `1280px` | `TopNav` (4+More vs all 8 items), `OnboardingFlow` (live preview aside), `landing-client.tsx` |
| `2xl:` | `1536px` | `TopNav`, `SettingsLayoutShell`, `ProfileLayoutShell`, `InvestmentsShell`, `OnboardingFlow` |
| `@container/card-header` | Container query | `src/components/ui/card.tsx` |
| `@media (pointer: coarse)` | Touch input | `src/app/globals.css` (`min-height: 44px`, `min-width: 44px` on icon buttons) |
| `@media (prefers-reduced-motion: reduce)` | Reduced motion | `src/app/globals.css`, `src/app/shadcn-tailwind.css` |

### JavaScript `matchMedia` / `innerWidth` Breakpoints
| Query / Check | Breakpoint | File |
|---|---|---|
| `(max-width: 639px)` | `639px` / `640px` | `DashboardDateFilter.tsx`, `chart-widgets.tsx`, `quick-add-bar.tsx` |
| `(min-width: 1024px)` | `1024px` | `src/hooks/use-viewport.ts` (`useIsDesktopViewport`) |
| `(max-width: 1023px)` | `1023px` / `1024px` | `src/app/dashboard/dashboard-client.tsx` |
| `window.innerWidth < 1024` | `1024px` | `src/app/dashboard/ious/ious-client.tsx` |
| `(prefers-reduced-motion: reduce)` | Motion media | `src/components/transactions/quick-add-bar.tsx` |

**Breakpoint Boundary Widths to Test:**
- `379, 380, 381`
- `639, 640, 641`
- `767, 768, 769`
- `1023, 1024, 1025`
- `1279, 1280, 1281`
- `1535, 1536, 1537`
- **In-between zones:** `480, 700, 900, 1150`

---

## 3. Full Route & State Inventory

| Route | Type | Auth | States to Test | Notes |
|---|---|---|---|---|
| `/` | Static/RSC (unauth landing) | Public (redirects if auth) | Default (unauth), Mobile hamburger menu open, Workspace tabs (`NEPSE Suite`, `Budgets & Cycles`, `Savings Goals`, `Overview`), Light & Dark theme, Sticky header scrolled | Marketing hero + product screenshots + footer links |
| `/login` | Static/RSC | Public | Default, Validation error (`?error=...` / empty submit), Light & Dark theme, Mobile keyboard focus | Split auth layout (`AuthSplitLayout`) |
| `/signup` | Static/RSC | Public | Default, Validation error, Light & Dark theme, Mobile keyboard focus | Split auth layout (`AuthSplitLayout`) |
| `/forgot-password` | Static/RSC | Public | Default, Submitted/error banner, Light & Dark theme | Split auth layout |
| `/update-password` | Static/RSC | Public/Recovery | Default, Validation error, Light & Dark theme | Split auth layout |
| `/help` | Static/RSC | Public | Default, Category pills filter, Search filter + clear, FAQ accordion expanded, Quick guide dialog open, Contact support form validation error, Light & Dark | Also reached by `/dashboard/help` redirect |
| `/privacy` | Static/RSC | Public | Default, Light & Dark theme | Editorial legal document + footer links |
| `/terms` | Static/RSC | Public | Default, Light & Dark theme | Editorial legal document + footer links |
| `/design-system` | Client showcase | Public | Default, Mobile nav sheet open, Dialog open, Profile dropdown open, Select open, Toast shown, Light & Dark | Component showcase |
| `/not-found` (e.g. `/dashboard/does-not-exist`) | Error/Fallback | Auth (or fallback) | Default, Light & Dark | Renders `src/app/not-found.tsx` when authenticated |
| `/welcome` | Redirect | Auth | Redirect check → `/onboarding/welcome` | Legacy redirect |
| `/onboarding/[step]` (`welcome`, `currency`, `budget-cycle`, `accounts`, `categories`, `privacy`, `quick-add`, `done`) | Dynamic param (`[step]`) | Auth (`?replay=1`) | All 8 steps (`welcome`, `currency`, `budget-cycle`, `accounts`, `categories`, `privacy`, `quick-add`, `done`), Quick-add parsed preview, Light & Dark | Uses `OnboardingFlow` + live preview aside (`xl:`) |
| `/dashboard` | App RSC + Client | Auth | Default (Sidebar collapsed/expanded, TopNav mode if toggled), Mobile `More` bottom sheet open, Add Transaction sheet open, Mobile Customize sheet open (`lg` below) / Edit layout mode (`lg+`), Date filter popover open, Global Search dialog open, Notification dropdown open, Profile dropdown open, Floating AI Assistant popover/drawer open, Privacy mask toggled, Light & Dark | Core modular 12-column widget dashboard + Recharts |
| `/dashboard/transactions` | App RSC + Client | Auth | `history` tab (default), `recurring` tab, `presets` tab (`?tab=presets` / `/dashboard/presets` redirect), Quick-add bar expanded + parsed preview, Filter panel expanded, Add/Edit Transaction sheet open, Scan Receipt dialog open, Import CSV dialog open, Bulk selection bar active, Light & Dark | Complex toolbar, table/cards, sheets |
| `/dashboard/budgets` | App RSC + Client | Auth | Default (`budgets` view + cycle pace bar), Create/Edit Budget dialog/sheet open, Tab variations, Empty/populated states, Light & Dark | Progress bars, category envelopes |
| `/dashboard/goals` | App RSC + Client | Auth | Default, Add Goal sheet open, Goal deposit/edit sheet open, Status filter tabs, Light & Dark | Milestone progress cards |
| `/dashboard/ious` | App RSC + Client | Auth | Default, Add IOU sheet open, Split-to-IOU / Repayment / Reminder / Forgive dialogs, Mobile vs desktop drawer/panel (`innerWidth < 1024`), Light & Dark | People & IOUs tracker |
| `/dashboard/accounts` | App RSC + Client | Auth | Default, Add/Edit Account dialog/sheet open, Archived toggle/tab, Light & Dark | Account cards & balance totals |
| `/dashboard/reports` | App RSC + Client | Auth | Default (charts + metrics), Date filter changed, AI Reports / Forecast tabs/sections, Light & Dark | Recharts analytics + AI narrative |
| `/dashboard/assistant` | App RSC + Client | Auth | Default (empty/history chat), Prompt submission/composer focus, Light & Dark | Standalone AI Finance Assistant |
| `/dashboard/investments` | App RSC + Client | Auth | Default (NEPSE index + sub-indices ribbon + breadth + screener table), Quick Stock Search dialog open, Screener sort/filter, Light & Dark | Complex financial telemetry + table |
| `/dashboard/investments/portfolios` | App RSC + Client | Auth | Default (donut charts + holdings table), Create portfolio / Buy-Sell stock dialog open, Light & Dark | Recharts donuts + holdings |
| `/dashboard/investments/watchlists` | App RSC + Client | Auth | Default, Add symbol / watchlist controls, Light & Dark | Watchlist table/cards |
| `/dashboard/investments/ipo` | App RSC + Client | Auth | Default, IPO tabs/filters, Light & Dark | IPO calendar & status |
| `/dashboard/investments/stocks/[symbol]` | Dynamic param (`[symbol]`) | Auth | Real symbol (`NABIL`), secondary symbol (`NTC` or `SHIVM` / longest name symbol), missing/unknown symbol (404 check), Chart timeframe tabs (`1M`/`1Y`/area vs line), Buy/Sell dialog open, Light & Dark | Stock detail + Recharts price chart + fundamentals |
| `/settings` | App RSC + Client | Auth | Default (General Settings form), Mobile horizontal tab strip, Sidebar collapsed/expanded (`lg+`), Light & Dark | Form + dense controls |
| `/settings/appearance` | App RSC + Client | Auth | Default, Theme/Accent/Compact/Nav placement previews, Light & Dark | Appearance controls |
| `/settings/dashboard-preferences` | App RSC + Client | Auth | Default, Light & Dark | Widget/landing preferences |
| `/settings/financial-preferences` | App RSC + Client | Auth | Default, Budget cycle config, Currency/formatting selects, Light & Dark | Financial engine settings |
| `/settings/categories` | App RSC + Client | Auth | Default, Add/Edit category form, Light & Dark | Category envelopes |
| `/settings/connected-accounts` | App RSC + Client | Auth | Default, Light & Dark | Bank/provider sync |
| `/settings/notifications` | App RSC + Client | Auth | Default, Toggles & quiet hours, Light & Dark | Notification preferences |
| `/settings/privacy-security` | App RSC + Client | Auth | Default, Delete account modal/confirm check (do not submit!), Light & Dark | Security & danger zone |
| `/settings/data-export` | App RSC + Client | Auth | Default, Light & Dark | CSV/JSON export cards |
| `/profile` | App RSC + Client | Auth | Default, Light & Dark | Profile overview cards + `/profile/*` redirects to `/settings/*` |
| `/profile/personal-information` | App RSC + Client | Auth | Default, Avatar crop dialog (if triggered), Form validation, Light & Dark | Personal info form |

## 4. Navigation & Static Link Discovery

- Public landing header & footer links: `/`, `#experience`, `#features`, `#security`, `/help`, `/login`, `/signup`, `/privacy`, `/terms`
- Auth pages cross-links: `/login` ↔ `/signup` ↔ `/forgot-password` ↔ `/update-password`
- Authenticated Sidebar / TopNav / MobileNav links:
  - `/dashboard`, `/dashboard/investments`, `/dashboard/transactions`, `/dashboard/budgets`, `/dashboard/goals`, `/dashboard/ious`, `/dashboard/reports`, `/dashboard/accounts`, `/settings`, `/help`, `/profile`
- Investments sub-navigation (`InvestmentNavHeader`):
  - `/dashboard/investments`, `/dashboard/investments/portfolios`, `/dashboard/investments/watchlists`, `/dashboard/investments/ipo`, `/dashboard/investments/stocks/[symbol]`
- Settings secondary navigation (`settingsTabs`):
  - `/settings`, `/settings/appearance`, `/settings/dashboard-preferences`, `/settings/financial-preferences`, `/settings/categories`, `/settings/connected-accounts`, `/settings/notifications`, `/settings/privacy-security`, `/settings/data-export`
- Redirects verified in code:
  - `/welcome` → `/onboarding/welcome`
  - `/dashboard/help` → `/help`
  - `/dashboard/presets` → `/dashboard/transactions?tab=presets`
  - `/profile/profile-information` → `/profile/personal-information`
  - `/profile/{appearance,categories,connected-accounts,dashboard-preferences,data-export,financial-preferences,notifications,privacy-security}` → `/settings/*`
