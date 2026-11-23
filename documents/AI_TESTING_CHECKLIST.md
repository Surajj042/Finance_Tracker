# AI Finance & Expense Intelligence — Testing Checklist

Every AI endpoint, with copy-paste `curl` payloads. All endpoints live under
`/api/v1`, require **`Authorization: Bearer <SUPABASE_ACCESS_TOKEN>`**, and are
visible in Swagger at `http://localhost:8000/docs`.

## 0. Setup

```bash
cd backend && uvicorn app.main:app --reload --port 8000

# Get a token: log into the frontend (localhost:3000), then from DevTools:
#   Application → Cookies/localStorage → sb-<project-ref>-auth-token → access_token
export TOKEN="<access-token>"
export API=http://localhost:8000/api/v1
```

AI behavior needs `AI_API_KEY` (+ optionally `AI_BASE_URL`, `AI_MODEL`,
`AI_VISION_MODEL`, `AI_EMBEDDING_MODEL`) in `backend/.env`. **Every feature
degrades gracefully without a key** — noted per endpoint below.

> **Shortcut**: after setting `AI_API_KEY`, the LLM-dependent paths (§2 and §6)
> can be verified in one command —
> `backend/.venv/bin/python scripts/verify_ai_live.py` — which generates a
> synthetic receipt, asserts the vision draft (90400 minor), runs the
> embeddings backfill + a SQL-path and semantic chat turn, checks persisted
> history, and cleans up its artifacts. The manual curls below stay useful for
> Swagger-style exploration.

## 1. Feature 2 — Auto-Categorization

| Test | Expect |
| :--- | :--- |
| Single categorize | `200`, `source` = `cache`/`history`/`ai`/`rules`; `categoryId` always belongs to the user |
| No AI key | falls back to `rules`/`none` (keyword table), never 500 |
| Bulk uncategorized | `200`, `updated`/`skipped`/`remaining` consistent |

```bash
curl -s $API/ai/categorize -H "Authorization: Bearer $TOKEN" -H 'Content-Type: application/json' \
  -d '{"merchant":"Starbucks", "description":"latte", "amount":45000, "type":"expense"}'

curl -s -X POST $API/ai/categorize/bulk -H "Authorization: Bearer $TOKEN"

curl -s $API/ai/categorize/correction -X POST -H "Authorization: Bearer $TOKEN" -H 'Content-Type: application/json' \
  -d '{"merchant":"Bhatbhateni", "categoryId":"<uuid-of-your-category>"}'
# then re-run categorize for that merchant → source must be "cache"
```

Hook check: `POST $API/transactions` without `categoryId` (or with one) →
after ~1s the saved transaction is categorized (or the correction cached) by
the background task.

## 2. Feature 1 — Scan Bill / Receipt

| Test | Expect |
| :--- | :--- |
| JPEG/PNG/WEBP receipt | `200` draft with merchant/date/total(minor)/lineItems; **nothing saved** until you save |
| PDF invoice (digital) | `200` — pypdf text path |
| Scanned PDF (no text layer) | `422` "PDF has no extractable text" |
| `image/gif` | `422` unsupported type |
| File > 10 MB | `422` "File too large" |
| No AI key | `503` "AI receipt scan unavailable…" |

```bash
curl -s $API/ai/scan-receipt -H "Authorization: Bearer $TOKEN" \
  -F "file=@/path/to/receipt.jpg;type=image/jpeg"
# UI: Transactions → "Scan Bill" → drop file → review fields → Save Transaction
```

## 3. Feature 3 — Anomaly Detection

| Test | Expect |
| :--- | :--- |
| First GET (empty flags) | runs a 90-day bootstrap scan, returns `anomalies` list |
| GET again | instant, persisted rows, no re-scan |
| Dismiss | `200`; item disappears from GET and is never resurrected |
| Create an outlier transaction | background check flags it within ~2s |
| Duplicate (same merchant+amount twice in 24h) | `duplicate_charge` flag on the later txn |

```bash
curl -s $API/ai/anomalies -H "Authorization: Bearer $TOKEN"

curl -s -X POST $API/ai/anomalies/scan -H "Authorization: Bearer $TOKEN"

curl -s -X PATCH $API/ai/anomalies/<ANOMALY_ID>/dismiss -H "Authorization: Bearer $TOKEN"
```

Statistical expectations (verify in Python): flags need ≥5 prior samples in the
category; z > 2.5 or amount above Q3 + 3·IQR (leave-one-out stats); frequency
spikes need >2× the usual weekly count with ≥4 transactions this week.

## 4. Feature 4 — Forecast

```bash
curl -s $API/ai/forecast -H "Authorization: Bearer $TOKEN"
```

Validate: `history` ≤ 12 months (minor units, expenses positive); `forecast`
`method` = `trend+weighted-avg` (≥6 months data) / `weighted-avg` (3-5) /
`simple-avg` (<3) / `insufficient-history`; `pace.projectedTotal` ==
`spentSoFar / daysElapsed × daysInMonth`; `budgetAlerts` only for budgets on
pace to be exceeded. Narrative is AI text when configured, deterministic
template otherwise — numbers in it must match the computed fields.

## 5. Feature 5 — AI Reports

```bash
# Generate (monthly = last complete month; quarterly = last complete quarter)
curl -s -X POST $API/ai/reports/generate -H "Authorization: Bearer $TOKEN" \
  -H 'Content-Type: application/json' -d '{"periodType":"monthly"}'

curl -s -X POST $API/ai/reports/generate -H "Authorization: Bearer $TOKEN" \
  -H 'Content-Type: application/json' \
  -d '{"periodType":"custom","startDate":"2026-11-01","endDate":"2026-11-15"}'

# invalid range → 422
curl -s -X POST $API/ai/reports/generate -H "Authorization: Bearer $TOKEN" \
  -H 'Content-Type: application/json' -d '{"periodType":"custom","startDate":"2026-11-02","endDate":"2026-11-01"}'

curl -s $API/ai/reports -H "Authorization: Bearer $TOKEN"          # list
curl -s $API/ai/reports/<REPORT_ID> -H "Authorization: Bearer $TOKEN"   # read (no LLM re-pay)
curl -s "$API/ai/reports/<REPORT_ID>/export?format=md" -H "Authorization: Bearer $TOKEN" > r.md
curl -s "$API/ai/reports/<REPORT_ID>/export?format=pdf" -H "Authorization: Bearer $TOKEN" > r.pdf
```

Validate: metrics section matches SQL sums (spot-check one category); the
narrative contains no number absent from the metrics; second read of the same
report is pure DB.

## 6. Feature 6 — Hybrid SQL + RAG Chat

```bash
# Backfill embeddings for historical transactions (needs AI key)
curl -s -X POST $API/ai/embeddings/backfill -H "Authorization: Bearer $TOKEN"

# Deterministic SQL question
curl -s $API/ai/chat -H "Authorization: Bearer $TOKEN" -H 'Content-Type: application/json' \
  -d '{"content":"How much did I spend on food last month?"}'

# Top-N question
curl -s $API/ai/chat -H "Authorization: Bearer $TOKEN" -H 'Content-Type: application/json' \
  -d '{"content":"What were my top 5 expenses this month?"}'

# Semantic question (pgvector path)
curl -s $API/ai/chat -H "Authorization: Bearer $TOKEN" -H 'Content-Type: application/json' \
  -d '{"content":"Did I buy any gifts recently?"}'

# History
curl -s $API/ai/chat/sessions -H "Authorization: Bearer $TOKEN"
curl -s $API/ai/chat/sessions/<SESSION_ID> -H "Authorization: Bearer $TOKEN"

# Continue a session
curl -s $API/ai/chat -H "Authorization: Bearer $TOKEN" -H 'Content-Type: application/json' \
  -d '{"sessionId":"<SESSION_ID>","content":"and the month before?"}'
```

Validate: answer numbers match a manual SQL check of your ledger; sources
chips cite real transactions; another user's token returns different/empty
results for the same question (strict user isolation); without an AI key the
deterministic answer builder still returns exact aggregates.

## 7. Regression gates (run after any AI change)

```bash
# Backend
cd backend && pytest -q && ruff check app tests
PYTHONPATH=. .venv/bin/python scripts/bench_live.py   # compare with README §Performance

# Frontend
npm run lint && npm test && npm run build

# Schema parity (models vs live DB)
backend/.venv/bin/python scripts/verify_live_db.py
```

Benchmark medians must stay in line with README §Performance Architecture
(transactions ~170ms, budgets ~150-320ms, accounts/categories ~5ms cached).
The AI additions are all off the hot path: background tasks run after the
response, and every AI endpoint is a new route (no existing route was slowed).
