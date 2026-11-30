# First-run onboarding

The onboarding flow lives at `/onboarding/[step]` and writes only to the same
records the rest of the app uses.

## Step registry

Steps are data in `src/lib/onboarding/steps.ts`. Each step declares:

- `id` (also its URL segment)
- `title` / `shortTitle` / `description`
- `skippable`
- `isApplicable(flags)`

The shell renders `getApplicableSteps()`; there is no separate step count to
update. The component for an id is mapped once in
`src/components/onboarding/onboarding-flow.tsx`.

### Add a step

1. Add its id to `OnboardingStepId` and an entry to `ONBOARDING_STEPS`.
2. Add the component under `src/components/onboarding/steps/`.
3. Add one case to the `switch` in `onboarding-flow.tsx`.
4. Add a server action (or reuse `saveOnboardingStep`) that persists its data
   and patches `onboarding.currentStep`.

### Remove a step

Remove its registry entry and case. Existing progress falls back to the first
applicable step via `resolveResumeStep()`; no migration is needed.

## Feature flags

`ONBOARDING_FEATURES` in `src/lib/onboarding/steps.ts` gates steps for
capabilities that do not exist yet. A step appears automatically when its flag
flips to `true`. Today all enabled steps correspond to shipped features:
custom budget cycles, accounts, budgets, privacy mode, and quick-add. Not-yet-built
features (hours worked, round-ups, trip tags, smart transfers, Wrapped) are
`false` and have no step.

## Persistence

Progress and completion live in `profiles.preferences.onboarding`:

```json
{
  "version": 1,
  "currentStep": "currency",
  "startedAt": "2026-11-30T...",
  "lastStepAt": "2026-11-30T...",
  "completedAt": "2026-11-30T...",
  "skippedAt": null
}
```

Each step persists its own data before advancing:

| Step | Store |
| --- | --- |
| currency | `profiles.currency`, `preferences.numberFormatting/decimalPrecision`, `finspace_ui_prefs` cookie |
| budget cycle | `preferences.budgetCycle`, cookie |
| accounts | `accounts` (name-deduplicated, creates a Cash account if skipped with none) |
| categories | `categories` + `budgets` (upsert by category, never deletes existing data) |
| privacy | `preferences.privacy`, cookie |
| quick-add | no writes; live parser demo only |

`/onboarding` resumes from `currentStep`. `/onboarding/<step>?replay=1` bypasses
the completion guard and pre-fills current values; the non-destructive replay
entry point is **Settings → General → First-run setup**.

## Route guard

`isOnboardingRequired()` in `src/lib/onboarding/state.ts` sends a user to
`/onboarding/welcome` only when:

- the profile was created on/after `ONBOARDING_CUTOVER`, **and**
- there are no accounts or transactions, **and**
- no `completedAt` / `skippedAt` marker exists.

Existing users are grandfathered. They only see the flow through replay.

## Analytics

`trackOnboardingEvent()` in `src/lib/onboarding/analytics.ts` is the only hook.
It is a no-op today; connect a vendor there once. Never emit balances, names, or
other financial/PII values.

## Tests

- `src/lib/onboarding/state.test.ts` — applicability, resume, guard, currency detection.
- `e2e/onboarding.spec.ts` — signed-out redirect always; happy path and skip-all
  across phone/tablet/desktop when `E2E_FULL_STACK=1` and credentials are set.
- Results, viewport sweep and screenshot inventory: [VERIFICATION.md](./VERIFICATION.md).
