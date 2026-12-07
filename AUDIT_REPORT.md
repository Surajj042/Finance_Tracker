# FinSpace Correctness & Financial Audit Report

**Audit Date:** 2026-12-07  
**Scope:** Full-stack correctness, precision, consistency, and data-completeness audit (`src/`, `backend/app/`, `supabase/migrations/`). Read-only with respect to application source code, existing tests, and migrations.

---

## 1. Executive Summary

- **Overall Confidence Level:** **MEDIUM-LOW (for multi-layer / edge-case financial integrity)**  
  Core integer minor-unit (`BIGINT`) persistence, double-entry transfer pairing, IOU repayment row-locking, and NEPSE WAC fee slabs are fundamentally sound in isolation. However, **35 verified findings** (**5 Critical, 13 High, 12 Medium, 5 Low**) show significant cross-layer drift between SQL, Python services, AI tools, and React client fallbacks — including wrong Net Worth signs on liability accounts in backend reports, a 100× Y-axis unit error in Forecast charts, zeroed-out AI report budgets outside top-5 categories, corrupted frequency-spike `baseline_amount` units, silent drops on CSV re-imports, naive-UTC timezone shifts, and 150-row dashboard truncation.

| Severity | Count | Definition |
|---|---:|---|
| **Critical** | 5 | Wrong money shown or stored (`AUD-001` – `AUD-005`) |
| **High** | 13 | Wrong under common conditions (`AUD-006` – `AUD-018`) |
| **Medium** | 12 | Wrong in edge cases (`AUD-019` – `AUD-030`) |
| **Low** | 5 | Cosmetic or inconsistent formatting/ordering (`AUD-031` – `AUD-035`) |
| **Total** | **35** | All 35 backed by code inspection; **28** directly reproduced by failing/xfail audit tests |

### Product Decisions Required (`DECISION NEEDED`)

Before implementing fixes, the following **6 business-rule questions** require your decision (current behavior is documented and tested, not silently altered):

1. **`DECISION-01` — Rounding Mode (`toMinorUnits` / `js_round` / `js_fixed`):**  
   *Current:* `toMinorUnits` / `to_minor_units` rounds half away from zero (`1.005 → 101`, `-1.005 → -101`), `js_round` rounds half toward `+∞` (matching JS `Math.round` for positive numbers, diverging on negative ties), `js_fixed` uses `ROUND_HALF_DOWN` on negative ties (`-0.125 → -0.12` vs JS `-0.13`), and `plaid_service` / `investment_service.sync_nepse_snapshots` use Python `round()` (banker's `ROUND_HALF_EVEN`).  
   *Options:* 
   (A) Standardize everywhere on **symmetric half-away-from-zero** (`ROUND_HALF_UP` magnitude); 
   (B) Standardize on **banker's rounding (`ROUND_HALF_EVEN`)**; 
   A(C) Keep JS `Math.round` parity everywhere (including fixing `plaid_service` & `sync_nepse_snapshots` to use `js_round`).

2. **`DECISION-02` — Negative Savings Rate Clamping:**  
   *Current:* Four places disagree: `calculateSavingsRate` (`clamp=true`) & `report_service.py:143` clamp to `[0, 100]` (hiding deficits as `0.0%`); `reports-client.tsx:88,146` clamps `>= 0` (uncapped above 100%); `CashFlowWidget:111` clamps `[-100, 100]`; `MonthlyRecapWidget:1026` is unclamped (can show `-6629%`, labeled `"Deficit cycle"` below `-99`).  
   *Options:* 
   (A) Allow negative savings rates (e.g., clamp `[-100, 100]` or display `"Deficit"` below `0%`); 
   (B) Clamp strictly `[0, 100]` everywhere and show an explicit deficit badge alongside `0%`.

3. **`DECISION-03` — Overspent Budget Display (`remaining` & `% spent`):**  
   *Current:* `calculateBudgetRemaining` & `PlanningClient:232` clamp `remaining` to `>= 0` and `%` to `<= 100` (hiding how much the user overspent); `BudgetProgressWidget:487,576` leaves `%` uncapped and renders unclamped `limit - spent` alongside `"over budget"` (producing `"-Rs. 50.00 over budget"`).  
   *Options:* 
   (A) Return `remainingCents` unclamped (negative when over) or add an explicit `overspentCents` field + uncapped `percentSpent` for display while capping progress bar width at `100%`; 
   (B) Keep `remaining` clamped at `0` and display `"Over by Rs. X"` explicitly.

4. **`DECISION-04` — Timezone Policy for Cycles, SQL Buckets & API Timestamps:**  
   *Current:* Date-only inputs anchor at `12:00 UTC`; full datetimes convert to naive UTC (serialized without `Z` suffix). `dashboard_service` (`EXTRACT`), `budget_service` (`utcnow().date()`), and `report_service` (`utcnow().date()`) run in UTC, while `PlanningClient` and dashboard widgets use browser local time (`Asia/Kathmandu` UTC+5:45), causing rollover skew between `00:00` and `05:45` NPT and naive-UTC parsing bugs in `transactions/page.tsx:33` & `kpi-calculations.ts:118`.  
   *Options:* (A) Emit explicit `Z` on UTC API timestamps, pass client `tz_offset` or local `today` / `[start, end]` to `/budgets`, `/reports`, and `/dashboard/aggregates`; (B) Store `timezone` on `profiles` and evaluate SQL `AT TIME ZONE` in the user's configured timezone.

5. **`DECISION-05` — Multi-Currency Support & Storage Policy:**  
   *Current:* `accounts` has **no currency column**; `profiles.currency`, `presets.currency`, and `ious.currency` allow 3–6 letter codes (including `JPY` 0-decimal and `BHD`/`KWD` 3-decimal), yet all storage/math hardcodes `* 100` / `/ 100` and **no FX conversion exists**.  
   *Options:* (A) Explicitly lock all ledger accounts, budgets, and IOUs to the user's `profile.currency` (and support 0/3 decimal exponents per currency); 
   (B) Add `accounts.currency`, a cached FX rate table (`fx_rates`), and choose historical rate-at-transaction-date for flows/reports vs spot rate for current net worth.

6. **`DECISION-06` — Split-to-IOU Expense & Forgiveness Accounting:**  
   *Current:* Splitting an expense into IOUs (`convert_split_shares`) leaves 100% of the parent bill in category spending/budgets and excludes IOU repayments from income/expense. However, `forgive_iou(convert_to_expense=True)` creates a *second* `expense` transaction for a split IOU, double-counting the forgiven share.  
   *Options:* (A) Cash-flow model: keep parent bill at 100% and disallow `convert_to_expense` on split-originated IOUs; (B) Net-spend model: exclude or offset friend split shares from category/budget spending on split, and allow `convert_to_expense` if forgiven.

---

## 2. Calculation Inventory (Phase 1)

| Domain | Metric / Function | Location (`file:line`) | Inputs | Formula / Logic | Output / Storage | Layer | Flags |
|---|---|---|---|---|---|---|---|
| **Money Primitives** | `toMinorUnits` / `to_minor_units` | `src/lib/financial.ts:7-12`<br>`backend/app/utils/money.py:25-31` | `amount` (major float) | `sign * round((abs(amount) + EPSILON) * 100)` via `Math.round` / `js_round` | `int` minor units (`BigInteger` DB) | Client & Server | **DUPLICATE** (TS ↔ Py) |
| Money Primitives | `fromMinorUnits` / `from_minor_units` | `src/lib/financial.ts:14-17`<br>`backend/app/utils/money.py:34-36` | `minor` (`int`) | `minor / 100` | `float` major units | Client & Server | **DUPLICATE** (TS ↔ Py) |
| Money Primitives | `js_round` / `js_fixed` | `backend/app/utils/jscompat.py:18-28` | `x: float`, `digits` | `floor(x + 0.5)` / `Decimal.quantize(ROUND_HALF_UP if x>=0 else ROUND_HALF_DOWN)` | `int` / `float` | Server | Parity helper |
| Money Primitives | `parseUserAmount` / `parse_user_amount` | `src/lib/financial.ts:59-96`<br>`backend/app/utils/money.py:39-81` | `string \| number \| None` | Strips `Rs./$/€/...`, resolves `,`/`.`, strips space (`\s` TS vs `" "` Py), `Number`/`float` | `float \| NaN` | Client & Server | **DUPLICATE** (TS ↔ Py minor diff) |
| Money Primitives | `formatMoney` / `formatCurrency` | `src/lib/currency.ts:113-156`<br>`src/components/providers/preferences-provider.tsx:407-422` | `cents`, `currency`, `decimalPrecision`, `privacy` | `abs(cents/100).toFixed(decimals)`, grouping (`comma`/`indian`/`period`/`space`), symbol; `formatCurrency` forces `decimalPrecision='2'` | Display string / `••••` | Client | Overrides JPY `0` dec (`AUD-003`) |
| Money Primitives | Validation Bounds (`MAX_AMOUNT`) | `src/lib/schemas.ts:4-198`<br>`backend/app/schemas/*.py` | Major (TS) / Minor (Py) | `20_000_000` major / `2_000_000_000` minor (`BigInteger` DB via `0012`) | Validated DTO | Client & Server | **DUPLICATE** bounds |
| **Transactions** | `calculateTransactionAmount` / `save_transaction` | `src/lib/financial.ts:98-106`<br>`backend/app/utils/money.py:84-91`<br>`backend/app/services/ledger_service.py:76` | `amount`, `type` | `income → +abs`, `expense → -abs`, `transfer → raw` (TS/Py util); `ledger_service` uses `+amount`/`-amount` | Signed minor `transactions.amount` | Client & Server | **DUPLICATE**; `transfer` raw sign (`AUD-022`) |
| Transactions | Transfer pair (`create_transfer`) | `backend/app/services/ledger_service.py:207-311`<br>`src/lib/financial.ts:108-111` | `amount > 0`, `source`, `dest` | Two `type='transfer'` rows sharing `transfer_group_id`: `-amount` source, `+amount` dest | `transactions`, `accounts.balance` | Server / SQL | **DUPLICATE** leg sign helper |
| Transactions | Plaid mapping (`exchange`, `sync`, `map_plaid_*`) | `backend/app/services/plaid_service.py:119-132, 199, 351` | Plaid `amount`, `balance`, `type` | Tx: `-round(tx.amount * 100)`. Link bal: `round(raw * 100)`. Sync bal: `-abs(...)` if `credit` | `transactions`, `accounts.balance` | Server | Link vs Sync mismatch (`AUD-015`) |
| Transactions | Refunds / Reversals | `src/lib/quick-add/parser.ts:102`<br>`plaid_service.py:121-126` | Negative Plaid or refund keyword | Mapped as `type="income"` (`+amount`); no dedicated `refund` type | `transactions` | Client & Server | — |
| **Balances** | `accounts.balance` CRUD & reversal | `backend/app/services/account_service.py:34-69`<br>`ledger_service.py:48-55, 109-124, 169-205` | `balance`, `signed`, `existing` | Direct set on account save; incremental `+= signed`, `+= (new - old)`, `-= existing.amount` on tx add/edit/delete | `accounts.balance` (`BigInteger`) | Server / SQL | No DB trigger |
| Balances | Net Worth / Assets / Debt (Client) | `src/app/(workspace)/dashboard/accounts/page.tsx:17-58`<br>`net-worth-and-accounts-widgets.tsx:40-43, 88-124, 476-506`<br>`kpi-calculations.ts:81-92` | Active `accounts` (`!isArchived`) | Liabilities (`credit\|loan\|liab`): `-Math.abs(bal)`; Assets: `+bal`; `Net Worth = Assets - Debt`; 12m history steps backward `running -= (inc - exp)` | UI totals & chart | Client / Next RSC | **DUPLICATE** (3+ copies) |
| Balances | Net Worth (Backend Reports & AI) | `backend/app/services/report_service.py:86`<br>`backend/app/services/ai_service.py:235`<br>`backend/app/ai/tools.py:557` | Active `accounts` | `sum(a.balance for a in accounts if not a.is_archived)` (ignores `is_liability_account`!) | `yearlyData[].netWorth`, AI text | Server | **INCONSISTENT** (`AUD-001`) |
| Balances | Credit Utilization % | `net-worth-and-accounts-widgets.tsx:488-503` | Liability `balance`, `creditLimit` | `round((sum(abs(bal)) / sum(creditLimit)) * 100)` (`credit_limit` not editable in UI) | Utilization % | Client | — |
| **Budgets & Cycles** | `list_budgets_with_spent` | `backend/app/services/budget_service.py:35-134` | `budgets`, `transactions`, `cycle_offset` | `SUM(ABS(amount)) WHERE type='expense' AND date BETWEEN start AND end AND category_id IS NOT NULL` | `BudgetOut.spent` | Server / SQL | Ignores `period='weekly'` & `transfer_group_id` (`AUD-011`, `AUD-017`) |
| Budgets & Cycles | Cycle Boundaries (`getCycleFor`, `getCurrentCycle`, `shiftCycle`) | `src/lib/budget-cycle.ts:99-339`<br>`backend/app/utils/dates.py:36-190` | `date`, `cycleStartDay (1..31)`, `shiftWeekendToFriday` | `min(day, daysInMonth)`, Sat `-1d`/Sun `-2d`, `end = nextStart - 1d`, `bounds [00:00:00 .. 23:59:59.999999]` | `BudgetCycle`, `CycleProgress` | Client & Server | **DUPLICATE** (TS ↔ Py parity; UTC vs local `AUD-010`) |
| Budgets & Cycles | `calculateBudgetRemaining` / `PlanningClient` / `computeCyclePace` | `src/lib/financial.ts:128-144`<br>`backend/app/utils/money.py:113-127`<br>`planning-client.tsx:115-137`<br>`CycleProgressCard.tsx:32-72` | `budget`, `spent`, `daysLeft` | `remaining = max(0, budget - spent)`, `pct = min(100, round(spent/budget*100))`, `safePerDay = round(remaining / max(1, daysLeft + 1))` | UI cards & bars | Client & Server | **DUPLICATE** (4+ copies; `DECISION-03`) |
| Budgets & Cycles | `SafeToSpendWidget` & `BudgetProgressWidget` | `safe-to-spend-and-budget-widgets.tsx:68-160, 470-620` | `aggregates.dailyFlows` / 150-tx slice, `budgets`, `goals`, `recurring` | `safe = baseline - spent - upcomingBills - goalPace`; `BudgetProgressWidget` scans 150-tx slice & falls back to `b.spent` if `0` | Dashboard widgets | Client | **DUPLICATE**; 150-tx & stale fallback (`AUD-008`), double neg (`AUD-023`) |
| Budgets & Cycles | Budget Rollover | — | — | Not implemented | — | — | **ABSENT** |
| **Recurring & Cron** | `calculateNextRecurringDate` / `calculate_next_recurring_date` | `src/lib/financial.ts:172-199`<br>`backend/app/utils/recurring.py:12-51` | `currentDate`, `frequency`, `startDate` | `daily (+1d)`, `weekly (+7d)`, `monthly (+1m clamped to startDate day)`, `yearly (+1y clamped)` | Next due UTC `datetime` | Client & Server | **DUPLICATE** (TS ↔ Py; `biweekly`/`quarterly` unsupported) |
| Recurring & Cron | Cron Execution (`process_recurring`) | `backend/app/services/cron_service.py:16-155` | Active `recurring_transactions` `next_date <= now` | Locks row, inserts `Transaction`, updates `Account.balance += amount`, advances 1 period; expires if `end_date < now` | `transactions`, `accounts`, `recurring_executions` | Server / SQL | Skips overdue on `end_date < now` (`AUD-026`) |
| Recurring & Cron | `UpcomingBillsWidget` totals | `activity-and-bills-widgets.tsx:311-360` | Active expense `recurring` | Single `nextDate` per rule; `dueWeek/dueMonth` include overdue (`daysUntil < 0`) | Widget totals | Client | Disagrees with `SafeToSpendWidget` (`AUD-016`) |
| Recurring & Cron | Monthly / Annual Equivalence (`* 52/12`, `* 12`) | — | — | Not implemented | — | — | **ABSENT** |
| **Reports & Charts** | `get_dashboard_aggregates` | `backend/app/services/dashboard_service.py:36-145` | `transactions`, `accounts` | SQL `monthlyFlows` & `investmentFlows` (`EXTRACT` UTC), `dailyFlows` (400d `to_char`), `MIN(date)`; `type IN ('income','expense') AND transfer_group_id IS NULL` | `aggregates` + 150 txns | SQL | `investmentFlows` mixes `savings` & `invest` (`AUD-018`) |
| Reports & Charts | `get_report` (`yearlyData`, `categoryRankings`, `keyMetrics`) | `backend/app/services/report_service.py:21-284` | `accounts`, 410d `transactions`, `profile` | 12 cycles (`utcnow().date()`), `savingsRate` `[0,100]`, `avgSpending = sum/12`, `categoryRankings` top 6 (`row.date <= now`, no `transfer_group_id` check) | `ReportData` | Server / Python | **DUPLICATE** flows/NW; drops today before 12:00 UTC (`AUD-006`) |
| Reports & Charts | `ReportsClient` (`displayData`, CSV summary) | `src/app/(workspace)/dashboard/reports/reports-client.tsx:70-156` | `yearlyData`, `range` | 6m slice / 3m quarterly rollup / 12m; `savingsRate` clamped `>= 0` (uncapped `>100%`) | Recharts Bar/Line/Area & CSV | Client | **DUPLICATE** savings rate (`AUD-033`) |
| Reports & Charts | `useKpiCalculations`, `CashFlowWidget`, `CategorySpendingWidget`, `SpendingTrendWidget`, `MonthlyRecapWidget` ("Cycle Recap") | `kpi-calculations.ts:17-388`<br>`cash-flow-and-spending-widgets.tsx:53-817`<br>`goals-wealth-insights-widgets.tsx:954-1049`<br>`widget-utils.ts:31-154` | `aggregates` or 150-row `transactions` | Re-aggregates flows, trends (`+100%` from 0 vs `0%` on backend), top categories, cumulative spend delta, Cycle Recap | Dashboard KPIs & charts | Client | **DUPLICATE**; 150-tx truncation (`AUD-008`), fallback bugs (`AUD-017`, `AUD-024`) |
| **IOUs & Splits** | `compute_outstanding`, `derive_iou_status`, `validate_repayment` | `backend/app/services/iou_service.py:58-91`<br>`src/lib/ious.ts:85-145` | `principal_minor`, `paid_minor`, `payment_minor` | `max(0, principal - paid)`; status `forgiven \| settled \| partial \| open`; rejects over-settlement | `IouOut`, `ious.status` | Client & Server | **DUPLICATE** (TS ↔ Py + UI card `ious-client.tsx:290,747`) |
| IOUs & Splits | Splits (`calculateEqualSplit`, `calculatePercentageSplit`, `convert_split_shares`) | `src/lib/household.ts:45-96`<br>`split-to-iou-sheet.tsx:86-166`<br>`iou_service.py:583-635` | `totalMinor`, `participants` / `percentages` | Equal: `floor(total/N)` + 1 to first `total%N`. Pct: `round(total*pct/100)`, last gets remainder. Sheet checks `round(pctTotal) !== 100` | `ious` rows (no cash movement) | Client & Server | Loose `99.5..100.49%` validation (`AUD-019`); forgive double-count (`AUD-014`) |
| IOUs & Splits | `summarizePortfolio` / `summarizeByPerson` | `src/lib/ious.ts:154-264`<br>`ious-client.tsx:148-150` | `ious` | Groups by currency (alphabetical); `ious-client.tsx:148` sorts persons by raw cross-currency sum | UI banners & cards | Client | Raw sort (`AUD-013`) |
| **Goals & Investments** | Savings Goals (`contribute_to_goal`, `GoalCardItem`, `GoalStatsSummary`, `SavingsGoalsWidget`) | `goal_service.py:63-154`<br>`goals-client.tsx:23-93`<br>`goal-card-item.tsx:78-103`<br>`goals-wealth-insights-widgets.tsx:150-294` | `current_amount`, `target_amount`, `add_amount` | `new = max(0, cur + add)`, auto-completes; UI duplicates `%` (`.toFixed(0)` shows `99.6%` as `100%`); `GoalStatsSummary` excludes Overdue while widget includes it | `savings_goals` & UI | Client & Server | **DUPLICATE** of `calculateGoalProgress` (`AUD-025`) |
| Goals & Investments | NEPSE Fees, WAC, P&L (`nepse-wac.ts` ↔ `nepse_wac.py`, `investment_service.py`) | `src/lib/nepse-wac.ts:8-143`<br>`backend/app/utils/nepse_wac.py:13-132`<br>`investment_service.py:185-545`<br>`portfolios-client.tsx:82-148` | `quantity`, `price`, `ltp`, `prevClose` | 5 broker slabs (`0.27%..0.40%`) + `0.015%` SEBON + `2500` DP; `WAC = round((q*w + n*p)/(q+n))`; `Realized = sell - cost - fees`; `sync_nepse_snapshots` uses `round()` & `total_invested` | `portfolio_holdings`, `portfolio_transactions`, `portfolio_snapshots` | Client & Server | **DUPLICATE** (TS ↔ Py ↔ UI; `AUD-028`) |
| **Quick-Add, Presets, Export/Import** | Quick-add parser (`parseQuickAdd` vs `deterministic_preparse`) | `src/lib/quick-add/parser.ts:96-1171`<br>`backend/app/ai/quick_parse.py:45-226` | Natural-language text | Regex extraction for amounts (`k`/`m`/`lakh`), currency, relative dates, merchant/category | Draft `QuickAddTransactionInput` | Client & Server | **DUPLICATE** (divergent rules); Privacy Mask hides chip (`AUD-027`) |
| Export/Import | CSV Export (`export_transactions_csv` vs `handleExport`) & `ImportDialog` | `export_service.py:24-114`<br>`transactions-client.tsx:248-278`<br>`import-dialog.tsx:98-167`<br>`ledger_service.py:337-409` | `transactions` / CSV rows | Server exports all rows (`.2f`); Client exports `limit=100` filtered rows (`amt/100`). Formula sanitizer prefixes `'`. `ImportDialog` drops `<=0` & strips `,` | CSV / JSON files & DB rows | Client & Server | **DUPLICATE** schema mismatch (`AUD-029`); breaks re-import (`AUD-007`) |
| **AI Numeric Output** | AI Chat Tools, Reports, Forecasting, Anomaly, OCR, RAG | `backend/app/ai/{chat,tools,reports,forecasting,anomaly,ocr,rag}.py`<br>`src/components/reports/forecast-section.tsx:159` | SQL aggregates, OLS/WMA, sample `stdev` / IQR, LLM JSON | Deterministic SQL/Python math passed as formatted strings to LLM; `ForecastSection` YAxis divides minor by `1000` (`AUD-002`); AI reports cap budgets at top 5 (`AUD-004`); anomaly stores count in `baseline_amount` (`AUD-005`) | `ai_reports`, `ai_anomalies`, `ai_chat_messages`, charts | Server & Client | No post-LLM verifier (`AUD-035`); missing `transfer_group_id` filter (`AUD-017`) |
| **Privacy Mode** | `usePrivacy`, `Money`, `redactMonetaryText` | `src/hooks/use-privacy.ts`<br>`src/components/ui/money.tsx`<br>`src/lib/currency.ts:162-183` | `isPrivacyMode`, `cents`, prose | Masks `<Money>`, disables chart tooltips, scrubs `document.title` & prose; leaks in `quick-add-bar.tsx:610,1126` & `scan-receipt-dialog.tsx:343` | UI masking only | Client | Leaks (`AUD-027`) |
| **Absent Features** | Multi-currency FX, Virtual round-ups, Hours-worked, Trip/event tags, Smart transfer matching, Monthly Wrapped recap | `src/lib/onboarding/steps.ts:40-54` | — | Explicitly disabled / unimplemented across `src/` & `backend/app/` (`Cycle Recap` exists instead of Wrapped; toast Undo exists for presets/quick-add without optimistic ledger math) | — | — | **ABSENT** |

---

## 3. Audit Findings (Sorted by Severity)

### Critical Findings

#### `AUD-001` — Backend Reports & AI Net Worth Ignore Liability Account Sign
- **Severity:** Critical
- **Location:** `backend/app/services/report_service.py:86`, `backend/app/services/ai_service.py:235`, `backend/app/ai/tools.py:557`
- **Current Formula:** `sum(a.balance for a in accounts if not a.is_archived)`
- **Correct Formula:** Subtract `abs(a.balance)` for liability accounts (`type` containing `credit`, `loan`, or `liab`), matching client `NetWorthWidget` (`net-worth-and-accounts-widgets.tsx:88-101`), `accounts/page.tsx:17-55`, and `useKpiCalculations` (`kpi-calculations.ts:82-92`).
- **Failing Example:** Cash = `Rs. 1,000.00` (`100000` minor), Visa Credit card = `40000` positive in DB (which `account_service.py:62` allows and `plaid_service.py:199` writes on initial link). Dashboard & Accounts page display Net Worth = **`Rs. 600.00`** (`1000 - 400`), while Reports & AI Assistant report **`Rs. 1,400.00`** (`1000 + 400`).
- **User Impact:** Users with positive-stored credit/loan balances see an inflated Net Worth in Reports and AI chat (800 Rs. swing in the example) opposite to the Dashboard.
- **Minimal Fix:** Extract shared `is_liability_account(acc_type: str) -> bool` and `signed_account_balance(acc) -> int` in `backend/app/utils/money.py` and call it in `report_service.py:86`, `ai_service.py:235`, and `tools.py:557` (or enforce negative-stored liability balances consistently via migration + validation).
- **Proving Test:** `backend/tests/audit/test_aggregates_db_audit.py::test_report_service_net_worth_liability_sign` (`XFAIL(strict=True)`)

#### `AUD-002` — Forecast Chart Y-Axis Divides Minor Units by `1,000` Instead of `100,000` (100× Off)
- **Severity:** Critical
- **Location:** `src/components/reports/forecast-section.tsx:159`
- **Current Formula:** `` `${sym}${Number(val) / 1000}k` `` (where `val` is in integer minor units!)
- **Correct Formula:** `` `${sym}${(Number(val) / 100_000).toFixed(1)}k` `` (or use `formatCompactAxisTick(Number(val) / 100, sym)` from `src/lib/currency.ts:51`)
- **Failing Example:** Monthly expense = `Rs. 500.00` (`50000` minor units). Stat cards & tooltip display `Rs. 500`, while Y-axis tick renders **`रू50k`** (Rs. 50,000) — **100× too large**.
- **User Impact:** Every forecast bar chart misleads the user by two orders of magnitude on the Y-axis.
- **Minimal Fix:** Replace `Number(val) / 1000 + "k"` with `formatCompactAxisTick(Number(val) / 100, currencySymbol)`.
- **Proving Test:** `src/lib/audit/kpi-and-widgets.audit.test.tsx` (`AUD-002: ForecastSection YAxis formats minor units as Rs. 0.5k...`, `it.fails`)

#### `AUD-003` — Broken 0-Decimal (`JPY`) & 3-Decimal (`BHD`/`KWD`) Currency Precision
- **Severity:** Critical
- **Location:** `src/lib/currency.ts:16-25,42-45,132-136`, `src/components/providers/preferences-provider.tsx:76,417`, `src/lib/financial.ts:7-17`, `backend/app/utils/money.py:25-36`
- **Current Formula:** `toMinorUnits` / `formatMoney` hardcode `* 100` and `/ 100`; `DEFAULT_PREFERENCES.decimalPrecision = '2'` is unconditionally passed by `formatCurrency` (`preferences-provider.tsx:417`), overriding `SUPPORTED_CURRENCIES['JPY'].defaultDecimals` (`0`). Unknown 3-decimal codes (`BHD`, `KWD`) pass schema validation (`3..6` alpha), truncate the 3rd decimal in `* 100`, and fall back to `NPR` (`Rs.`) in `formatMoney` / `'$'` in `getCurrencySymbol`.
- **Failing Example:** `JPY` `1000` stored as `100000` formats via `usePreferences().formatCurrency(100000, { currency: "JPY" })` as **`¥1,000.00`** (expected `¥1,000`). Entering `"1.234"` in `BHD` saves `123` (loses `.004`) and renders **`Rs. 1.23`**.
- **User Impact:** Wrong currency symbol, corrupted fractional precision, and spurious decimal places for non-2-decimal currencies.
- **Minimal Fix:** (1) In `preferences-provider.tsx:417`, use `config.defaultDecimals` when user hasn't explicitly overridden `decimalPrecision` for 0-decimal currencies; (2) Either restrict accepted currency codes to `SUPPORTED_CURRENCIES` (`DECISION-05`) or add minor-unit exponent (`10 ** decimals`) per currency across `toMinorUnits`/`formatMoney`.
- **Proving Test:** `src/lib/audit/currency-format.audit.test.ts` (`AUD-003` ×2 `it.fails`)

#### `AUD-004` — AI Financial Reports Zero Budgets Outside Top-5 Categories & Mismatch Quarterly Span
- **Severity:** Critical
- **Location:** `backend/app/ai/reports.py:138-142, 183-192`
- **Current Formula:** `cat_spend` is built exclusively from `top_categories` (`.limit(5)`), so `cat_spend.get(b_name, 0)` returns `0` for any budgeted category ranked #6 or lower. Additionally, `q_budgets` queries `Budget.period == "monthly"` even when `period_type` is `"quarterly"` (~90 days) or `"custom"` (multi-month).
- **Failing Example:** User has 6 expense categories (`Cat0`..`Cat4` spending `600..200`, `Cat5` spending `100.00` against a `200.00` monthly budget). AI Report reports `Cat5` spent **`0.00`** (`100%` remaining). On a quarterly report, `300.00` 3-month spend is judged against a 1-month `200.00` budget.
- **User Impact:** AI Financial Reports falsely tell users they spent `0` on budgeted categories and misreport budget adherence on quarterly/custom reports.
- **Minimal Fix:** Query actual per-category spending for all budgeted categories without `.limit(TOP_N)` (matching `budget_service.py`), and scale or adjust `budgetAmount` by period span (or exclude monthly budgets from non-monthly spans with a clear note).
- **Proving Test:** `backend/tests/audit/test_aggregates_db_audit.py::test_ai_reports_budget_spent_beyond_top_5_categories` (`XFAIL(strict=True)`)

#### `AUD-005` — Anomaly `detect_frequency_spikes` Stores Count × 100 in Monetary `baseline_amount`
- **Severity:** Critical
- **Location:** `backend/app/ai/anomaly.py:170`
- **Current Formula:** `"baseline_amount": round(usual_weekly * 100)` (stores weekly *transaction count* × 100 into a currency minor-unit column!)
- **Correct Formula:** `baseline_amount` should be `None` (since `category_spike` is a frequency anomaly, not an amount anomaly; `AiAnomaly.baseline_amount` is `BigInteger`, nullable? Wait — check `models/ai.py` nullability before fixing, or store average transaction amount in minor units for that category).
- **Failing Example:** User normally makes `1.0` Rs. 500.00 transaction/week and makes `5` this week. DB stores `baseline_amount = 100` (`Rs. 1.00`), while `amount = 50000` (`Rs. 500.00`).
- **User Impact:** Stores and surfaces a nonsensical monetary baseline (`Rs. 1.00`) in anomaly records and UI.
- **Minimal Fix:** Set `baseline_amount = None` (if nullable) or average minor-unit transaction amount (`round(fmean(amounts))`) for `category_spike` anomalies.
- **Proving Test:** `backend/tests/audit/test_ai_and_services_audit.py::test_anomaly_frequency_spike_baseline_amount_is_not_count_times_100` (`XFAIL(strict=True)`)

---

### High Findings

#### `AUD-006` — `report_service.category_rankings` Drops Today's Expenses Before `12:00 UTC` (17:45 NPT)
- **Severity:** High
- **Location:** `backend/app/services/report_service.py:158` vs `:115` & `backend/app/utils/dates.py:209`
- **Current Formula:** `yearlyData` maps `tx_d = row.date.date()`, while `category_rankings` also checks `if tx_d < window_start_date or row.date > now: continue` where `now = utcnow()`. Because date-only transactions are anchored at `12:00:00 UTC`, querying `/reports` at `06:00 UTC` (`11:45` Nepal time) includes today's expense in `totalSpending` (`yearlyData`) yet drops it from `categoryRankings`!
- **Correct Formula:** Compare calendar dates (`tx_d > now.date()`) consistently across both `yearlyData` and `categoryRankings`.
- **Failing Example:** At `2026-11-20 11:45 NPT` (`06:00 UTC`), user logs `Rs. 50.00` Coffee (`2026-11-20T12:00:00`). `keyMetrics.totalSpending` = `50.0`, `categoryRankings` = `[]` (empty!).
- **User Impact:** Users in Nepal (`UTC+5:45`) and all Eastern-hemisphere users see missing category breakdowns for all expenses logged today until `17:45` local time, causing category totals not to equal `totalSpending`.
- **Minimal Fix:** Replace `row.date > now` on line 158 with `tx_d > now.date()`.
- **Proving Test:** `backend/tests/audit/test_aggregates_db_audit.py::test_report_service_category_rankings_includes_today_before_noon_utc` (`XFAIL(strict=True)`)

#### `AUD-007` — CSV Re-Import Silently Drops Every Exported Expense Row & Corrupts European Decimals
- **Severity:** High
- **Location:** `src/app/(workspace)/dashboard/transactions/import-dialog.tsx:135,161`, `backend/app/utils/csv_sanitize.py:12-22`, `src/app/(workspace)/dashboard/transactions/transactions-client.tsx:249-254`
- **Current Formula:** CSV exports emit signed negative expenses (`-500.00`), which CSV formula sanitization prefixes with `'` (`'-500.00`). On import, `ImportDialog:135` strips `[^0-9.-]+` -> `"-500.00"` -> `:161` filters `parseFloat(r.amount) > 0` -> **silently drops every expense row**. Stripping `,` at `:135` before `parseUserAmount` also turns European `"1.234,56"` into `"1.23456"` (`1.23`).
- **Correct Formula:** Pass raw amount cell to `parseUserAmount` (supporting negative amounts as `expense` when `type` isn't explicitly `income`, or stripping leading `'`), preserve `,` for `parseUserAmount`, and report skipped rows instead of silently dropping.
- **Failing Example:** Exporting 1 expense `'-500.00` from FinSpace and re-importing via `ImportDialog` imports `0` rows. Importing `"1.234,56"` parses as `1.23` (`123` minor units) instead of `1234.56` (`123456` minor units).
- **User Impact:** Backup/round-trip CSV re-import silently loses all expense history; European CSV amounts are shrunk by ~1,000×.
- **Minimal Fix:** Strip leading CSV quote-guard `'` only, delegate parsing to `parseUserAmount`, infer `expense` on negative amounts when no type column overrides, and surface skipped-row count.
- **Proving Test:** `src/lib/audit/csv-import.audit.test.tsx` (`AUD-007` ×2 `it.fails`)

#### `AUD-008` — Dashboard 150-Row Truncation & Stale `b.spent` Fallback in `BudgetProgressWidget`
- **Severity:** High
- **Location:** `backend/app/services/dashboard_service.py:166,233`, `src/app/(workspace)/dashboard/use-dashboard-data.ts:86,183`, `src/components/dashboard/widgets/safe-to-spend-and-budget-widgets.tsx:470-486`, `src/components/dashboard/widgets/goals-wealth-insights-widgets.tsx:1032`
- **Current Formula:** `get_dashboard_data` fetches only the latest `150` transactions. `use-dashboard-data.ts` nulls `aggregates` whenever an account or category filter is selected, forcing `CashFlowWidget`, `SpendingTrendWidget`, `SafeToSpendWidget`, and `useKpiCalculations` onto the 150-row slice. `BudgetProgressWidget:472-486` and `MonthlyRecapWidget.topCategory` *always* scan the 150-row slice; furthermore, `BudgetProgressWidget:485` falls back to current-cycle `b.spent` whenever `txSpent === 0`.
- **Failing Example:** Viewing a historical cycle with `0` expenses in `transactions` while `b.spent = 25000` (from current cycle) renders `Rs. 250.00` spent in the historical cycle! Users with >150 recent transactions silently lose older expenses in `CategorySpendingWidget` and filtered dashboard views.
- **User Impact:** Filtered/historical dashboard widgets and category breakdowns undercount or display wrong-cycle budget spend.
- **Minimal Fix:** Use `b.spent` only when viewing the current cycle (or fetch cycle-scoped budget spent on period change), and query backend aggregates for filtered dashboard scopes instead of relying on the 150-row preview slice.
- **Proving Test:** `src/lib/audit/kpi-and-widgets.audit.test.tsx` (`AUD-008: BudgetProgressWidget does not mix current-cycle b.spent...`, `it.fails`)

#### `AUD-009` — `DashboardPage`, `IousPage`, and `BudgetsPage` Silently Substitute `[]`/`null` on API Failures
- **Severity:** High
- **Location:** `src/app/(workspace)/dashboard/page.tsx:30-34`, `src/app/(workspace)/dashboard/ious/page.tsx:15`, `src/app/(workspace)/dashboard/budgets/page.tsx:17`, `src/app/(workspace)/dashboard/transactions/page.tsx:27-28`
- **Current Formula:** `.catch(() => [])` / `.catch(() => null)` replaces failed `/budgets`, `/recurring`, `/ious`, and `/profile` responses with empty arrays/`null`, with zero error UI or retry banner (and zero `error.tsx` boundaries in `src/app/`).
- **Failing Example:** If `/budgets` and `/recurring` time out on cold backend wake, `SafeToSpendWidget` sees `totalBudgetCents = 0`, `upcomingBillsCents = 0`, falls back to `incomeCents`/`liquidCents`, and shows an artificially high Safe-to-Spend figure indistinguishable from real data; `IousPage` displays "No IOUs yet" (`Rs. 0.00`).
- **User Impact:** Users make spending decisions on fabricated `0` bills / `0` IOUs / inflated Safe-to-Spend during transient backend errors.
- **Minimal Fix:** Propagate explicit `{ data, error }` flags from Server Components to render non-blocking inline error banners instead of silent `0` / empty states.
- **Proving Test:** **UNVERIFIED at runtime** (verified by static code inspection of `dashboard/page.tsx:30-34`, `ious/page.tsx:15`, `budgets/page.tsx:17`).

#### `AUD-010` — Naive UTC API Timestamps Parsed in Local Timezone & UTC/Local Cycle Rollover Skew
- **Severity:** High
- **Location:** `backend/app/utils/naive.py:1-21`, `src/app/(workspace)/dashboard/transactions/page.tsx:33,58-60`, `src/components/dashboard/widgets/kpi-calculations.ts:95-121`, `backend/app/services/budget_service.py:84` vs `src/app/(workspace)/dashboard/budgets/planning-client.tsx:69`
- **Current Formula:** FastAPI serializes naive UTC datetimes without `Z` (e.g., `"2026-11-01T00:00:00"`). JS `new Date(str)` interprets strings without `Z` in **local timezone** (`Node` server TZ in `transactions/page.tsx:33,60`, browser TZ in `kpi-calculations.ts:104,118`). Meanwhile, `budget_service.py:84` uses `utcnow().date()`, whereas `PlanningClient` initializes to local `new Date()`.
- **Failing Example:** In `Asia/Kathmandu` (`UTC+5:45`), `"2026-11-01T00:00:00"` parses as `2026-10-31T18:15:00Z < 2026-11-01T00:00:00Z` (`startOfTargetMonth`), misclassifying Nov 1 early-morning data as prior-cycle baseline. Between `00:00` and `05:45 NPT` on cycle rollover, SSR `/budgets` returns the old UTC cycle while `PlanningClient` labels it as the new local cycle.
- **User Impact:** Transactions display shifted dates/times and cross-cycle baseline indicators flip prematurely in non-UTC timezones.
- **Minimal Fix:** Emit `Z`-suffixed ISO strings for UTC timestamps (or parse naive strings explicitly as UTC), and pass explicit `start_date`/`end_date` from the user's local cycle or user timezone (`DECISION-04`).
- **Proving Test:** `src/lib/audit/budget-cycle.audit.test.ts` (`AUD-010: naive UTC timestamp without Z parses identically to UTC regardless of TZ`, `it.fails`)

#### `AUD-011` — Weekly Budgets (`Budget.period = "weekly"`) Ignored in Spend Evaluation
- **Severity:** High
- **Location:** `backend/app/services/budget_service.py:100-106`, `src/components/dashboard/widgets/safe-to-spend-and-budget-widgets.tsx:470-486`, `src/app/(workspace)/dashboard/budgets/planning-client.tsx:374`
- **Current Formula:** `budget_service.list_budgets_with_spent` aggregates all expenses across the entire monthly/custom cycle (`[start..end]`) regardless of `Budget.period` (`"monthly"` vs `"weekly"`).
- **Failing Example:** User sets a `Rs. 50.00` (`5000`) weekly coffee budget and spends `Rs. 40.00` in Week 1 and `Rs. 40.00` in Week 3 (both within budget per week). `budget_service` reports `spent = 8000` (`Rs. 80.00`) against `amount = 5000`, falsely flagging the budget as `100%` / Over Budget.
- **User Impact:** Weekly budgets are unusable and trigger false overspend warnings.
- **Minimal Fix:** Either evaluate `"weekly"` budgets over the current 7-day week (or normalize to monthly equivalent `× 52/12` clearly labeled), or remove `"weekly"` option if cycle-only budgets are intended.
- **Proving Test:** `backend/tests/audit/test_aggregates_db_audit.py::test_weekly_budget_scoped_to_week_not_full_month` (`XFAIL(strict=True)`)

#### `AUD-012` — AI `get_spending_by_category` Tool Inflates `sharePct` Over Top-N Rows Only
- **Severity:** High
- **Location:** `backend/app/ai/tools.py:396-409`
- **Current Formula:** `grand = sum(abs(int(r[1] or 0)) for r in rows) or 1` where `rows` already has `.limit(limit)`.
- **Correct Formula:** Compute `grand` over **all** matching expenses in the date range (un-limited), then compute `amt / grand * 100` for the top `limit` categories.
- **Failing Example:** Total spend is `Rs. 1,000.00` (`800` Rent, `200` Food). Asking AI for top 1 category (`limit=1`) returns Rent `sharePct: "100.0%"` instead of `"80.0%"`.
- **User Impact:** AI chat reports inflated category percentages that falsely sum to 100% across truncated top-N lists.
- **Minimal Fix:** Fetch total `SUM(amount)` for the period alongside the `.limit(limit)` query and use it as `grand`.
- **Proving Test:** `backend/tests/audit/test_aggregates_db_audit.py::test_ai_tools_category_share_pct_uses_total_expense_denominator` (`XFAIL(strict=True)`)

#### `AUD-013` — Multi-Currency IOUs Summed Raw in AI Tools, Person Sorting, and Cash Movement
- **Severity:** High
- **Location:** `backend/app/ai/tools.py:759-777`, `src/app/(workspace)/dashboard/ious/ious-client.tsx:148-150`, `backend/app/services/iou_service.py:329,430`
- **Current Formula:** `tools.py:761` adds `rem` across `USD` and `NPR` IOUs directly and formats the sum with profile `currency` (`"NPR"`). `ious-client.tsx:148-150` sorts person cards by raw `sum(outstandingMinor)` across currencies. `iou_service` adds `Iou.principal_minor` / `amount_minor` 1:1 into `Account.balance` regardless of currency mismatch.
- **Failing Example:** User has `$100.00` (`10000`) USD IOU and `Rs. 100.00` (`10000`) NPR IOU. `get_ious_summary` returns `totalOwedToYou: "NPR 200.00"`.
- **User Impact:** Corrupts IOU totals in AI assistant and mixes currencies into account balances when non-base IOU currencies are chosen.
- **Minimal Fix:** Group `get_ious_summary` totals by currency (matching `summarizePortfolio` in `src/lib/ious.ts:154`) and enforce `DECISION-05` for linked account cash movements.
- **Proving Test:** `backend/tests/audit/test_aggregates_db_audit.py::test_ai_tools_ious_summary_does_not_sum_mixed_currencies` (`XFAIL(strict=True)`)

#### `AUD-014` — Deleting Linked `iou_*` Transaction Leaves IOU `paid_minor`/`status` Stale; Forgiving Split IOU Double-Counts Expense
- **Severity:** High
- **Location:** `backend/app/services/ledger_service.py:169-205`, `backend/app/models/ious.py:54-60,98-100`, `backend/app/services/iou_service.py:452-535,583-635`
- **Current Formula:** Deleting an `iou_repayment` transaction via Transactions page reverses `Account.balance` and DB `ON DELETE SET NULL` sets `iou_payments.transaction_id = NULL`, leaving the `IouPayment` row intact (`paid_minor` and `status = 'settled'` unchanged). Separately, `convert_split_shares` leaves 100% of the parent `expense` in budgets/analytics, and forgiving a split IOU with `convert_to_expense=True` adds a *second* `expense` transaction.
- **Failing Example:** Lent `Rs. 200.00`, repaid `Rs. 200.00` (`status = 'settled'`). Deleting the repayment transaction restores `Account.balance` back down by `Rs. 200.00`, yet IOU still says `paidMinor = 20000`, `status = 'settled'`.
- **User Impact:** Cash balance and IOU debt state silently desynchronize; forgiving a split share double-counts spending.
- **Minimal Fix:** When `delete_transaction` deletes an `iou_repayment` (or `iou_lend`/`iou_borrow`), either block direct deletion with a prompt to delete from IOUs or delete the matching `IouPayment` and recompute `iou.status`; disallow `convert_to_expense=True` when `iou.source_split_id` is set (`DECISION-06`).
- **Proving Test:** `backend/tests/audit/test_aggregates_db_audit.py::test_deleting_iou_repayment_transaction_reverts_iou_paid_status` (`XFAIL(strict=True)`)

#### `AUD-015` — Plaid Initial Link Stores Credit Card Balances Positive While Sync Negates Them
- **Severity:** High
- **Location:** `backend/app/services/plaid_service.py:199` vs `:351-352`
- **Current Formula:** `exchange_and_store_token` writes `balance_minor = round(raw_balance * 100)` without checking `acc_type == "credit"`, whereas `sync_user_transactions` sets `balance_minor = -abs(balance_minor)` when `local.type == "credit"`.
- **Failing Example:** Linking a credit card with `$450.25` debt stores `+45025` in `accounts.balance` (breaking `report_service` Net Worth per `AUD-001`) until the first transaction sync runs.
- **User Impact:** Newly linked Plaid credit cards inflate backend Net Worth until synced.
- **Minimal Fix:** Apply `if acc_type == "credit": balance_minor = -abs(balance_minor)` in `exchange_and_store_token` (using `js_round`), matching `sync_user_transactions`.
- **Proving Test:** `backend/tests/audit/test_aggregates_db_audit.py::test_plaid_initial_link_negates_credit_balance` (`XFAIL(strict=True)`)

#### `AUD-016` — `UpcomingBillsWidget` Omits Repeated Weekly/Daily Occurrences, Includes Overdue in 7d/30d, and Disagrees with `SafeToSpendWidget`
- **Severity:** High
- **Location:** `src/components/dashboard/widgets/activity-and-bills-widgets.tsx:311-360`, `src/components/dashboard/widgets/safe-to-spend-and-budget-widgets.tsx:111-124`, `src/app/(workspace)/dashboard/dashboard-client.tsx:555-571`
- **Current Formula:** `UpcomingBillsWidget` inspects only the single `r.nextDate` per rule and includes `daysUntil < 0` (overdue) in `dueWeekCents` (`<= 7`) and `dueMonthCents` (`<= 30`). `SafeToSpendWidget` excludes overdue and caps at `activeCycle.end`. Logging a bill via `onLogBill` (`dashboard-client.tsx:555-571`) opens `TransactionFormSheet` without linking `recurringId` or advancing `nextDate`.
- **Failing Example:** A `Rs. 100` weekly bill due tomorrow + a `Rs. 200` overdue bill show `dueWeekCents = Rs. 300` and `dueMonthCents = Rs. 300` instead of `5 × 100 = Rs. 500` upcoming in 30 days (with `Rs. 200` shown separately as overdue).
- **User Impact:** Users misestimate upcoming 7-day / 30-day cash commitments and continue seeing manually paid bills as overdue.
- **Minimal Fix:** Expand recurring schedules within `[today, windowEnd]` via `calculateNextRecurringDate`, keep `overdueCents` separate from `dueWeekCents`/`dueMonthCents`, and link/advance `nextDate` on `onLogBill`.
- **Proving Test:** `src/lib/audit/recurring.audit.test.ts` (`AUD-016: UpcomingBillsWidget counts all weekly occurrences within 30 days...`, `it.fails`)

#### `AUD-017` — AI Modules, `report_service.category_rankings`, and KPI Fallback Omit `transfer_group_id IS NULL` / Date Filters
- **Severity:** High
- **Location:** `backend/app/ai/{tools.py,chat.py,reports.py,forecasting.py,anomaly.py}`, `backend/app/services/report_service.py:155`, `backend/app/services/budget_service.py:102`, `src/components/dashboard/widgets/kpi-calculations.ts:184-196`
- **Current Formula:** `dashboard_service.py:49,84` and `report_service.py:113` exclude `transfer_group_id IS NOT NULL`, whereas AI queries, `report_service.category_rankings`, and `budget_service` omit that check. Meanwhile, `kpi-calculations.ts:184-196` sums all `transactions` without date or IOU filters whenever `ceCents === 0` or `ciCents === 0`.
- **Failing Example:** Any `expense` row carrying a `transfer_group_id` is excluded by Dashboard & `report_service` totals (`0.00`) yet included by `ai.tools.execute_chat_tool("get_spending_summary")` (`500.00`). On `kpi-calculations.ts:191`, viewing an empty month causes `ciCents` to fall back to all-time `transactions` income (`40,025.00` instead of `0.00` — observed directly while running `AUD-024`!).
- **User Impact:** Dashboard/Reports and AI Assistant disagree on totals when grouped transfers exist; empty months display non-zero income/expense in KPIs.
- **Minimal Fix:** Add `Transaction.transfer_group_id.is_(None)` to all income/expense/budget/AI queries and remove the undated fallback in `kpi-calculations.ts:184-196`.
- **Proving Test:** `backend/tests/audit/test_aggregates_db_audit.py::test_ai_tools_exclude_expense_with_transfer_group_id` (`XFAIL(strict=True)`)

#### `AUD-018` — `useKpiCalculations` Investment Trend Mixes `savings` Flows Into an `investment`-Only Balance
- **Severity:** High
- **Location:** `src/components/dashboard/widgets/kpi-calculations.ts:284-320` vs `backend/app/services/dashboard_service.py:74-86`
- **Current Formula:** `investmentValue` sums `accounts` where `type.includes("invest")`, while `netInvChangeCents` reads `aggregates.investmentFlows` (or fallback `invest || saving`), which includes `savings` accounts.
- **Failing Example:** Investment account = `Rs. 5,000` (`500000`), Savings account receives `Rs. 2,000` (`200000`) income, `0` investment transactions. `prevInv = 5000 - 2000 = 3000` → displays **`+66.7%`** investment gain instead of `+0.0%`.
- **User Impact:** Savings deposits/withdrawals fabricate huge positive or negative investment return percentages on the Investments KPI card.
- **Minimal Fix:** Filter `dashboard_service.investment_task` (or split `investmentFlows` from `savingsFlows`) to `LOWER(a.type) LIKE '%invest%'` (matching `kpi-calculations.ts:285`).
- **Proving Test:** `src/lib/audit/kpi-and-widgets.audit.test.tsx` (`AUD-018: useKpiCalculations investmentTrend excludes savings account flows...`, `it.fails`)

---

### Medium Findings

#### `AUD-019` — `SplitToIouSheet` Accepts `99.5%`–`100.49%` Percentage Totals
- **Severity:** Medium
- **Location:** `src/components/ious/split-to-iou-sheet.tsx:166,365,407`
- **Current Formula:** `Math.round(pctTotal) !== 100`
- **Correct Formula:** `Math.abs(pctTotal - 100) > 0.01` (or exact `Math.round(pctTotal * 100) !== 10000`)
- **Failing Example:** `50.0%` + `50.4%` = `100.4%` (`Math.round(100.4) === 100` → passes!) and `calculatePercentageSplit` silently reduces the last friend's share to `49.6%`. `99.99%` and `100.01%` also pass.
- **User Impact:** Users can submit invalid percentage splits whose discrepancy silently shifts onto the last friend.
- **Minimal Fix:** Validate `Math.abs(pctTotal - 100) > 0.01`.
- **Proving Test:** `src/lib/audit/ious-and-splits.audit.test.ts` (`AUD-019: SplitToIouSheet rejects percentage totals of 99.99% and 100.01%...`, `it.fails`)

#### `AUD-020` — `anomaly.py` Raises `ZeroDivisionError` When Peer Category Mean Is `0`
- **Severity:** Medium
- **Location:** `backend/app/ai/anomaly.py:134, 391`
- **Current Formula:** `f"{_fmt(t['amount'])} is {t['amount'] / mean:.1f}x the category average..."` (`_effective_stdev` prevents `z` div/0, but `t['amount'] / mean` is unguarded).
- **Failing Example:** 5 historical `0`-amount rows + 1 `5000` row (`mean = 0.0`) → `ZeroDivisionError: float division by zero`.
- **User Impact:** Crashes anomaly detection scan when zero-amount history exists in a category.
- **Minimal Fix:** Guard `mean > 0` before formatting the `x` ratio (e.g., omit `x` multiplier when `mean <= 0`).
- **Proving Test:** `backend/tests/audit/test_ai_and_services_audit.py::test_anomaly_zero_mean_does_not_raise_zero_division` (`XFAIL(strict=True)`)

#### `AUD-021` — `forecasting.py` Drops Uncategorized Expenses From `spentSoFar` & `projectedTotal`
- **Severity:** Medium
- **Location:** `backend/app/ai/forecasting.py:182-183, 196`
- **Current Formula:** `spent_by_category = {cid: int(-total) for cid, total in pace_rows if cid is not None}; spent_so_far = sum(spent_by_category.values())`
- **Failing Example:** User spends `Rs. 250.00` uncategorized (`category_id = None`) in the current month (`days_elapsed = 15`). `spentSoFar` returns `0` instead of `25000`, and `projectedTotal` returns `0` instead of `50000`.
- **User Impact:** Current-month pace and full-month projection undercount whenever uncategorized expenses exist (including CSV/Quick-Add imports).
- **Minimal Fix:** Sum all `pace_rows` (`sum(int(-total) for _, total in pace_rows)`) for `spent_so_far`, keeping `if cid is not None` only for `spent_by_category`.
- **Proving Test:** `backend/tests/audit/test_aggregates_db_audit.py::test_forecasting_includes_uncategorized_expenses_in_spent_so_far` (`XFAIL(strict=True)`)

#### `AUD-022` — `parseUserAmount` / `parse_user_amount` Edge Cases & `transfer` Sign Preservation
- **Severity:** Medium
- **Location:** `src/lib/financial.ts:59-106`, `backend/app/utils/money.py:39-91`
- **Current Formula:** (a) Scientific notation `"1e3"` parses as `1000`; (b) `"-$200"` fails to `NaN` because `-` precedes `$`; (c) `"1 234,56"` fails to `NaN`; (d) Python `replace(" ", "")` fails on `"1\t000"` (`NaN`) while TS `replace(/\s/g, "")` returns `1000`; (e) `calculateTransactionAmount(-100, "transfer")` returns `-10000` (raw sign preserved).
- **Failing Example:** Pasting `"-$200"` or `"1 234,56"` fails validation (`NaN`); `"1e3"` silently turns into `1,000`; `"1\t000"` returns `1000` in TS vs `NaN` in Python.
- **User Impact:** Inconsistent input parsing across TS/Python and silent acceptance/rejection of pasted bank formats.
- **Minimal Fix:** Handle leading sign before currency symbol (`^[+-]?\s*(Rs\.?|...)?`), strip `\s` uniformly in both TS and Python before comma/dot branching, reject `[eE]` scientific notation in user money strings, and make `calculateTransactionAmount` reject or normalize `'transfer'`.
- **Proving Test:** `src/lib/audit/money-and-parity.audit.test.ts` (`AUD-022` ×4 `it.fails`); `backend/tests/audit/test_money_and_parity_audit.py::test_parse_user_amount_tab_separator_parity` & `test_calculate_transaction_amount_transfer_sign` (`XFAIL(strict=True)`)

#### `AUD-023` — `BudgetProgressWidget` Tier S Renders Double-Negative Overspend Label
- **Severity:** Medium
- **Location:** `src/components/dashboard/widgets/safe-to-spend-and-budget-widgets.tsx:576-578`
- **Current Formula:** `<HeroMoney cents={totalLimitCents - totalSpentCents} />` followed by `"over budget"`.
- **Failing Example:** Limit `20000` (`Rs. 200`), Spent `25000` (`Rs. 250`) → displays **`"-Rs. 50.00 over budget"`** (double negative).
- **User Impact:** Confusing/contradictory overspend phrasing on compact dashboard cards (`DECISION-03`).
- **Minimal Fix:** Pass `Math.abs(totalLimitCents - totalSpentCents)` when `totalSpentCents > totalLimitCents` (e.g., `"Rs. 50.00 over budget"`).
- **Proving Test:** `src/lib/audit/kpi-and-widgets.audit.test.tsx` (`AUD-023: BudgetProgressWidget Tier S does not render double-negative...`, `it.fails`)

#### `AUD-024` — `useKpiCalculations` Ignores `last30days`/`ytd`/`all` Period Filters & Hardcodes `totalDays: 30`
- **Severity:** Medium
- **Location:** `src/components/dashboard/widgets/kpi-calculations.ts:44-67`
- **Current Formula:** Only `selectedPeriod.type === "cycle" || "month"` is handled; `"last30days"`, `"ytd"`, and `"all"` fall through to `getCurrentCycle(budgetCycle)`. Also, lines `49-59` hardcode `totalDays: 30` when `start`/`end` are provided.
- **Failing Example:** Selecting `"All Time"` in `DashboardDateFilter` updates `CategorySpendingWidget` (`filteredTransactions`), while KPI Income/Expense cards still show only the current cycle (`502,500` Nov instead of `4,002,500` All Time when not falling back to line 191).
- **User Impact:** KPI cards and category widgets show different date ranges when `Last 30 Days`, `YTD`, or `All Time` is active.
- **Minimal Fix:** Compute `cur` / `prev` across all `DashboardDateFilter` period types (`last30days`, `ytd`, `all`) using actual calendar `differenceInCalendarDays + 1` for `totalDays`.
- **Proving Test:** `src/lib/audit/kpi-and-widgets.audit.test.tsx` (`AUD-024: useKpiCalculations honors 'all' period...`, `it.fails`)

#### `AUD-025` — Goal Progress Displays `99.6%` as `"100%"`, Excludes Overdue in Summary, & Discards Contribution Date/Note
- **Severity:** Medium
- **Location:** `src/app/(workspace)/dashboard/goals/goals-client.tsx:23-29,61,87-93`, `src/components/goals/goal-card-item.tsx:93`, `src/components/goals/goal-progress-sheet.tsx:74-80`, `src/app/(workspace)/dashboard/actions/goal-actions.ts:80`
- **Current Formula:** `goal.percent.toFixed(0)%` rounds `99.65%` to `"100%"` even when `remaining = Rs. 70.00` and `computedStatus = "Active"`. `GoalStatsSummary` filters `Active` only (excluding `Overdue` goals), whereas `SavingsGoalsWidget` includes `Overdue`. `GoalProgressSheet` renders `date` & `note` inputs that `goal-actions.ts:80` silently drops. Also `save_goal` update omits status sync if `target_amount` is lowered below `current_amount`.
- **Failing Example:** Goal `19,930 / 20,000` (`99.65%`) renders `"100%"` on the card alongside `"Rs. 70.00 to go"`.
- **User Impact:** Premature `"100%"` badge while unfunded; summary cards disagree with dashboard widget when overdue goals exist; contribution date/notes are silently lost.
- **Minimal Fix:** Floor or cap uncompleted percentage at `99%` (`cur < tgt ? Math.min(99, Math.round(...)) : 100`), align Overdue inclusion across `GoalStatsSummary` and `SavingsGoalsWidget`, and either remove or persist contribution `date`/`note`.
- **Proving Test:** `src/lib/audit/kpi-and-widgets.audit.test.tsx` (`AUD-025: GoalCardItem does not render uncompleted 99.65% goal as '100%'`, `it.fails`)

#### `AUD-026` — Recurring Cron Skips Overdue Occurrence on Expiry, Doesn't Catch Up Missed Runs, & Misses Forecast Cache
- **Severity:** Medium
- **Location:** `backend/app/services/cron_service.py:72-119`
- **Current Formula:** `_process_one` checks `if locked.end_date and locked.end_date < now:` *before* posting `locked.next_date`, expiring without posting when `next_date <= end_date < now`. Each run advances only 1 period (`calculate_next_recurring_date`) and invalidates `accounts`/`dashboard` caches but not `forecast:{user_id}`.
- **Failing Example:** Rule due `2026-11-15` with `end_date = 2026-11-18`. Cron runs `2026-11-20` → sets `status = 'paused'`, `0` transaction posted, `Account.balance` unchanged (`100000` instead of `90000`).
- **User Impact:** Final scheduled recurring payments before an `end_date` are silently skipped if cron runs late.
- **Minimal Fix:** Only expire *before* posting if `locked.next_date > locked.end_date`; loop catch-up occurrences (bounded) or document single-step, and invalidate `forecast:{user_id}`.
- **Proving Test:** `backend/tests/audit/test_aggregates_db_audit.py::test_cron_posts_overdue_occurrence_before_expiring_end_date` (`XFAIL(strict=True)`)

#### `AUD-027` — Privacy Mode Leaks in Quick-Add Candidate Popover, Batch Review, & Receipt Scanner; Hides Misparsed Preview
- **Severity:** Medium
- **Location:** `src/components/transactions/quick-add-bar.tsx:610,989,1126-1144`, `src/components/transactions/scan-receipt-dialog.tsx:343`
- **Current Formula:** `quick-add-bar.tsx:610` calls `formatMoney(centsOption, { currency })` without `privacy: isPrivacyMode`; `:1126-1144` renders raw `<Input type="number">` in batch review; `scan-receipt-dialog.tsx:343` puts unmasked `formatMoney(li.price)` into notes. Conversely, `:989` passes `disablePeek` to `<Money>`, so in privacy mode `"500 on 5th"` masks the amount chip as `"••••"` before `Enter` auto-saves it.
- **Failing Example:** Typing `"Coffee 120 350 cash"` with `privacyMask: true` and clicking Amount reveals `"Rs. 120.00"` and `"Rs. 350.00"` in plain text.
- **User Impact:** Financial values leak on-screen during privacy mode in Quick-Add/OCR, while single-line Quick-Add preview hides parsed amounts from verification before save.
- **Minimal Fix:** Pass `privacy: isPrivacyMode` to `formatMoney` in `quick-add-bar.tsx:610` & `scan-receipt-dialog.tsx:343`, use `CurrencyInput` in batch review, and require explicit confirm (or allow click-to-peek) when privacy mode masks an active Quick-Add parse.
- **Proving Test:** `src/lib/audit/privacy.audit.test.tsx` (`AUD-027` ×2 `it.fails`)

#### `AUD-028` — NEPSE Snapshot Uses Python Banker's `round()`, Drifts `total_invested`, and `js_fixed` Negative-Tie Mismatch
- **Severity:** Medium
- **Location:** `backend/app/services/investment_service.py:243,493,515` vs `src/app/(workspace)/dashboard/investments/portfolios/portfolios-client.tsx:94,97`; `backend/app/utils/jscompat.py:23-28`
- **Current Formula:** `sync_nepse_snapshots` uses `round(s["ltp"] * 100)` (`ROUND_HALF_EVEN`) instead of `js_round`, and sums `h.total_invested` (`new_qty * rounded_wac` per trade) while `portfolios-client` computes `qty * avg_buy_price` and `PortfolioHoldingsWidget` computes in major float rupees. Separately, `js_fixed(-0.125, 2)` returns `-0.12` (`ROUND_HALF_DOWN`) vs JS `(-0.125).toFixed(2)` `"-0.13"`.
- **Failing Example:** Negative percentage `-0.125%` returns `-0.12` in Python `js_fixed` vs `-0.13` in TypeScript `nepse-wac.ts:122`.
- **User Impact:** Minor cross-layer P&L/snapshot drift on half-cent LTPs and negative half-ties.
- **Minimal Fix:** Use `js_round` in `sync_nepse_snapshots`, unify `total_invested` calculation, and use `ROUND_HALF_UP` for magnitude in `js_fixed` (`DECISION-01`).
- **Proving Test:** `backend/tests/audit/test_money_and_parity_audit.py::test_js_fixed_negative_tie_matches_js_to_fixed` (`XFAIL(strict=True)`)

#### `AUD-029` — Client vs Server CSV Export Schema/Scope Mismatch (`limit=100` Cap) & Archive Omissions
- **Severity:** Medium
- **Location:** `src/app/(workspace)/dashboard/transactions/transactions-client.tsx:248-278`, `src/app/(workspace)/dashboard/transactions/page.tsx:23` vs `backend/app/services/export_service.py:24-114`
- **Current Formula:** Transactions-page CSV export exports only `filteredTransactions` from `initialTransactions` (hard-capped at `limit=100`), omits `Status`, uses `"Oct 5, 2026"` & unpadded `amount / 100`, whereas Settings CSV export dumps all DB rows in `YYYY-MM-DD` with `.2f` decimals. JSON Archive omits `Preset` and `RecurringTransaction` tables.
- **User Impact:** Users with >100 transactions clicking "Export" on the Transactions page silently receive an incomplete CSV missing older transactions.
- **Minimal Fix:** Delegate Transactions-page "Export All" to `/api/export/transactions` (with active filters as query params) and include `presets` & `recurring_transactions` in `export_archive`.
- **Proving Test:** **UNVERIFIED at runtime** (verified by static inspection of `transactions/page.tsx:23`, `transactions-client.tsx:248-278`, and `export_service.py:24-114`).

#### `AUD-030` — AI Chat `_heuristic_intent` Crashes on `"top 0"` Prompt (`ValidationError`)
- **Severity:** Medium
- **Location:** `backend/app/ai/chat.py:277-278`, `backend/app/schemas/ai.py:105`
- **Current Formula:** `top_n = min(int(word), 20)` without lower bound `max(1, ...)` while `ChatIntent.top_n` enforces `ge=1`.
- **Failing Example:** `_heuristic_intent("show top 0 expenses", ["Food"])` passes `top_n=0` to `ChatIntent` → raises `pydantic.ValidationError`.
- **User Impact:** Deterministic heuristic chat fallback crashes on `"top 0"` queries.
- **Minimal Fix:** `top_n = max(1, min(int(word), 20))` (or ignore `int(word) <= 0`).
- **Proving Test:** `backend/tests/audit/test_ai_and_services_audit.py::test_chat_heuristic_intent_top_zero_safe` (`XFAIL(strict=True)`)

---

### Low Findings

#### `AUD-031` — AI Report Negative Currency Sign Order (`"NPR -500.00"`) & PDF `?` Transliteration Loss
- **Severity:** Low
- **Location:** `backend/app/ai/reports.py:216-217, 500-543`
- **Current Formula:** `_money` does `f"{currency} {minor / 100:,.2f}"` (`"NPR -500.00"` vs `"-NPR 500.00"`), and `report_to_pdf` encodes `.encode("latin-1", "replace")` turning `₹`, `रू`, `€` into `?`.
- **Proving Test:** `backend/tests/audit/test_ai_and_services_audit.py::test_ai_reports_negative_money_sign_placement` & `test_ai_reports_pdf_preserves_unicode_currency` (`XFAIL(strict=True)`)

#### `AUD-032` — `get_investment_portfolio` AI Tool Mixes Profile Currency With Hardcoded `"NPR"`
- **Severity:** Low
- **Location:** `backend/app/ai/tools.py:811, 820-821` (also `total_invested` sums only `.limit(15)` rows at `:805`)
- **Current Formula:** Top-level `totalInvested` formats with profile `currency` (`"USD"`), while per-holding `avgBuyPrice` and `totalInvested` hardcode `"NPR"`.
- **Proving Test:** `backend/tests/audit/test_aggregates_db_audit.py::test_ai_tools_investment_portfolio_currency_consistency` (`XFAIL(strict=True)`)

#### `AUD-033` — Divergent Savings Rate Clamps & Percentage-Point Trend Labeled With `%`
- **Severity:** Low
- **Location:** `src/app/(workspace)/dashboard/reports/reports-client.tsx:88,146,170,234`, `backend/app/services/report_service.py:136-149,198`, `cash-flow-and-spending-widgets.tsx:111`, `goals-wealth-insights-widgets.tsx:1026`
- **Current Formula:** 4 different clamps (`[0,100]`, `>=0` uncapped, `[-100,100]`, unclamped); `savingsRateTrend = current.savingsRate - last.savingsRate` (percentage points) is displayed with `%` (`+5.0%` instead of `+5.0 pts`).
- **Proving Test:** **UNVERIFIED as failing test** (`DECISION-02` documents current clamps in `money-and-parity.audit.test.ts`).

#### `AUD-034` — Naive-UTC `RecurringTransactionsGrid` Date Rendering & Unstable Same-Day Transaction Tiebreak
- **Severity:** Low
- **Location:** `src/components/transactions/recurring-transactions-grid.tsx:48`, `backend/app/services/ledger_service.py:325`, `dashboard_service.py:232`, `report_service.py:50`
- **Current Formula:** `new Date(rt.nextDate).toLocaleDateString()` interprets naive UTC strings as local time; all transaction queries order solely by `date DESC` without secondary `created_at DESC, id DESC` tiebreaker.
- **Proving Test:** **UNVERIFIED at runtime** (verified by static code inspection).

#### `AUD-035` — No Post-LLM Numeric Verification on OCR Extraction or AI Prose Summaries
- **Severity:** Low
- **Location:** `backend/app/ai/ocr.py:63-126`, `chat.py:498-534,976-1028`, `reports.py:293-328`, `forecasting.py:269-332`, `anomaly.py:231-268`
- **Current Formula:** `ocr.py` checks `0 < total_minor <= 2B` without reconciling `sum(line_items.qty * price) + tax == total`; prose LLM outputs (`chat`, `reports`, `forecasting`, `anomaly`) have no deterministic regex/number check verifying quoted numbers match the computed JSON facts.
- **Proving Test:** **UNVERIFIED at runtime** (verified by static code inspection).

### UNVERIFIED Items (Not Proven by Automated Test)
- `AUD-009` (silent SSR `.catch(() => [])` error swallowing in `dashboard/page.tsx`, `ious/page.tsx`, `budgets/page.tsx`) — verified statically; no Next.js RSC failure integration test run.
- `AUD-029` (100-row client CSV export cap vs server full export, archive omitting `Preset`/`RecurringTransaction`) — verified statically; no E2E route export test run.
- `AUD-034` (same-day ordering tiebreaker & `RecurringTransactionsGrid` naive date formatting) — verified statically.
- `AUD-035` (LLM prose hallucination vs JSON facts / OCR line-item reconciliation) — verified statically (live AI calls skipped in test suite).
- `report_service.py:191-200` vs `kpi-calculations.ts:219-270` percent-change-from-zero convention (`0%` on Reports vs `+100%` on Dashboard KPIs) — verified statically.

---

## 4. Cross-Layer Inconsistencies (TS ↔ Python ↔ SQL)

Shared parity vectors in `tests/golden/parity-vectors.json` ran identically across Vitest (`money-and-parity.audit.test.ts`) and Pytest (`test_money_and_parity_audit.py`), and the golden dataset in `tests/golden/golden-ledger.json` ran against real PostgreSQL 18.7 (`test_aggregates_db_audit.py`) and React `useKpiCalculations` (`kpi-and-widgets.audit.test.tsx`).

| Metric / Rule | TypeScript (Client) | Python / SQL (Server) | Observed Parity Result |
|---|---|---|---|
| `toMinorUnits` / `to_minor_units` | `financial.ts:7-12` | `money.py:25-31` | **EXACT MATCH** on all parity vectors (`1.005→101`, `-1.005→-101`, `0.1+0.2→30`) |
| `parseUserAmount` / `parse_user_amount` | `financial.ts:59-96` (`\s`) | `money.py:39-81` (`" "`) | **DIVERGES** on tabs/NBSP (`"1\t000"` → `1000` TS vs `NaN` Py, `AUD-022`) |
| `calculateNextRecurringDate` / `calculate_next_recurring_date` | `financial.ts:172-199` | `recurring.py:12-51` | **EXACT MATCH** on all parity vectors (Jan 31→Feb 28/29→Mar 31, Feb 29 leap year) |
| `getCycleFor` / `get_cycle_for` | `budget-cycle.ts:190` | `dates.py:140` | **EXACT MATCH** on all parity vectors + 2024 leap-year contiguous partition |
| NEPSE Fees, WAC, Realized/Unrealized/Day P&L | `nepse-wac.ts` | `nepse_wac.py` | **MATCH** on vectors; **DIVERGES** on negative half-ties in `js_fixed` (`AUD-028`) and `sync_nepse_snapshots` `round()` |
| **Net Worth (Liability Accounts)** | Subtracts `abs(credit/loan/liab)` (`kpi-calculations.ts:88`) | Sums raw `a.balance` (`report_service.py:86`, `tools.py:557`) | **MISMATCH** (`Rs. 600` client vs `Rs. 1,400` server when credit balance stored positive, `AUD-001`) |
| **Income / Expense Totals** | Dashboard KPI & widgets match SQL on golden ledger (`4002500`/`1291000`) | `dashboard_service.py:49` & `report_service.py:113` match; AI tools omit `transfer_group_id IS NULL`; `report_service:158` drops today `<12:00 UTC` | **MISMATCH** (`AUD-006`, `AUD-017`) |
| **Percent Change From Zero** | `kpi-calculations.ts` returns `+100%` (or `"—"` if `!hasPriorData`) | `report_service.py:191-200` returns `0%`; `ai/reports.py:180` returns `None` (`"n/a"`) | **MISMATCH** across Dashboard, Reports, and AI Reports |
| **Savings Rate Clamping** | `ReportsClient` `>=0`; `CashFlowWidget` `[-100,100]`; `MonthlyRecap` unclamped | `report_service` & `ai/reports` `[0,100]` | **MISMATCH** (`AUD-033`, `DECISION-02`) |
| **CSV Exports** | `limit=100`, 9 cols, locale date, unpadded float | All rows, 8 cols, ISO date, `.2f` | **MISMATCH** (`AUD-029`) |

---

## 5. Data Completeness Gaps (Phase 5)

Evaluating every screen against the user's 7 core financial questions:

| Question | Screen(s) | Present? | Labeled (Period / Currency / Scope)? | Identical Across Screens? | Drill-Down Path? | Gaps & Loading/Empty/Error Risks |
|---|---|---|---|---|---|---|
| **1. How much money do I have right now (per account & total, in base currency)?** | Dashboard (`NetWorthWidget`, `AccountsOverviewWidget`, KPI), `/dashboard/accounts` | **Yes** | Currency shown via `<Money>`; Assets vs Debt separated. **Gap:** Liability card balances show `-` without clarifying whether `credit_limit` is entered (`accounts-client.tsx` omits `credit_limit` field!). | **No** (`AUD-001`, `AUD-015`: backend `report_service` & initial Plaid link disagree on positive credit balances). | **Yes** (Widgets → `/dashboard/accounts`). **Gap:** Accounts page doesn't link to per-account filtered transactions. | `accounts/loading.tsx` present; no `error.tsx`. |
| **2. How much have I earned, spent, and saved this period vs last period?** | Dashboard (KPIs, `CashFlowWidget`, `MonthlyRecapWidget`), `/dashboard/reports` | **Yes** | Period mostly labeled; **Gap:** `CashFlowWidget` S-tier & `kpi-calculations` when `"all"`/`"ytd"`/`"last30days"` selected (`AUD-024`) still show current cycle. `savingsRateTrend` labeled `%` instead of `pts` (`AUD-033`). | **No** (`AUD-008`, `AUD-017`, `AUD-024`, `AUD-033`, `0%` vs `+100%` from zero). | Partial (`MonthlyRecapWidget` filters dashboard; KPI cards navigate or toggle; no transaction list modal directly from KPI figure). | `dashboard/page.tsx:30-34` silently catches API errors as `[]`! |
| **3. Where did my money go (category, tag, merchant) & what changed?** | Dashboard (`CategorySpendingWidget`, `InsightsWidget`), `/dashboard/reports`, `/dashboard/transactions` | **Partial** (Category & Merchant present; **Trip/Event Tags ABSENT**, preset `#tags` only in `notes`) | **Gap:** `CategorySpendingWidget` slices top 5/6 without explicitly labeling "Top 6 of N" (`AUD-006` drops today `<12:00 UTC` on Reports; `MonthlyRecapWidget` `topCategory` hits 150-row cap `AUD-008`). | **No** (Dashboard uses 150-row slice / selected period; Reports uses 12-cycle window minus today `<12:00 UTC`). | **Yes** (Category bars/chips filter transactions via `onSelectCategory` or `/dashboard/transactions?q=`). | `transactions/page.tsx:23` capped at `100` rows initially (no total-count indicator). |
| **4. How much can I safely spend today/this week, and am I on pace?** | Dashboard (`SafeToSpendWidget`, `CycleProgressCard`, `SpendingTrendWidget`), `/dashboard/budgets` | **Yes** (today/cycle) | **Gap:** Safe-to-Spend **weekly** view absent (`safePerDay` only). `SafeToSpendWidget` falls back silently from budget → income → liquid cash without prominently warning which baseline switched when budgets aren't set. | **No** (`AUD-008` `BudgetProgressWidget` stale `b.spent`; `AUD-011` weekly budgets broken; `AUD-016` bills differ). | **Yes** (Links to `/dashboard/budgets`, `/dashboard/transactions`). | **`dashboard/page.tsx:32-33` `.catch(() => [])`** causes `SafeToSpendWidget` to show `0` bills & wrong baseline on transient backend error! `budgets/page.tsx:17` `.catch(() => null)` silently resets custom cycle day to `1`! |
| **5. What bills and subscriptions are coming, how much, and when?** | Dashboard (`UpcomingBillsWidget`), `/dashboard/transactions` (Recurring tab) | **Yes** (list present; **calendar view & monthly/annual normalization ABSENT**) | **Gap:** `UpcomingBillsWidget` labels `Next 7d` / `Next 30d` totals that silently include overdue items and miss repeated weekly/daily hits (`AUD-016`). | **No** (`UpcomingBillsWidget` vs `SafeToSpendWidget` `upcomingBillsCents`). | **Yes** (`UpcomingBillsWidget` → `/dashboard/transactions`, `onLogBill` opens sheet). | `dashboard/page.tsx:33` `.catch(() => [])` shows "0 upcoming bills" silently on error. |
| **6. Who owes me or whom do I owe, and how much?** | Dashboard (`IouSummaryWidget`), `/dashboard/ious` | **Yes** | Currency grouped per pill, **but** banner/widget `primary` picks alphabetically first currency (`EUR`/`NPR`/`USD`) regardless of user `defaultCurrency` (`ious-client.tsx:194`). | **No** (`IousClient` per-person list/detail shows single-tab `lent` OR `borrowed` instead of cross-direction net; AI tool `AUD-013` sums currencies raw). | **Yes** (`IouSummaryWidget` → `/dashboard/ious` → person timeline). | **`ious/page.tsx:15` `.catch(() => ({ people: [], ious: [] }))`** renders empty "No IOUs yet" (`0`) silently if backend fails! |
| **7. What will my balance and budget look like at the end of the period?** | `/dashboard/reports` (`ForecastSection` + `AiReportsSection`), `/dashboard/budgets` | **Partial** (Forecast tab has `projectedTotal` & `budgetAlerts`; `/dashboard/budgets` lacks end-of-cycle projected spend) | **Gap:** `ForecastSection` ignores custom `BudgetCycleConfig` (hardcodes calendar month `day=1` in `forecasting.py:103`) and Y-axis is 100× wrong (`AUD-002`). | **No** (`forecasting.py` drops uncategorized expenses `AUD-021`; `ai/reports.py` drops budgets outside top 5 `AUD-004`). | Partial (Forecast category list links nowhere; no click-through to underlying transactions). | `reports/loading.tsx` present; no `error.tsx`. |

---

## 6. Test Coverage Report & Verification Summary

### Baseline vs Audit Test Runs

| Suite | Baseline (Before Audit) | After Audit (With New Audit Tests) |
|---|---|---|
| **Frontend (`npx vitest run`)** | 54 passed / 2 failed files (**369 passed, 3 baseline failed** = 372) | 64 passed / 2 failed files (**405 passed, 19 expected fail (`it.fails`), 3 baseline failed** = 427) |
| **Frontend Audit Only (`npx vitest run src/lib/audit/`)** | — | **10 / 10 passed** (**36 passed, 19 expected fail** = 55) |
| **Frontend DST (`TZ=America/New_York ... budget-cycle.audit.test.ts`)** | — | **1 / 1 passed** (6 passed, 1 expected fail = 7) |
| **Backend (`pytest -q`, incl. local Postgres `127.0.0.1:55432`)** | 260 passed, 18 skipped *(17 DB skips + 1 live AI skip)* | **294 passed, 20 strict `xfail`, 1 skipped** *(live AI only)* = 315 |

*(Pre-existing baseline frontend failures left untouched: (1) `src/lib/dashboard/dashboard-v2.test.tsx > does not save while editing, reverts on Cancel, and persists only when clicking Done` — 27–30s timeout under parallel load; (2–3) `src/components/dashboard/widgets/dashboard-widgets.test.tsx` — `SavingsGoalsWidget` & `IouSummaryWidget` throw `invariant expected app router to be mounted` due to unmocked `useRouter`.)*

### New Test & Fixture Files Added

| File | Tests | Notes |
|---|---:|---|
| `tests/golden/golden-ledger.json` | — | Hand-computed golden ledger (`calc` expressions on every expectation) |
| `tests/golden/parity-vectors.json` | — | Shared TS ↔ Python vectors (`toMinorUnits`, `parseUserAmount`, savings rate, budgets, goals, recurring, cycles, NEPSE WAC) |
| `src/lib/audit/money-and-parity.audit.test.ts` | 14 | Parity vectors, parsing matrix, 4 `it.fails` (`AUD-022`), `DECISION-02`/`DECISION-03` |
| `src/lib/audit/currency-format.audit.test.ts` | 4 | Formatting + 2 `it.fails` (`AUD-003` JPY & BHD) |
| `src/lib/audit/budget-cycle.audit.test.ts` | 7 | Mocked-clock month-end/leap/DST/cycle boundaries + 1 `it.fails` (`AUD-010`) |
| `src/lib/audit/recurring.audit.test.ts` | 2 | 31st/Feb 29 recovery + 1 `it.fails` (`AUD-016`) |
| `src/lib/audit/ious-and-splits.audit.test.ts` | 5 | Golden splits/IOUs + 1 `it.fails` (`AUD-019`) |
| `src/lib/audit/parser.audit.test.ts` | 4 | Quick-add `"5k"`, `"1.5m"`, `"rs 500"`, `"500 on 5th"`, `"yesterday"`, `"last friday"` |
| `src/lib/audit/kpi-and-widgets.audit.test.tsx` | 7 | Golden `useKpiCalculations` + 6 `it.fails` (`AUD-002`, `AUD-008`, `AUD-018`, `AUD-023`, `AUD-024`, `AUD-025`) |
| `src/lib/audit/privacy.audit.test.tsx` | 4 | Redaction & `<Money>` masking + 2 `it.fails` (`AUD-027`) |
| `src/lib/audit/csv-import.audit.test.tsx` | 2 | 2 `it.fails` (`AUD-007` re-import drop & EU decimal corruption) |
| `src/lib/audit/properties.audit.test.ts` | 6 | `fast-check` invariants (splits, transfers, balance reconciliation, round-trip, leap-year cycles) |
| `backend/tests/audit/test_money_and_parity_audit.py` | 13 | Shared parity vectors + 3 strict `xfail` (`AUD-022`, `AUD-028`) |
| `backend/tests/audit/test_ai_and_services_audit.py` | 5 | 5 strict `xfail` (`AUD-005`, `AUD-020`, `AUD-030`, `AUD-031` ×2) |
| `backend/tests/audit/test_properties_audit.py` | 6 | `hypothesis` invariants (minor/major, transfers, cycles, IOUs, budgets, NEPSE WAC) |
| `backend/tests/audit/test_aggregates_db_audit.py` | 13 | Real Postgres 18.7 golden verification + 11 strict `xfail` (`AUD-001`, `AUD-004`, `AUD-006`, `AUD-011`, `AUD-012`, `AUD-013`, `AUD-014`, `AUD-015`, `AUD-017`, `AUD-021`, `AUD-026`, `AUD-032`) |

### Coverage Gaps (Uncovered Calculation Code)

- **Backend (`pytest --cov=app`, overall `70%` across 8,247 statements):**
  - Core utils are well covered: `money.py` (`99%`, miss L106), `nepse_wac.py` (`99%`, miss L42), `dates.py` (`97%`), `recurring.py` (`96%`), `csv_sanitize.py` (`100%`), `jscompat.py` (`100%`), `report_service.py` (`97%`).
  - **Uncovered calculation / persistence paths:**
    - `app/services/ledger_service.py` (`54%`): edit/account-change (`L80-91, 105-141`), `import_transactions` (`L354-408`), `save_recurring` (`L423-468`).
    - `app/services/investment_service.py` (`67%`): `sync_nepse_snapshots` (`L492-545`), sell/edit edge paths (`L281-297, 360-486`).
    - `app/services/plaid_service.py` (`52%`): `sync_user_transactions` & `map_plaid_transaction_to_ledger` (`L136-140, 255-367`).
    - `app/services/export_service.py` (`67%`): `export_transactions_csv` & `export_archive` (`L46-77, 86-94`).
    - `app/services/preset_service.py` (`44%`): `log_preset`, `undo_preset_log`, `compute_preset_suggestions` (`L231-556`).
    - `app/services/goal_service.py` (`60%`): `save_goal`, `contribute_to_goal` (`L66-158`).
    - `app/services/cron_service.py` (`54%`): `process_recurring` batch loop & `_process_one` transaction body (`L37-50, 80-120`).
    - `app/ai/tools.py` (`31%`): `get_top_merchants` (`L421-444`), `get_budget_status` (`L460-505`), `get_upcoming_recurring` (`L512-532`), `get_account_balances` (`L549-557`), `search_transactions` (`L570-655`), `get_savings_goals` (`L672-714`).
    - `app/ai/anomaly.py` (`52%`): `check_single_transaction` & `detect_duplicate_charges` DB runners (`L221-435, 514-554`).
- **Frontend (`vitest --coverage --coverage.reportOnFailure` over `src/lib/**` and `src/components/dashboard/**`, overall `78.6%` stmts / `81.73%` lines):**
  - Core libs well covered: `currency.ts` (`98.24%`), `financial.ts` (`96.73%`, miss L35), `household.ts` (`98%`, miss L134,148), `budget-cycle.ts` (`90.21%`), `nepse-wac.ts` (`88%`, miss L25,27,29,115,135), `parser.ts` (`89.5%`), `ious.ts` (`86.55%`), `kpi-calculations.ts` (`83.79%`).
  - **Uncovered calculation / UI modules:**
    - `src/components/dashboard/widgets/widget-utils.ts` (`83.58%`, miss `L80-89, 145` client fallback loops).
    - `src/lib/onboarding/currency.ts` (`58.33%`, miss `localeForCurrency` `L66-83`).
    - Page/component client logic outside `src/lib/**` and `src/components/dashboard/**` (not instrumented in this coverage filter): `reports-client.tsx` (`displayData` & CSV summary), `planning-client.tsx`, `goals-client.tsx`, `ious-client.tsx` (card & sort math), `portfolios-client.tsx`, `buy-sell-stock-dialog.tsx`, `transactions-client.tsx` (`handleExport`).

### Test Dependencies & Config Changes Made (Test-Only)
- `package.json` & `package-lock.json`: added `fast-check` and `@vitest/coverage-v8@5.0.3` (`devDependencies`).
- `backend/requirements.txt`: added `hypothesis>=6.170` and `pytest-cov>=7.1` under `# dev / test` (installed into `backend/.venv`).
- **Zero application source files, existing tests, or database migrations were modified.**
