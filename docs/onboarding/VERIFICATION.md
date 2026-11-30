# Onboarding — Verification

Run on 2026-11-30 against the local Next.js dev server with the FastAPI backend
and the configured Supabase E2E user.

## Automated

| Check | Command | Result |
| --- | --- | --- |
| TypeScript | `npx tsc --noEmit` | pass |
| Unit tests | `npm test` | 52 files / 342 tests pass (includes the new onboarding engine tests) |
| Lint | `npm run lint` | 0 errors; 20 pre-existing warnings in unrelated files (the new onboarding files are clean) |
| Production build | `npm run build` | pass; `/onboarding` and `/onboarding/[step]` emitted |
| E2E happy path | `E2E_FULL_STACK=1 … npm run test:e2e -- e2e/onboarding.spec.ts` | pass at 390×844, 768×1024, 1280×800 |
| E2E skip-all | same suite | pass at 390×844, 768×1024, 1280×800 |
| Signed-out guard | same suite | `/onboarding/welcome` → `/login`, no overflow |
| Full onboarding spec | same suite | 9 passed, 12 skipped by project/viewport matrix |

### Viewport sweep

80 page loads: 8 steps × viewports 360×640, 390×844, 768×1024, 1024×768,
1280×800, 1536×864, with both light and dark where layouts change. Each load
checked:

- horizontal overflow ≤ 1px
- no button/input clipped outside the viewport
- no console errors or page errors

Result: `{ "checks": 80, "issues": [] }`.

## Screenshots

`docs/onboarding/screenshots/`

| File | Composition |
| --- | --- |
| `mobile-welcome-light.png` | 390 phone · welcome, CTA above the fold |
| `mobile-currency-light.png` | 390 phone · currency, sticky action bar |
| `mobile-accounts-light.png` | 390 phone · accounts |
| `mobile-quick-add-dark.png` | 390 phone · dark theme quick-add |
| `tablet-welcome-light.png` | 768 tablet · centered single column |
| `tablet-currency-light.png` | 768 tablet · two-column fields |
| `desktop-welcome-light.png` | 1280 desktop · left stepper + preview |
| `desktop-currency-light.png` | 1280 desktop · split-screen live preview |
| `desktop-currency-dark.png` | 1280 desktop · dark theme |
| `desktop-quick-add-light.png` | 1280 desktop · live parser preview |
| `desktop-done-light.png` | 1280 desktop · completion summary |

## Not run here

- **Lighthouse** and **axe**: neither is available in the repository and no MCP
  browser tooling is connected in this environment. Layout, clipping, console,
  overflow and both-theme checks were done with Playwright; Lighthouse/axe should
  be run in CI with the app reachable at a stable URL.
- **Fresh-signup route guard in a browser**: covered by unit tests for
  `isOnboardingRequired()`; the E2E user is an existing account, so the browser
  tests use the replay entrypoint rather than creating a new Supabase user.
