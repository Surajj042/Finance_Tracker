# FinSpace Backend (FastAPI)

FastAPI backend owning 100% of FinSpace data access and business logic. Talks to the **same Supabase Postgres** as the legacy Next.js data layer. See [../documents/MIGRATION_PLAN.md](../documents/MIGRATION_PLAN.md).

## Layout

```
app/
├── main.py        # App factory: CORS, X-Process-Time middleware, /api/v1 routers, lifespan
├── deps.py        # get_current_user (Supabase JWT), get_db, require_cron_secret
├── core/          # config (Pydantic settings), database (async engine), security (JWT), cache (TTL)
├── utils/         # Financial kernel: money, dates, recurring, nepse_wac, csv_sanitize (+ jscompat parity helpers)
├── routers/       # HTTP layer — domain routers land here as each domain migrates
└── (services/, models/, schemas/ — added with the first domain migration)
tests/             # pytest — parity tests mirroring the Vitest suites in src/lib/*.test.ts
```

## Run

```bash
python3.12 -m venv .venv && source .venv/bin/activate
pip install -r requirements.txt
cp .env.example .env               # fill in DATABASE_URL + SUPABASE_*
uvicorn app.main:app --reload --port 8000
# Swagger UI: http://localhost:8000/docs
```

## Test

```bash
pytest                # full suite (no DB required — parity tests are pure)
ruff check app tests  # lint
```

## Conventions (binding — see ../documents/rules.md §9)

- Routers are thin: parse (Pydantic) → authorize (`get_current_user`) → delegate to a service → respond. **No SQL in routers.**
- Services own business rules + DB access; they take `AsyncSession` + verified `user_id` — never the request object.
- Every query/mutation filters by `user_id` (FastAPI connects as `postgres`, which bypasses RLS — the app layer is the primary tenant boundary).
- Money is integer minor units end-to-end (`int` only); JS `Math.round` parity goes through `app/utils/jscompat.py`.
- `X-Process-Time-ms` is on every response — never remove it; it is the migration's latency-isolation diagnostic.
