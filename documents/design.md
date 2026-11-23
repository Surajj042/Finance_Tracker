# Design System & UI/UX Specifications

## FinSpace — "Editorial Cinematic Luxury"

---

### 1. Aesthetic Identity & Design Philosophy

The FinSpace design language is defined as **Editorial Cinematic Luxury**. Unlike conventional financial dashboards that are either utilitarian, clinical, or cluttered with promotional banners, FinSpace treats personal wealth management with the reverence of a luxury magazine editorial or private banking salon.

#### Core Tenets
1. **Calm Authority**: Muted neutral backgrounds with crisp typography and deep contrasts evoke security and permanence.
2. **Tactile Interaction**: Subtle lift states (`.hover-lift`), smooth cubic-bezier transitions (`250ms cubic-bezier(0.25, 0.1, 0.25, 1)`), and soft borders provide physical depth.
3. **Typography-First Financial Hierarchy**: Distinct font choices delineate storytelling (editorial serif) from operational data (clean sans) and financial figures (strictly tabular numeric).
4. **Adaptive Density**: User-selectable layout densities (Standard vs. Compact) ensuring that both high-volume traders and casual budgeters enjoy optimal information density.
5. **Zero Visual Noise**: No superfluous borders, harsh shadows, or distracting badges; functional data is emphasized through subtle tinting and clear alignment.

---

### 2. Typography System

FinSpace employs a three-tier typography hierarchy:

```mermaid
flowchart TD
    A[Typography Architecture] --> B[Editorial Display: Playfair Display]
    A --> C[Application UI: Inter]
    A --> D[Financial Data: Tabular Numbers]
    B --> B1[Landing Page Headlines, Hero Narratives, Section Headers]
    C --> C1[Navigation, Labels, Dialogs, Form Inputs, Badges]
    D --> D1[Balances, Table Amounts, KPI Counters, Chart Tooltips, NEPSE Stock Prices]
```

| Font Family | Scope & Application | Implementation | Key Properties |
| :--- | :--- | :--- | :--- |
| **Playfair Display** | High-impact headings, editorial narrative sections, landing hero text. | `next/font/google` (`Playfair_Display`) | Weights: 400, 500, 600, 700; classic serif elegance. |
| **Inter** | Primary interface font: body copy, buttons, badges, navigation items, tooltips. | `next/font/google` (`Inter`), `--font-sans` | Weights: 400, 500, 600, 700; high legibility at micro-sizes. |
| **Tabular Numbers** | All monetary amounts, transaction tables, dates, LTPs, and metric counters. | CSS class `.font-numbers` / `tabular-nums` | Monospaced digits prevent visual layout jitter during numerical updates. |

---

### 3. Color Tokens & Semantic Palettes

FinSpace features two core themes—**Editorial Luxury (Light)** and **Dark Cinematic Luxury (Dark)**—enhanced by a dynamic accent color engine.

#### 3.1 Color Tokens Table

| Semantic Token | Light Mode ("Editorial Luxury") | Dark Mode ("Dark Cinematic") | Semantic Intent |
| :--- | :--- | :--- | :--- |
| `--background` | `#F0EFEA` (Warm Linen Paper) | `#080A0F` (Deep Obsidian Void) | Page canvas background |
| `--foreground` | `#17191E` (Crisp Charcoal Black) | `#F5F5F2` (Soft Ivory White) | Primary text and headings |
| `--card` | `#FFFFFF` (Pure Studio White) | `#10141D` (Elevated Charcoal Slate)| Widget & card background |
| `--card-foreground` | `#17191E` | `#F5F5F2` | Text inside cards |
| `--primary` | Dynamic (`#5B8CFF` Default) | Dynamic (`#5B8CFF` Default) | Interactive accents, active pills, links |
| `--primary-foreground` | `#FFFFFF` | `#FFFFFF` | Text on primary elements |
| `--secondary` | `#E5E4DE` (Muted Warm Stone) | `#171D28` (Subtle Slate Tint) | Secondary action backgrounds |
| `--muted` | `#E5E4DE` | `#171D28` | Inactive tabs, disabled states |
| `--muted-foreground` | `#646875` (Balanced Slate Grey) | `#A6ACB8` (Muted Metallic Silver) | Supporting descriptions, helper labels |
| `--border` | `#DDE2E8` (Fine Line Grey) | `#171D28` (Subtle Dark Slate) | Card outlines, dividers, table borders |
| `--destructive` | `#EF4444` (Vibrant Crimson) | `#EF4444` (Vibrant Crimson) | Deletion, negative delta, error states |
| `--market-gain` | `#10B981` (Emerald Green) | `#10B981` (Emerald Green) | Positive stock gain, market advance |
| `--market-loss` | `#EF4444` (Crimson Red) | `#EF4444` (Crimson Red) | Negative stock loss, market decline |

#### 3.2 Chart & Data Visualization Tokens

```css
--chart-1: #5B8CFF; /* FinSpace Blue (Cash Flow / Primary) */
--chart-2: #38BDF8; /* Sky Blue (Secondary Assets / Commercial Banking) */
--chart-3: #818CF8; /* Indigo (Investments & Hydropower) */
--chart-4: #34D399; /* Mint Emerald (Income & Positive Delta) */
--chart-5: #F472B6; /* Soft Rose (Discretionary & Insurance) */
```

#### 3.3 Dynamic User Accent Injection
Users can personalize their primary brand accent color from their profile settings (e.g., `#2563eb`, `#10b981`, `#8b5cf6`, `#f59e0b`, `#ec4899`, `#6366f1`). The root layout dynamically injects these properties on the server without client-side flash.

---

### 4. Layout Frameworks & Responsive Grid

#### 4.1 Dual Navigation Architecture
- **Collapsible Sidebar Mode (Default Desktop)**: `w-64` expanded, `w-[68px]` collapsed with tooltips.
- **Top Navigation Mode**: `h-16` horizontal bar fixed across viewport header.
- **Mobile Navigation**: Fixed bottom dock on mobile viewports (`md:hidden`) with touch targets for Dashboard, Transactions, Investments, Budgets, and Profile.

#### 4.2 12-Column Modular Widget Grid
- Small (`col-span-12 md:col-span-4`): 1/3 row.
- Medium (`col-span-12 md:col-span-6`): 1/2 row.
- Large (`col-span-12 md:col-span-8`): 2/3 row.
- Full (`col-span-12`): Full row.

#### 4.3 Layout Density Modes
- **Standard Mode**: `p-6` (24px) padding, standard line heights.
- **Compact Mode**: `p-4` (16px) padding, compressed table cell heights (`py-2`), tighter grid gaps.

---

### 5. Motion, Physics & Micro-Interactions

#### 5.1 Hover Lift State (`.hover-lift`)
Interactive cards, stock tickers, and buttons elevate smoothly on hover:
```css
.hover-lift {
  transition: transform 250ms cubic-bezier(0.25, 0.1, 0.25, 1),
              box-shadow 250ms cubic-bezier(0.25, 0.1, 0.25, 1),
              background-color 250ms ease;
}
.hover-lift:hover {
  transform: translateY(-2px);
  box-shadow: 0 10px 25px -5px rgba(91, 140, 255, 0.15),
              0 8px 10px -6px rgba(0, 0, 0, 0.5);
}
```

#### 5.2 Market Status Pulsing Badge
When NEPSE is active (`marketStatus.isOpen === "OPEN"`), the status badge renders a pulsing emerald dot (`animate-ping`) alongside a solid indicator. When closed, it renders a subtle slate marker.

#### 5.3 Reduced-Motion Enforcement
Full neutralization of animations and layout springs when `html[data-reduced-motion="true"]` is active.

---

### 6. Component Specifications & Design Patterns

#### 6.1 Cards & Containers
- Rounded corners: `0.75rem` (12px rounded).
- Subtle 1px border stroke (`border-border`).
- Elevated dark card background `#10141D` against `#080A0F` canvas.

#### 6.2 Financial & Stock Tables
- Header: Tracked uppercase text (`text-xs uppercase tracking-wider text-muted-foreground`).
- Cell Values: Tabular numeric (`font-numbers` / `tabular-nums`).
- Color coding: Positive stock changes green (`text-emerald-500`), negative stock changes red (`text-rose-500`).

#### 6.3 Slide-Over Sheets (`<Sheet>`)
- Slides smoothly from the right for Add Transaction, Add Goal, Buy/Sell Stock, and Add Holding workflows without disrupting active page state.

---

### 7. Brand Assets & Iconography

- **Brand Logo (`BrandLogo`)**: Upward trajectory vector arrow with modern FinSpace typography.
- **Iconography**: Standard `lucide-react` icons (16px, 20px, 24px).
- **Company Logos**: Official logos loaded from Arthakendra CDN (`https://cdn.arthakendra.com/...`) with fallback circular avatar containing the stock symbol initials.

---

### 8. Settings Suite & Profile UI/UX Specifications (`/profile/*`)

Two-column layout featuring `ProfileSidebar` on the left and full-width form panels on the right:
- Instant feedback toasts via Sonner.
- Live preview for themes and dynamic accent colors with automatic rollback if unmounted unsaved.
- Clean toggle switches for notification alerts.

---

### 9. Dashboard Widget Library & Configuration Dialogs

- **Widget Library Dialog**: Category filter tabs (All, KPIs, Charts, Breakdowns, Activity, Investments, Structure) with visual preview cards and "+ Add to Dashboard" action.
- **Widget Configuration Dialog**: Custom title, metric, size, height, and date range editing.

---

### 10. Legal & Informational Pages UI (`/privacy`, `/terms`)

- Elegant editorial styling using `Playfair Display` headings and `Inter` body text.
- Readable centered container (`max-w-3xl mx-auto py-12 px-6`).

---

### 11. NEPSE Investment Suite UI/UX Specifications (`/dashboard/investments/*`)

#### 11.1 Market Overview Ticker & Breadth Header
- **Market Status Card**: Current NEPSE Index value, absolute change, percentage change, and market status badge (`OPEN` / `CLOSED`).
- **Market Summary KPI Strip**: Turnover (in Lakhs/Crores), Traded Shares, Transactions, Market Breadth (Advancers / Decliners / Unchanged).
- **Sub-Indices Strip**: Sector sub-indices ribbon with intraday sparklines.

#### 11.2 Portfolio Summary Header
- **Portfolio Selector Tabs**: Quick switching between custom portfolios ("Main", "SIP", "Long-term", "Speculative").
- **Valuation Hero Card**: Total Current Value, Overall P&L (% and Rs.), Day's P&L, Total Invested.

#### 11.3 Holdings Table Component
- **Columns**: Logo + Symbol, Sector Badge, Quantity, WAC Avg Buy Price, LTP, Value, Day Change, Total Return, Weight %.
- **Row Actions**: View Stock Detail, "+ Buy More", "- Sell / Trim".

#### 11.4 Stock Detail Page (`/dashboard/investments/stocks/[symbol]`)
- **Hero Banner**: Arthakendra CDN logo, company name, sector, live LTP, point & % change.
- **Interactive OHLCV Chart**: Area or Candlestick chart with interval selectors (`1D`, `1W`, `1M`, `3M`, `6M`, `1Y`, `5Y`, `ALL`).
- **Fundamentals Grid (8 Metric Tiles)**: Today's Range, 52w Range, Market Cap, EPS, P/E, Book Value, P/B, Dividend Yield.
- **Corporate Actions**: Dividend history table and corporate announcements feed.

#### 11.5 Buy / Sell Modal Dialog
- Dynamic Outlay Calculator: Automatically computes subtotal, estimated SEBON fee (0.015%), broker commission, and DP fee (Rs. 25).
- For Sell orders: Previews estimated Capital Gains Tax (CGT 5% or 7.5%) and net receivable amount.

---

### 12. AI Intelligence Surfaces UI/UX (Phase 11, 2026-11-22)

All AI surfaces reuse the existing token system — no new components or palettes were introduced:

| Surface | Location | Pattern |
| :--- | :--- | :--- |
| **Unusual Spending Alerts card** | Dashboard, fixed banner above the widget grid | Rounded-xl card with amber tint (`border-amber-500/30 bg-amber-500/[0.06]`); severity-tinted rows (`destructive/40`, `amber-500/40`, `border` for low); lucide `AlertTriangle`/`Copy`/`TrendingUp` icons; inline `X` dismiss with optimistic state; `animate-in fade-in` entrance. |
| **Flagged transaction indicator** | Transactions table rows | Small `AlertTriangle` (13px, `text-amber-500`) beside the merchant name, `title` tooltip, desktop + mobile lists. |
| **Scan Bill / Receipt dialog** | Transactions header → Dialog | Mirrors `ImportDialog`: dashed dropzone (`border-2 border-dashed border-border rounded-xl bg-card/10`), image preview, `Loader2` spinner during extraction, editable draft form (merchant/amount/date/account/category/notes) with a confidence `Badge`, primary CTA shadow glow. |
| **Auto-Categorize button** | Transaction form sheet, Category field header | Inline text button (`text-xs text-primary hover:underline`) with `Sparkles`/`Loader2` icon; result announced via Sonner toast (`category (confidence% — source)`); category Select is controlled so the suggestion fills in place. |
| **Forecast section** | `/dashboard/reports`, between classic charts and AI reports | `bg-card/20 border-border rounded-2xl` section with primary blur orb; Recharts BarChart (actual `#2563FF` vs forecast `#7c5cff`), tabular `font-numbers` stat cards, trend icons (up=red, down=emerald, flat=muted), budget-alert chips in amber. |
| **AI Reports section** | `/dashboard/reports` | Generate controls (Select + custom date Inputs), saved-report list rows with MD/PDF export ghost buttons, reading view in a Dialog with a dependency-free markdown renderer (headings, bullets, pipe tables, `**bold**`). |
| **AI Finance Assistant** | `/dashboard/assistant` (sidebar + top-nav entry) | Two-column layout (sessions aside `h-[560px]` + chat panel); user bubbles `bg-primary text-primary-foreground rounded-2xl rounded-br-sm`; assistant bubbles `bg-background/70 border-border` with whitespace-pre-wrap and source chips (`text-[11px] rounded-full border-border`); starter prompt grid on empty state; disabled-send loading state. |
