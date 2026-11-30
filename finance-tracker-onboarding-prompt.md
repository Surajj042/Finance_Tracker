# MASTER PROMPT — Finance Tracker Onboarding Pages

> Paste everything below the line into your coding agent (Claude Code, run from the project root).
> Optional one-time setup before running (the agent will also try to do this itself):
> ```
> claude mcp add playwright -- npx @playwright/mcp@latest
> claude mcp add context7 -- npx -y @upstash/context7-mcp
> claude mcp add chrome-devtools -- npx chrome-devtools-mcp@latest
> ```

---

## 0. ROLE AND MISSION

You are a senior product engineer and UI/UX designer embedded in this repository. Your job: **design and build the complete first-run onboarding experience for this finance tracker app**, so that it looks and feels like it was always part of the product.

You do not wait for step-by-step instructions. You **investigate the codebase yourself, infer the conventions, then build**. Ask me a question only if something is truly undiscoverable and blocks progress. If you must assume, assume, write the assumption down in the final report, and keep moving.

Success looks like this: a brand-new user lands in the app, is guided through a short, delightful, skippable setup that actually configures their account (currency, accounts, budget cycle, categories, privacy, etc.), and ends on a populated, ready-to-use dashboard. A returning user never sees it again unless they choose to replay it.

---

## 1. PHASE 0 — RECONNAISSANCE (do this BEFORE writing any code)

Analyze the system thoroughly. Read, don't guess. Produce a short written **Findings Report** (post it in the chat, and save it to `docs/onboarding/FINDINGS.md`) covering:

**1.1 Stack and structure**
- Framework and version (Next.js App Router vs Pages, Vite/React, Vue, Svelte, Flutter, React Native, etc.). Read `package.json`, lockfile, config files, `tsconfig`, folder layout.
- Language (TS/JS), package manager, monorepo or not, path aliases.
- Routing system, layout files, route groups, middleware, and where auth/route guards live.
- State management (Redux, Zustand, Context, TanStack Query, SWR, Pinia, etc.) and data-fetching patterns.
- Backend/API layer, ORM/DB (schema files, migrations), auth provider, and how user records are stored.
- Existing forms stack (react-hook-form, zod, formik, native) and validation conventions.
- Existing test setup (Vitest, Jest, Playwright, Cypress) and lint/format rules (ESLint, Prettier, Biome).

**1.2 Design system and theme (critical — the onboarding must be visually indistinguishable in style from the rest of the app)**
- Extract every design token: colors (light AND dark), typography (families, sizes, weights, line-heights), spacing scale, radii, borders, shadows, blur/glass effects, gradients, z-index scale, breakpoints, motion durations/easings. Look in `tailwind.config.*`, `globals.css`, CSS variables, theme files, `components.json`, styled-system/theme providers.
- Find the existing component library (shadcn/ui, Radix, MUI, Chakra, custom) and **list the reusable components** (Button, Input, Select, Card, Dialog, Sheet/Drawer, Tabs, Progress, Switch, Toast, Skeleton, etc.). Onboarding must reuse them. Do not build parallel versions.
- Detect dark/light mode mechanism (class, data-attribute, `prefers-color-scheme`) and the theme toggle.
- Detect iconography (lucide, phosphor, custom SVG), illustration style, and whether emojis are used in UI copy.
- Detect the **voice and tone** of existing UI copy (formal/casual, terse/friendly) by reading real strings in the app. Onboarding copy must match it.
- Run the dev server and **take screenshots** of 3–4 existing key screens (dashboard, transactions list, a form, settings) at mobile and desktop widths using the Playwright MCP. Study them. These are your visual ground truth.

**1.3 Domain and data**
- Read the data models: users, accounts, transactions, categories, budgets, currencies, settings/preferences.
- Determine **which features exist, which are partially built, and which are not yet built**. I am planning these (check the code and docs/README/TODOs for status):
  1. Core money handling: split transactions, multi-currency, privacy mode
  2. Speed and input polish: natural-language quick-add, command palette, one-tap presets
  3. Behavioral and clarity: custom budget-cycle dates, bill/subscription calendar, hours-worked toggle, virtual round-ups
  4. Everyday utility: IOU/lending tracker, trip/event tags, smart transfer matching
  5. UX and trust: optimistic UI with undo, monthly "Wrapped" recap, interactive empty states
- **Rule:** an onboarding step may configure or introduce a feature only if the feature exists in the code (or I've explicitly flagged it as shipping with this work). For features not yet built, build the onboarding step behind a feature flag / config map so it appears automatically once the feature lands. Never show a step that leads to a dead end.
- Find how user preferences are currently stored (DB column, JSON settings, localStorage) so onboarding writes to the **same place**.

**1.4 Existing onboarding or empty states**
- Search for anything onboarding-like (welcome modals, tours, empty states, `hasOnboarded`-style flags). Extend or replace it cleanly; do not leave dead code.

**1.5 Git hygiene**
- Read `git log` (last ~30 commits) for commit style. Create a feature branch `feat/onboarding`. Commit in small logical steps using the repo's existing commit convention.

> Do not proceed to Phase 1 until the Findings Report is written. If something in the report contradicts this prompt, the codebase wins.

---

## 2. PHASE 1 — TOOLING: SKILLS, MCPs, PLUGINS, REPOS

Before building, equip yourself. For each item: **check whether it's already available first; if not, install/fetch it; verify it's real, maintained, and license-compatible; pin exact versions.** If an install fails or something looks unmaintained/suspicious, skip it and use a lighter alternative. Never add a dependency for something the existing stack already does.

**MCP servers (use whatever's available; install if missing)**
- **Playwright MCP** — run the app, drive it at multiple viewports, take screenshots, test flows. *Mandatory for verification.*
- **Context7 MCP** — fetch current, version-correct docs for whatever libraries this repo uses (framework, UI kit, animation, forms). Use it before writing code against any library API, instead of relying on memory.
- **Chrome DevTools MCP** — Lighthouse, performance traces, console errors, layout shift checks.
- **shadcn/ui MCP** (only if the project uses shadcn) — browse and add components from the registry rather than hand-writing them.
- **Figma MCP** — only if I provide a Figma link. Otherwise skip.

**Skills**
- The **`frontend-design`** skill (from the Anthropic skills repo: `github.com/anthropics/skills`) — install/read it and apply its guidance on distinctive, intentional design, with one constraint: *our existing theme overrides any generic aesthetic suggestion.* Use the skill for composition, hierarchy, and polish, not for changing the brand look.
- Any other skill in `.claude/skills`, `~/.claude/skills`, or installed plugins that is relevant (accessibility, testing, UI review). List which ones you used in the final report.

**Libraries (only if not already present and only if justified; prefer what the repo already has)**
- Animation: use the animation library already in the project; if none, add `motion` (Framer Motion) — CSS-only where sufficient.
- Mobile bottom sheets: `vaul` (or the project's existing Drawer/Sheet component).
- Forms/validation: reuse the repo's existing stack; if none, `react-hook-form` + `zod`.
- Celebration on completion: `canvas-confetti` (tiny, respects reduced motion if gated).
- Swipe/gesture: use the animation library's drag handlers before adding anything new.
- Currency/number formatting: native `Intl.NumberFormat` / `Intl.DisplayNames`. Do not add a library for this.
- Open-source reference repos: you may browse well-known, permissively licensed (MIT/Apache-2.0) onboarding/stepper/wizard examples for **patterns only** (state machines, progress UIs). Do not copy-paste large code; do not import any code with an incompatible or unclear license. Credit anything adapted in code comments and the final report.

---

## 3. PHASE 2 — PRODUCT DESIGN OF THE ONBOARDING

Design the flow from what Phase 0 found. Below is the **target blueprint**; adapt it to reality (drop steps for missing features, merge steps if data is trivially small, reorder if the code suggests a better dependency order). Target: **5–8 steps, under ~90 seconds for an average user**, every step skippable with sensible defaults except the bare minimum (primary currency).

**Step blueprint**

1. **Welcome** — one-line value proposition in the app's voice, a single primary CTA ("Get started"), a quiet "Skip setup" link. Subtle branded motion, nothing heavy.
2. **About you** — display name; optional avatar if the app supports it. (Skip if already collected at signup.)
3. **Currency and region** — primary currency (auto-detected from `Intl`/browser locale, user-overridable, searchable list with currency codes, symbols, and flags only if the app already uses flags). If multi-currency exists, offer "I also use other currencies" with a multi-select. Live preview of how an amount will be formatted (e.g., 1,234.56). Must correctly support currencies with 0, 2, or 3 decimal places and non-Western digit grouping.
4. **Budget cycle** — "When does your month start?" Default is the 1st; allow custom day (e.g., payday). Show a live mini-preview of the resulting cycle dates. (Only if custom cycle dates exist or are being built.)
5. **Accounts** — add cash / bank / wallet / card accounts with name, type, starting balance, and currency. Offer quick-add chips for common types. At least one account is encouraged but skippable (create a default "Cash" account in that case, matching how the app handles first-use).
6. **Categories and budgets** — start from the app's default categories as toggleable chips; let the user rename/add; optionally set a monthly budget per top categories or one overall number. Show remaining-to-allocate feedback.
7. **Recurring bills and subscriptions** — quickly add a few recurring items (name, amount, cadence, next date). Only if the calendar/recurring feature exists.
8. **Preferences** — privacy mode default (hide balances until tapped), hours-worked toggle, virtual round-ups, notifications/reminders: only the toggles for features that exist, each with a one-line plain-language explanation and a safe default.
9. **Quick-add tour** — a short interactive demo of the fastest way to log a transaction (natural-language quick-add and/or command palette and/or presets, whichever exist). Let the user **actually type** a sample entry and see it parsed live. This replaces a passive slideshow.
10. **Done** — summary of what was configured, a celebratory but tasteful moment, and a primary CTA that lands on the dashboard with the user's real data and the first sensible next action ("Add your first transaction").

**Behavior requirements**
- **State machine**, not scattered booleans: steps defined as data (id, title, component, validation, `isApplicable(context)`, `skippable`), so adding or removing a step is a one-line change.
- **Persistence and resume**: progress saved after every step (server-side if there's a user record, otherwise local with migration on signup). Refreshing, closing the tab, or switching device mid-flow resumes at the right step.
- **Atomic writes**: each step persists its own data to the same stores the rest of the app uses; no data lives only in onboarding state. Be idempotent: re-running the flow edits existing data instead of duplicating accounts/categories.
- **Route guard**: new users are redirected into onboarding; users who completed or skipped are never redirected. Handle deep links, back button, and direct URL access cleanly. Each step gets its own URL (e.g., `/onboarding/currency`) so browser back/forward work.
- **Replay**: add "Replay onboarding" in Settings (non-destructive; pre-fills current values).
- **Skip logic**: "Skip for now" always lands the user in a fully working app with sane defaults, plus a gentle, dismissible "Finish setup" prompt in the dashboard if essentials are missing.
- **Validation**: inline, friendly, never blocks on optional fields. Money inputs use `inputMode="decimal"`, correct locale decimal separator, and never lose precision (integer minor units or the app's existing money type — match what the data layer does).
- **Optimistic and fast**: no spinners between steps if avoidable; prefetch the next step; skeletons only where data is actually loading.
- **Errors**: network failure on a step must not lose input; show retry inline and allow continuing offline if the app supports it.
- **Analytics hooks**: if the repo has analytics/event tracking, emit step_viewed / step_completed / step_skipped / flow_completed. If not, leave a single clearly named no-op `track()` utility; don't add a vendor.

---

## 4. PHASE 3 — RESPONSIVE DESIGN: THREE DISTINCT EXPERIENCES, NOT ONE STRETCHED LAYOUT

This is a hard requirement. Do not build one layout and let it shrink. Design and implement **three purposely different compositions**, switching by the breakpoints already defined in the project's theme (derive them in Phase 0; if none exist, use <640 / 640–1023 / ≥1024). Test intermediate widths and orientation changes too.

### 4.1 Mobile (phones, portrait-first, ~320–639px)
- **One focused task per full-screen step.** Large title, one short supporting line, controls, nothing else.
- **Thumb-zone design:** primary CTA pinned in a sticky bottom bar (above the keyboard when it's open), secondary/back as a top-left icon or bottom text button. Everything essential reachable with one thumb.
- **Progress:** slim segmented progress bar at the top (not a wide stepper). Step count text ("3 of 7").
- **Pickers as bottom sheets:** currency list, date/cycle-day picker, account type, etc. open as native-feeling bottom sheets with drag handle, snap points, and swipe-to-dismiss, not centered modals or tiny dropdowns.
- **Gestures:** horizontal swipe between steps where it doesn't conflict with inputs (also provide visible buttons; gestures are an enhancement only). Respect iOS edge-swipe-back.
- **Keyboard handling:** use `dvh`/`svh` units (never raw `100vh`), keep the focused input visible when the virtual keyboard opens, correct `inputMode`, `enterKeyHint`, and `autocomplete` attributes; Enter advances.
- **Safe areas:** honor `env(safe-area-inset-*)` for notches and home indicators.
- **Touch targets:** minimum 44×44px, ≥8px spacing between tappable items; larger chips and rows than desktop.
- **Lists collapse into cards or stacked rows**; no horizontal scrolling anywhere. Currency and category chips wrap or use a horizontally scrollable rail with visible overflow cues.
- **Lightweight:** shorter animations, no large decorative images; keep illustrations small or CSS/SVG-based.

### 4.2 Tablet (~640–1023px, portrait AND landscape)
- **Not a stretched phone.** Use a **centered card/panel layout (max ~560–720px)** or a **two-column layout in landscape**: left rail with the vertical stepper and step titles/descriptions, right pane with the active step's form.
- **Portrait:** wider form fields can use 2-column grids (e.g., account name + type side by side). Pickers appear as **popovers or side sheets**, not full-screen bottom sheets.
- **Landscape:** persistent stepper rail + content + (where it adds value) a compact live-preview card (e.g., how amounts and cycle dates will look).
- Support **both touch and pointer/keyboard** (iPad with keyboard): visible focus rings, keyboard navigation, hover states that don't break touch.
- Handle split-view / multitasking narrow widths gracefully by falling back to the mobile composition.

### 4.3 Desktop (≥1024px)
- **Split-screen composition:** left side = step content (constrained reading width), right side = **live preview panel** that updates as the user types (e.g., a mock of their dashboard showing their currency format, account names/balances, budget cycle, category chips, privacy mode blur). This panel is the "wow" element; it must use the real dashboard components with preview data where practical, not a static image.
- **Full keyboard flow:** Tab order is logical, Enter = continue, Esc = skip/close pickers, Cmd/Ctrl+Enter = continue from multi-line inputs, arrow keys in option lists, `?` shows shortcuts. Visible focus styles everywhere.
- **Horizontal stepper with labels** at the top or left rail; click on completed steps to jump back.
- **Pickers as dropdowns/popovers/command-style comboboxes** with type-ahead search, not bottom sheets.
- Use extra space for hierarchy and breathing room, not for stretching inputs. Cap content width; ultra-wide (≥1536px) stays composed and centered.

### 4.4 Cross-cutting responsive and a11y rules
- Build **mobile-first** CSS, then enhance upward; use container queries where components must adapt to their container rather than the viewport.
- Implement the three compositions as **distinct layout components** (e.g., `OnboardingShellMobile`, `OnboardingShellTablet`, `OnboardingShellDesktop`) that render the **same step logic** through a shared headless layer. Step business logic is written once; presentation differs. Avoid layout-by-`display:none` duplication that mounts hidden heavy trees twice — pick the shell via a media-query hook that is SSR-safe (no hydration mismatch, no flash of wrong layout; use CSS-first where possible and a hydration-safe hook where JS is required).
- **Accessibility (WCAG 2.2 AA):** semantic landmarks and headings, `aria-current="step"` on the stepper, focus moves to the new step's heading on navigation, live-region announcements for step changes and errors, color contrast verified in both themes, form labels always visible (no placeholder-only labels), error text tied via `aria-describedby`.
- **`prefers-reduced-motion`:** disable parallax/confetti/large transitions; keep simple fades.
- **Both themes:** every screen verified in light and dark. No hard-coded colors; tokens only.
- **Text scaling:** layouts survive 200% browser zoom and large system font sizes without clipping.
- **Performance:** onboarding route-split and lazy-loaded; no layout shift on step change (CLS ≈ 0); images/illustrations optimized; LCP < 2.5s on a throttled mid-range phone profile.
- **Internationalization-ready:** if the app has i18n, use it; if not, keep all strings in one constants/messages module so extraction later is trivial. Never concatenate translated fragments.

---

## 5. PHASE 4 — IMPLEMENTATION RULES

- **Match, don't invent.** Reuse the existing components, tokens, icons, and copy tone. If you need a new primitive (e.g., a Stepper), build it from the existing tokens and put it where the repo's shared components live, following the same file/naming/export conventions.
- **Surgical changes to existing files.** Do not rewrite or reformat files you don't need to touch. Prefer additive changes (new files and folders for onboarding; small targeted edits to routes, layout guards, settings). Show me a diff summary for every existing file you modified.
- **TypeScript strictness** matches the repo; no `any` escapes; shared types for step definitions and onboarding state.
- **No placeholder content.** No lorem ipsum, no fake data in production paths. Preview/demo data is clearly isolated and only used for the live preview panel.
- **No dead ends and no hidden TODOs.** If something is deferred, it's behind a flag and listed in the report.
- **Security and privacy:** don't log financial values or PII to the console or analytics; sanitize inputs; respect the app's auth model; onboarding endpoints require the same auth as other user endpoints.
- **Tests:** add unit tests for the step engine (applicability, skip, resume, idempotency), parsing/formatting helpers, and at least one Playwright E2E test for the full happy path and one for skip-all, run at mobile, tablet, and desktop viewports. Match the repo's existing test framework and file locations.
- **Docs:** short `docs/onboarding/README.md` — how to add/remove a step, how feature flags map to steps, where data is persisted.

---

## 6. PHASE 5 — VERIFICATION LOOP (do not declare done until this passes)

Use the Playwright MCP to run the real app and verify **every step** at these viewports, in both light and dark themes:

| Device class | Viewport |
|---|---|
| Small phone | 360×640 |
| Modern phone | 390×844 |
| Tablet portrait | 768×1024 |
| Tablet landscape | 1024×768 |
| Laptop | 1280×800 |
| Large desktop | 1536×864 |

For each: take screenshots, then **compare visually against the screenshots of existing screens from Phase 0**. If anything feels foreign (spacing, radius, font weight, shadow, color), fix it. Also check:

- No horizontal scroll, no clipped text or buttons, no overlapping elements, keyboard doesn't cover the focused field (emulate mobile keyboard where possible).
- Navigating back/forward, refreshing mid-flow, skipping, replaying, and completing all behave correctly.
- Console is clean (no errors or hydration warnings). Run lint, typecheck, unit tests, E2E tests, and a production build; all must pass.
- Run Lighthouse via the Chrome DevTools MCP on the onboarding routes (mobile profile): target Performance ≥ 90, Accessibility ≥ 95, Best Practices ≥ 95.
- Run an axe accessibility scan on each step.

Iterate: **fix → re-verify** until clean. Don't stop after the first green run if screenshots reveal visual problems.

---

## 7. FINAL DELIVERABLE

When finished, reply with a concise report:

1. **What you found** (stack, theme tokens used, components reused) — 5–8 lines.
2. **What you built** — the final step list, which steps are live vs behind feature flags, and why.
3. **Files** — new files (grouped), modified existing files (with a one-line reason each).
4. **Tooling used** — which MCPs, skills, libraries, and reference repos, with versions and licenses; anything you tried and rejected.
5. **Responsive behavior summary** — how mobile, tablet, and desktop differ, in a few lines each.
6. **Verification evidence** — viewport × theme screenshot paths (`docs/onboarding/screenshots/`), test results, Lighthouse scores.
7. **Assumptions and open items** — anything I should confirm or build next.

Begin with Phase 0 now. Do not write feature code until the Findings Report is posted.
