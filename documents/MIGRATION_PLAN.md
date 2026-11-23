# FinSpace — Phase 1 Migration Plan: Next.js Frontend + FastAPI Backend + Same Supabase Database

**Goal**: Move all data access and business logic out of Next.js into FastAPI (Python). Keep the Next.js App Router UI unchanged. Keep the exact same Supabase Postgres database (zero schema changes). Preserve Supabase Auth behavior. Prioritize performance and AI-readiness.

**Strategy**: Strangler-fig, domain-by-domain. The app ships after every step. Each domain migrates as: FastAPI endpoint live → Next.js rewired → old Next.js data path deleted.

> **STATUS (2026-11-22): Phase 1 executed end-to-end AND live-verified.** The backend (`backend/`, 47 routes) implements every domain; the frontend calls FastAPI exclusively (`src/lib/api/`); `src/db`, Drizzle, and the legacy Route Handlers are deleted. Gates: `pytest` 79/79, `npm test` 103/103, `npm run build` ✓. Live verification performed against the real project: **16/16 ORM models match production tables exactly**; 12 read-only service calls pass through the real transaction-pooler connection; **project signs ES256 JWTs (JWKS confirmed live)** — the validator dispatches by token algorithm (ES256 -> JWKS, HS256 -> secret) and needs no `SUPABASE_JWT_SECRET` for normal logins. Remaining: point an external scheduler (Supabase pg_cron / cron-job.org) at the backend `/api/v1/cron/*` endpoints with `CRON_SECRET` — Vercel Cron only reaches Vercel-hosted paths; re-verify anytime with `backend/scripts/verify_live_db.py`.

---

## 1. Recommended Project Structure

```
finance-tracker/
├── backend/                          # FastAPI (Python 3.12+) — new
│   ├── app/
│   │   ├── __init__.py
│   │   ├── main.py                   # App factory: CORS, middleware, /api/v1 routers, lifespan
│   │   ├── deps.py                   # Shared dependencies: get_current_user, get_db, require_cron_secret
│   │   ├── core/
│   │   │   ├── config.py             # Pydantic BaseSettings (env-driven)
│   │   │   ├── database.py           # async engine + session factory + Base
│   │   │   ├── security.py           # Supabase JWT validation (HS256 secret + JWKS)
│   │   │   └── cache.py              # Tiny TTL cache (market data, hot reads) — Redis later
│   │   ├── models/                   # SQLAlchemy 2.0 ORM models = existing tables (1:1)
│   │   │   ├── __init__.py
│   │   │   ├── profile.py            # profiles, plaid_items
│   │   │   ├── ledger.py             # accounts, categories, transactions
│   │   │   ├── planning.py           # budgets, savings_goals, recurring_transactions, recurring_executions
│   │   │   ├── dashboard.py          # dashboard_layouts
│   │   │   └── investments.py        # portfolios, portfolio_holdings, portfolio_transactions,
│   │   │                             #   portfolio_snapshots, watchlists, watchlist_items
│   │   ├── schemas/                  # Pydantic v2 request/response models (per domain)
│   │   │   ├── auth.py, accounts.py, categories.py, transactions.py, budgets.py,
│   │   │   ├── goals.py, recurring.py, dashboard.py, reports.py, investments.py,
│   │   │   ├── profile.py, exports.py, integrations.py
│   │   ├── routers/                  # HTTP layer only (validate → service → respond)
│   │   │   ├── auth.py, accounts.py, categories.py, transactions.py, budgets.py,
│   │   │   ├── goals.py, recurring.py, dashboard.py, reports.py, investments.py,
│   │   │   ├── profile.py, exports.py, plaid.py, ai.py, cron.py, health.py
│   │   ├── services/                 # Business logic + data access (the real engine)
│   │   │   ├── ledger_service.py     # transactions CRUD, double-entry transfers, balances
│   │   │   ├── account_service.py, category_service.py
│   │   │   ├── budget_service.py, goal_service.py, recurring_service.py
│   │   │   ├── dashboard_service.py  # aggregates (SQL-side), layout persistence
│   │   │   ├── report_service.py     # 12-month cash flow, net worth, categories
│   │   │   ├── investment_service.py # WAC engine, SEBON fees, P&L, snapshots
│   │   │   ├── export_service.py     # CSV sanitize + JSON archive
│   │   │   ├── profile_service.py    # profile + preferences JSONB
│   │   │   ├── market/               # sharehub.py (dual-tier + TTL cache)
│   │   │   └── ai/                   # (future) gemini.py, categorizer.py, insights.py
│   │   └── utils/                    # money.py (minor units), dates.py (UTC ranges),
│   │                                 #   recurring.py (anchor-day logic), csv_sanitize.py
│   ├── tests/                        # pytest: parity tests for financial kernel + API tests
│   ├── alembic/                      # EMPTY in Phase 1 (no schema changes) — for future Phase 2
│   ├── requirements.txt
│   ├── .env.example
│   └── README.md
├── src/                              # Next.js 16 — presentation only (existing, trimmed over time)
│   ├── app/                          # pages/layouts unchanged; data now via lib/api
│   ├── lib/api/                      # NEW: typed FastAPI client (server.ts, client.ts, types.ts)
│   ├── db/                           # Drizzle — DELETED at the end (no frontend DB access)
│   └── utils/supabase/               # Kept: Auth cookie/session handling only
├── supabase/migrations/              # unchanged
├── documents/                        # docs (this file, Architecture.md, rules.md …)
└── package.json
```

**Layering contract (backend)**: `router → service → model`. Routers never touch SQL; services never import FastAPI request objects (they take `AsyncSession` + `user_id`); models never contain business logic. This is what makes AI features drop-in later (§10).

---

## 2. FastAPI Setup

### 2.1 Dependencies — `backend/requirements.txt`

```
fastapi>=0.115
uvicorn[standard]>=0.32
sqlalchemy[asyncio]>=2.0.36
asyncpg>=0.30
pydantic>=2.9
pydantic-settings>=2.6
python-dotenv>=1.0
pyjwt>=2.10            # Supabase JWT validation
cryptography>=43       # RS/ES keys for JWKS
httpx>=0.28            # async calls: ShareHub, Plaid, Gemini, JWKS fetch
python-multipart>=0.0.12
# dev
pytest>=8.3
pytest-asyncio>=0.24
asgi-lifespan>=2.1
ruff>=0.8
```

> SQLModel is intentionally **not** used: it couples the Pydantic response shape to the table shape, which hurts for aggregates, nested holdings, and reports. SQLAlchemy 2.0 ORM models + separate Pydantic v2 schemas is the cleaner, faster pattern for a finance app.

### 2.2 Settings — `app/core/config.py`

```python
from functools import lru_cache
from pydantic_settings import BaseSettings, SettingsConfigDict

class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

    # Database — SAME Supabase Postgres
    database_url: str                      # postgresql+asyncpg://postgres.[ref]:[pwd]@aws-0-[region].pooler.supabase.com:5432/postgres

    # Supabase auth
    supabase_url: str
    supabase_jwt_secret: str | None = None  # HS256 (legacy JWT secret)
    supabase_audience: str = "authenticated"

    # CORS / internal
    cors_origins: str = "http://localhost:3000"
    api_internal_key: str | None = None

    # Integrations
    cron_secret: str | None = None
    plaid_client_id: str | None = None
    plaid_secret: str | None = None
    plaid_env: str = "sandbox"
    plaid_token_encryption_key: str | None = None
    gemini_api_key: str | None = None
    sharehub_api_key: str | None = None
    sharehub_base_url: str = "https://sharehubnepal.com"

    @property
    def cors_origin_list(self) -> list[str]:
        return [o.strip() for o in self.cors_origins.split(",") if o.strip()]

@lru_cache
def get_settings() -> Settings:
    return Settings()
```

### 2.3 Connecting to Supabase Postgres — which connection string

| Option | Host / Port | Verdict |
| :--- | :--- | :--- |
| **Session pooler** | `aws-0-[REGION].pooler.supabase.com:5432`, user `postgres.[PROJECT-REF]` | ✅ **Recommended.** Persistent connections behave like real Postgres sessions; full support for prepared statements; IPv4-compatible. |
| Direct | `db.[PROJECT-REF].supabase.co:5432` | OK if your host has IPv6; otherwise unusable. |
| Transaction pooler | `…pooler.supabase.com:6543` | Only if needed — then disable statement caching (below). |

Prefix for asyncpg: replace `postgres://` with `postgresql+asyncpg://`.

### 2.4 Async engine + session management — `app/core/database.py`

```python
from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker, create_async_engine
from sqlalchemy.orm import DeclarativeBase

class Base(DeclarativeBase):
    pass

engine = create_async_engine(
    settings.database_url,
    pool_size=10,            # steady-state connections
    max_overflow=20,         # burst headroom
    pool_pre_ping=True,      # recycle dead connections (Supabase idles them out) — mandatory
    pool_recycle=1800,       # proactively rotate before server-side timeout
    pool_use_lifo=True,      # keep idle connections warm at the back
    connect_args={"command_timeout": 15, "timeout": 10},
    # ONLY if using the transaction pooler (6543), add:
    # connect_args={"statement_cache_size": 0, "prepared_statement_cache_size": 0},
)

SessionLocal = async_sessionmaker(engine, class_=AsyncSession, expire_on_commit=False)
```

`expire_on_commit=False` so objects stay readable after commit (avoids lazy-load ambushes in async). Engine is a module singleton — one per process, never per request.

### 2.5 App factory — `app/main.py` (CORS + middleware + routers)

```python
from contextlib import asynccontextmanager
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from starlette.middleware.base import BaseHTTPMiddleware
import time

from app.core.config import get_settings
from app.core.database import engine
from app.routers import accounts, categories, transactions, budgets, goals, dashboard, reports, investments, profile, exports, plaid, ai, cron, health

settings = get_settings()

class TimingMiddleware(BaseHTTPMiddleware):
    async def dispatch(self, request, call_next):
        start = time.perf_counter()
        response = await call_next(request)
        response.headers["X-Process-Time-ms"] = f"{(time.perf_counter() - start) * 1000:.1f}"
        return response

@asynccontextmanager
async def lifespan(app: FastAPI):
    yield
    await engine.dispose()   # drain pool cleanly on shutdown

app = FastAPI(title="FinSpace API", version="1.0.0", lifespan=lifespan)

app.add_middleware(TimingMiddleware)
app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origin_list,       # explicit list — NEVER "*" with credentials
    allow_credentials=True,
    allow_methods=["GET", "POST", "PATCH", "PUT", "DELETE", "OPTIONS"],
    allow_headers=["Authorization", "Content-Type", "X-Internal-Key"],
)

api_prefix = "/api/v1"
for r in (health, accounts, categories, transactions, budgets, goals,
          dashboard, reports, investments, profile, exports, plaid, ai, cron):
    app.include_router(r.router, prefix=api_prefix)
```

### 2.6 Environment variables

Backend `backend/.env` — see README §Environment Setup (DATABASE_URL, SUPABASE_URL, SUPABASE_JWT_SECRET, CRON_SECRET, PLAID_*, GEMINI_API_KEY, SHAREHUB_API_KEY, CORS_ORIGINS). Frontend `.env.local` gains `NEXT_PUBLIC_API_URL` / `API_URL` / `API_INTERNAL_KEY`. **Never** put backend secrets into any `NEXT_PUBLIC_*` var.

---

## 3. CORS Configuration

- `allow_origins` = exact list from `CORS_ORIGINS` (localhost:3000 in dev; the production domain in prod). Wildcards are forbidden because the app uses `Authorization` headers and credential-bearing requests.
- `allow_credentials=True` only if you later send cookies; harmless to enable now and required for cookie-based flows.
- Explicit `allow_headers` including `Authorization` and `X-Internal-Key` — FastAPI's default echoes requested headers, but being explicit documents the contract.
- Preflight: FastAPI answers `OPTIONS` automatically via CORSMiddleware. If the backend sits behind a proxy (Caddy/Nginx in prod), ensure the proxy forwards `Origin` and `Access-Control-Request-*` headers.

---

## 4. Authentication Strategy (Phase 1)

**Principle**: Supabase Auth stays the identity provider. The browser keeps the exact same login/signup/OAuth UX (Next.js pages + `@supabase/ssr` cookies + `src/proxy.ts` session refresh — untouched). FastAPI only **validates** the JWT that Supabase already issued.

### 4.1 Token flow

```
Login (unchanged):  Browser → Supabase Auth → JWT stored in cookies (sb-* via @supabase/ssr)
RSC fetch:          Next.js server reads access_token from session → Authorization: Bearer … → FastAPI
Client fetch:       Browser reads access_token from supabase-js session → Authorization: Bearer … → FastAPI
FastAPI:            verify signature + exp → user_id = claims["sub"] → scope all queries
```

### 4.2 JWT validation — `app/core/security.py`

```python
import jwt  # PyJWT
from jwt import PyJWKClient, InvalidTokenError
from dataclasses import dataclass
from app.core.config import get_settings

settings = get_settings()

@dataclass(frozen=True)
class AuthUser:
    id: str
    email: str

_jwks_client = PyJWKClient(f"{settings.supabase_url}/auth/v1/.well-known/jwks.json", cache_keys=True)

def verify_supabase_token(token: str) -> AuthUser:
    """Validate a Supabase access token. Never trust a decoded-but-unverified payload."""
    try:
        if settings.supabase_jwt_secret:  # legacy HS256 projects
            payload = jwt.decode(
                token, settings.supabase_jwt_secret,
                algorithms=["HS256"], audience=settings.supabase_audience,
                options={"require": ["exp", "sub"]},
            )
        else:                             # asymmetric signing keys (new projects)
            key = _jwks_client.get_signing_key_from_jwt(token).key
            payload = jwt.decode(
                token, key, algorithms=["RS256", "ES256"],
                audience=settings.supabase_audience,
                options={"require": ["exp", "sub"]},
            )
        return AuthUser(id=payload["sub"], email=payload.get("email", ""))
    except InvalidTokenError as e:
        raise PermissionError(f"Invalid token: {e}") from e
```

This mirrors what the current code does with `supabase.auth.getClaims()` in `src/utils/supabase/server.ts` and `middleware.ts` — signature-verified, never client-supplied.

### 4.3 Protected routes pattern — `app/deps.py`

```python
from fastapi import Depends, HTTPException, Header, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from sqlalchemy.ext.asyncio import AsyncSession
from app.core.database import SessionLocal
from app.core.security import verify_supabase_token, AuthUser

bearer = HTTPBearer(auto_error=False)

async def get_db() -> AsyncSession:
    async with SessionLocal() as session:
        yield session

async def get_current_user(
    creds: HTTPAuthorizationCredentials | None = Depends(bearer),
) -> AuthUser:
    if not creds:
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Missing bearer token")
    try:
        return verify_supabase_token(creds.credentials)
    except PermissionError:
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Invalid or expired token")

async def require_cron_secret(authorization: str = Header(default="")) -> None:
    from app.core.config import get_settings
    if authorization != f"Bearer {get_settings().cron_secret}":
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Invalid cron secret")
```

Enforce auth **router-wide** so no endpoint can accidentally ship unprotected:

```python
router = APIRouter(prefix="/transactions", tags=["transactions"],
                   dependencies=[Depends(get_current_user)])
```

Routers take `user: AuthUser = Depends(get_current_user)` where the identity is needed. Identity **never** comes from query params, bodies, or custom headers — the Next.js middleware already strips `x-user-id` etc., and FastAPI ignores them too.

**Unchanged in Phase 1**: signup, login, OAuth callback (`/auth/callback`), password reset, `signOut({ scope: 'others' })`, account deletion UX. Account deletion's DB cascade logic moves to `profile_service.delete_account(user_id)` inside one transaction; the Supabase `auth.admin.deleteUser` call stays server-side (backend now, using the service-role key).

---

## 5. Migration Strategy (Step-by-Step)

### 5.1 Order of domains (prioritized, finance first, lowest-risk first)

| # | Domain | Why this order | What moves |
| :--- | :--- | :--- | :--- |
| 0 | Scaffold + auth bridge + `/healthz` | Foundation; proves DB connectivity + JWT validation | settings, engine, security, deps, CORS |
| 1 | **Categories** + **Accounts (read)** | Simple reads; fast win; feeds every page | list/create/delete + list accounts |
| 2 | **Transactions** (CRUD + transfer) | The core ledger; biggest performance win (dashboard loads) | paginated list w/ filters, create/update/delete, double-entry transfer, import |
| 3 | **Dashboard** (aggregates + layout) | The slowest page today; SQL-side aggregation + concurrency | summary, aggregates, layout GET/PUT |
| 4 | **Budgets** (+ progress) | Depends on transactions/categories | CRUD + progress computation |
| 5 | **Goals** | Self-contained | CRUD + contribute + status transitions |
| 6 | **Reports** | Pure reads over transactions | cash-flow, net-worth, categories, quarterly |
| 7 | **Profile & preferences** | Small; unblocks settings pages | profile GET/PATCH, preferences JSONB |
| 8 | **Investments** (market, portfolios, WAC, watchlists, IPO) | Largest domain; ShareHub service + cache move here | market proxy, portfolios CRUD, buy/sell, snapshots, watchlists, IPO |
| 9 | **Exports** (CSV/JSON) | Streaming endpoints | sanitized CSV, JSON archive |
| 10 | **Integrations** (Plaid, AI copilot) | External creds; unchanged behavior | link-token, exchange-token, sync, copilot |
| 11 | **Cron** (process-recurring, sync-nepse) | Repoint `vercel.json`; secret-protected | recurring execution + snapshot jobs |
| 12 | **Cleanup** | End of migration | delete `src/db/`, Drizzle deps, dead actions/handlers |

### 5.2 Per-domain migration loop (repeat for each domain)

1. **Backend**: add ORM models → Pydantic schemas → service (port business rules + parity tests) → router.
2. **Verify backend in isolation**: `pytest` + hit endpoints with a real Supabase token via `/docs` or a test script.
3. **Frontend rewire**: point the domain's Server Components and thin Server Actions at `src/lib/api/`.
4. **Parity check**: compare old vs new responses for a real user account (spot-check totals, budgets, transfers).
5. **Delete the old path**: remove the domain's Drizzle queries / Server Action logic / Route Handler. Server Actions stay only as thin revalidation façades where the UI needs `revalidatePath`.

### 5.3 How Server Actions / Route Handlers map to FastAPI

| Next.js today | Becomes |
| :--- | :--- |
| Server Action with `db.*` writes (e.g. `saveTransaction`) | Thin façade: read session → `fetch(API_URL + '/api/v1/transactions', { method: 'POST', body })` → `revalidatePath(...)` → return `{success, error}`. Logic now in `ledger_service`. |
| Server Action returning data for client components | Client calls FastAPI directly (saves a server hop) **or** RSC passes data down. |
| Route Handler `/api/export/*` (auth'd) | FastAPI `exports.py` (streaming `StreamingResponse`). |
| Route Handler `/api/cron/*` (secret) | FastAPI `cron.py` + `require_cron_secret`; `vercel.json` crons repointed to backend URL. |
| Route Handler `/api/nepse/market` | FastAPI `investments.py` `/market` with the same TTL cache in `services/market/sharehub.py`. |
| Route Handler `/api/plaid/*` | FastAPI `plaid.py`; Plaid Link still opens from the browser with a backend-issued `link_token`. |
| RSC pages querying `db` directly (dashboard, budgets, goals, reports, settings…) | RSC calls FastAPI with the user's bearer token; layout+page share via React `cache()`. |

**Keep on Supabase/Next.js (no FastAPI counterpart)**: `/auth/callback` (PKCE exchange), login/signup/password Server Actions — these are Supabase Auth flows, unchanged in Phase 1.

---

## 6. Data Access Layer (Finance focused)

### 6.1 Models — mirror the existing tables exactly

```python
# app/models/ledger.py (excerpt)
from datetime import datetime
from uuid import UUID
from sqlalchemy import BigInteger, ForeignKey, Index, String, Text, func
from sqlalchemy.dialects.postgresql import UUID as PGUUID
from sqlalchemy.orm import Mapped, mapped_column
from app.core.database import Base

class Account(Base):
    __tablename__ = "accounts"
    id: Mapped[UUID] = mapped_column(PGUUID(as_uuid=True), primary_key=True, server_default=func.gen_random_uuid())
    user_id: Mapped[UUID] = mapped_column(PGUUID(as_uuid=True), ForeignKey("profiles.id", ondelete="CASCADE"), nullable=False)
    name: Mapped[str] = mapped_column(Text, nullable=False)
    type: Mapped[str] = mapped_column(Text, nullable=False)          # checking|savings|credit|cash|investment
    balance: Mapped[int] = mapped_column(BigInteger, nullable=False, default=0)   # minor units
    credit_limit: Mapped[int | None] = mapped_column(BigInteger)
    is_archived: Mapped[bool] = mapped_column(nullable=False, default=False)
    created_at: Mapped[datetime] = mapped_column(nullable=False, server_default=func.now())
    updated_at: Mapped[datetime] = mapped_column(nullable=False, server_default=func.now())
    __table_args__ = (Index("accounts_user_id_idx", "user_id"),)

class Transaction(Base):
    __tablename__ = "transactions"
    id: Mapped[UUID] = mapped_column(PGUUID(as_uuid=True), primary_key=True, server_default=func.gen_random_uuid())
    user_id: Mapped[UUID] = mapped_column(PGUUID(as_uuid=True), ForeignKey("profiles.id", ondelete="CASCADE"), nullable=False)
    account_id: Mapped[UUID] = mapped_column(PGUUID(as_uuid=True), ForeignKey("accounts.id", ondelete="CASCADE"), nullable=False)
    category_id: Mapped[UUID | None] = mapped_column(PGUUID(as_uuid=True), ForeignKey("categories.id", ondelete="SET NULL"))
    amount: Mapped[int] = mapped_column(BigInteger, nullable=False)  # signed minor units
    type: Mapped[str] = mapped_column(Text, nullable=False)          # income|expense|transfer
    date: Mapped[datetime] = mapped_column(nullable=False)
    merchant: Mapped[str | None] = mapped_column(Text)
    notes: Mapped[str | None] = mapped_column(Text)
    status: Mapped[str] = mapped_column(Text, nullable=False, default="completed")
    transfer_group_id: Mapped[UUID | None] = mapped_column(PGUUID(as_uuid=True))
    recurring_id: Mapped[UUID | None] = mapped_column(PGUUID(as_uuid=True))
    created_at: Mapped[datetime] = mapped_column(nullable=False, server_default=func.now())
    updated_at: Mapped[datetime] = mapped_column(nullable=False, server_default=func.now())
    __table_args__ = (
        Index("transactions_user_date_idx", "user_id", "date"),
        Index("transactions_user_plaid_transaction_key", "user_id", "plaid_transaction_id", unique=True),
    )
```

Add `relationship()` declarations (`Transaction.account`, `Transaction.category`, `Portfolio.holdings`) for joined loads. All other tables follow the same 1:1 mapping from `src/db/schema.ts`.

### 6.2 Schemas — `app/schemas/transactions.py`

```python
from datetime import date as Date
from decimal import Decimal
from pydantic import BaseModel, Field, field_validator

MAX_AMOUNT = 20_000_000  # minor units bound (mirrors src/lib/schemas.ts)

class TransactionCreate(BaseModel):
    type: str = Field(pattern="^(income|expense)$")
    account_id: UUID
    category_id: UUID | None = None
    amount: int = Field(gt=0, le=MAX_AMOUNT)      # major-unit amount arrives already parsed; backend keeps minor units
    merchant: str | None = None
    date: Date
    notes: str | None = None

class TransactionOut(BaseModel):
    id: UUID
    account_id: UUID
    category_id: UUID | None
    amount: int                # minor units — the UI formats via existing currency helpers
    type: str
    date: datetime
    merchant: str | None
    notes: str | None
    model_config = ConfigDict(from_attributes=True)
```

Keep the API contract in **minor units** end-to-end (the frontend already formats with `formatMoney`/`currency.ts`); this preserves the project's zero-float-drift mandate in Python (`int` only, never `float`/`Decimal` for stored values).

### 6.3 Service pattern with ownership + atomicity — `app/services/ledger_service.py`

Port of `saveTransaction` / `createTransfer` semantics from `src/app/dashboard/actions/transaction-actions.ts`:

```python
from sqlalchemy import select, update
from sqlalchemy.exc import IntegrityError

async def create_transaction(session: AsyncSession, user_id: UUID, data: TransactionCreate) -> Transaction:
    # Ownership checks (prevents IDOR) — same as the Drizzle version
    account = (await session.execute(
        select(Account).where(Account.id == data.account_id, Account.user_id == user_id)
    )).scalar_one_or_none()
    if not account:
        raise NotFoundError("Account not found or access denied")

    signed = data.amount if data.type == "income" else -data.amount
    async with session.begin():                      # atomic, same as db.transaction()
        txn = Transaction(user_id=user_id, account_id=account.id, category_id=data.category_id,
                          amount=signed, type=data.type, merchant=data.merchant,
                          date=datetime.combine(data.date, time.min, tzinfo=timezone.utc),
                          status="completed")
        session.add(txn)
        await session.execute(
            update(Account).where(Account.id == account.id)
            .values(balance=Account.balance + signed, updated_at=func.now())
        )
    return txn

async def create_transfer(session, user_id: UUID, data: TransferCreate) -> None:
    if data.source_account_id == data.destination_account_id:
        raise ValidationError("Source and destination must differ")
    src, dst = (await session.execute(
        select(Account).where(Account.id.in_([data.source_account_id, data.destination_account_id]),
                              Account.user_id == user_id)
    )).scalars().all()
    if len(src) != 2:
        raise NotFoundError("One or both accounts not found or access denied")

    gid = uuid4()
    async with session.begin():
        session.add_all([
            Transaction(user_id=user_id, account_id=src.id, amount=-data.amount, type="transfer",
                        merchant=f"Transfer to {dst.name}", date=..., transfer_group_id=gid),
            Transaction(user_id=user_id, account_id=dst.id, amount=data.amount, type="transfer",
                        merchant=f"Transfer from {src.name}", date=..., transfer_group_id=gid),
        ])
        await session.execute(update(Account).where(Account.id == src.id)
                              .values(balance=Account.balance - data.amount))
        await session.execute(update(Account).where(Account.id == dst.id)
                              .values(balance=Account.balance + data.amount))
```

Update/delete legs reverse partner legs exactly as the current code does (find `transfer_group_id` siblings, undo balances, delete, re-apply). **Every** statement is scoped by `user_id`.

### 6.4 Avoiding N+1 and over-fetching

- **List endpoints join, don't loop**: transactions list joins account + category in one query:

```python
stmt = (
    select(Transaction, Account.name, Category.name)
    .join(Account, Transaction.account_id == Account.id)
    .join(Category, Transaction.category_id == Category.id, isouter=True)
    .where(Transaction.user_id == user_id)
    .order_by(Transaction.date.desc())
)
```

  For relationship loads use `selectinload` (batched `IN` query) rather than lazy loading — lazy IO never fires on the event loop anyway with `expire_on_commit=False`, but `selectinload` is explicit and testable.
- **Keyset pagination** for the ledger (huge offset scans are the classic slow-page cause):

```python
# cursor = last seen (date, id); stable and index-backed by transactions_user_date_idx
.where(tuple_(Transaction.date, Transaction.id) < (cursor_date, cursor_id))
.order_by(Transaction.date.desc(), Transaction.id.desc()).limit(page_size)
```

- **Projection**: list endpoints return only rendered fields; JSONB `preferences` fetched only in profile endpoints.
- **Aggregation in SQL, not Python**: port `src/lib/data/dashboard-aggregates.ts` 1:1:

```python
MONTHLY_FLOW_SQL = text("""
    SELECT EXTRACT(YEAR FROM date)::int AS year,
           EXTRACT(MONTH FROM date)::int - 1 AS month,
           COALESCE(SUM(CASE WHEN type = 'income'  THEN ABS(amount) ELSE 0 END), 0)::bigint AS income,
           COALESCE(SUM(CASE WHEN type = 'expense' THEN ABS(amount) ELSE 0 END), 0)::bigint AS expense
    FROM transactions
    WHERE user_id = :user_id AND type <> 'transfer' AND transfer_group_id IS NULL
    GROUP BY 1, 2 ORDER BY 1, 2
""")
rows = (await session.execute(MONTHLY_FLOW_SQL, {"user_id": str(user_id)})).all()
```

- **Concurrent fan-out**: dashboard endpoints issue independent aggregates together — `await asyncio.gather(monthly(), daily(), earliest(), accounts(), goals())` — replacing serial RSC awaits, which are the main suspect for the current slowness.

---

## 7. Next.js Frontend Changes

### 7.1 One typed API client — `src/lib/api/`

```ts
// src/lib/api/client.ts
const API_URL = process.env.API_URL ?? process.env.NEXT_PUBLIC_API_URL!

export async function apiFetch<T>(path: string, init: RequestInit & { token?: string } = {}): Promise<T> {
  const headers = new Headers(init.headers)
  if (init.token) headers.set('Authorization', `Bearer ${init.token}`)
  if (process.env.API_INTERNAL_KEY) headers.set('X-Internal-Key', process.env.API_INTERNAL_KEY)
  if (init.body && !headers.has('Content-Type')) headers.set('Content-Type', 'application/json')

  const res = await fetch(`${API_URL}/api/v1${path}`, { ...init, headers, cache: 'no-store' })
  if (!res.ok) {
    const detail = await res.json().catch(() => ({}))
    throw new ApiError(res.status, detail.detail ?? res.statusText)
  }
  return res.status === 204 ? (undefined as T) : res.json()
}
```

```ts
// src/lib/api/server.ts — for Server Components (token from Supabase session cookies)
import { cache } from 'react'
import { createClient } from '@/utils/supabase/server'
import { apiFetch } from './client'

export const getApiToken = cache(async (): Promise<string | null> => {
  const supabase = await createClient()
  const { data } = await supabase.auth.getSession()
  return data.session?.accessToken ?? null
})

export async function apiGet<T>(path: string): Promise<T> {
  const token = await getApiToken()
  if (!token) throw new ApiError(401, 'No session')
  return apiFetch<T>(path, { token })
}
```

```ts
// src/lib/api/client-browser.ts — for client components
import type { Session } from '@supabase/supabase-js'
// get token from the existing browser supabase client session; supabase-js auto-refreshes it
```

Types in `src/lib/api/types.ts` mirror the Pydantic response schemas (amount fields stay `number` minor units, so `formatMoney` usage doesn't change).

### 7.2 Server Components (recommended default)

```tsx
// src/app/dashboard/transactions/page.tsx (after migration)
import { apiGet } from '@/lib/api/server'

export default async function TransactionsPage() {
  const [page, accounts, categories] = await Promise.all([
    apiGet<TransactionPage>('/transactions?limit=50'),
    apiGet<Account[]>('/accounts'),
    apiGet<Category[]>('/categories'),
  ])
  return <TransactionsClient initial={page} accounts={accounts} categories={categories} />
}
```

Parallel `Promise.all` replaces any serial await chains. React `cache()` (already used by `getCurrentUser`) dedupes repeated GETs per request.

### 7.3 Mutations: thin Server Actions (revalidation bridge) or direct client fetch

```ts
// src/app/dashboard/actions/transaction-actions.ts (after migration)
'use server'
import { revalidatePath } from 'next/cache'
import { getApiToken } from '@/lib/api/server'
import { apiFetch } from '@/lib/api/client'

export async function deleteTransaction(id: string) {
  const token = await getApiToken()
  if (!token) return { success: false, error: 'Unauthorized' }
  try {
    await apiFetch(`/transactions/${id}`, { method: 'DELETE', token })
  } catch (e) {
    return { success: false, error: (e as ApiError).message }
  }
  for (const p of ['/dashboard', '/dashboard/transactions', '/dashboard/accounts', '/dashboard/reports', '/dashboard/budgets'])
    revalidatePath(p)
  return { success: true }
}
```

The business logic (transfer-leg reversal, balance sync) lives in FastAPI; the action is ~15 lines. Client components that don't need immediate revalidation (e.g., widget refreshes, live NEPSE data) call FastAPI directly from the browser with their own access token — one hop instead of two.

---

## 8. Performance Optimizations (the reason for this migration)

**Measure first** — the `X-Process-Time-ms` middleware + Next.js dev timings split every page into: Next render / FastAPI compute / DB query. That answers the core question (Next data layer vs Supabase) with data instead of guesses.

**Backend:**
1. Async engine + pooling (§2.4) — eliminates per-request connect handshakes to Supabase.
2. `asyncio.gather` for independent queries — dashboard goes from N serial round-trips to one parallel batch.
3. SQL-side aggregation (§6.4) — monthly/daily flows, net worth, budget progress computed by Postgres, not by shipping thousands of rows over the wire.
4. Keyset pagination on the transactions ledger; projections on list endpoints.
5. Join/selectinload discipline — zero N+1 (§6.4).
6. Per-user TTL cache for hot reads (categories, accounts, dashboard layout) invalidated on mutation — port of `src/lib/data/cached-queries.ts` semantics (`unstable_cache` tags → backend cache keys `categories:{user_id}` etc.).
7. ShareHub market data keeps the 25–30 s trading-hours / 5–10 min closed TTL cache, now in `core/cache.py`; single shared `httpx.AsyncClient` with keep-alive for all external calls.
8. ETag/304 on export endpoints; `StreamingResponse` so CSVs never buffer whole-file in memory.

**Frontend:**
9. Keep `staleTimes` (already tuned in `next.config.ts`); fetch widget data in parallel; move heavy client-only fetches (NEPSE ticker) to direct browser→FastAPI calls to skip the Next server hop.
10. After migrating a domain, delete the old code path — half-migrated double-fetching is a real slowdown risk.

**Database (unchanged instance, no schema change):**
11. Indexes already exist (`transactions_user_date_idx` etc. — migration `0011/0012`); verify slow queries with `EXPLAIN ANALYZE` / `pg_stat_statements` via the Supabase dashboard when a FastAPI endpoint still feels slow — at that point the bottleneck is provably the DB, not Next.js.

---

## 9. Development Workflow

```bash
# One-time
python3.12 -m venv .venv && source .venv/bin/activate
pip install -r backend/requirements.txt && npm install

# Daily (two terminals)
cd backend && uvicorn app.main:app --reload --port 8000   # FastAPI + /docs at localhost:8000/docs
npm run dev                                                # Next.js at localhost:3000

# One command (optional) — dev:concurrently
npx concurrently -n api,web "cd backend && .venv/bin/uvicorn app.main:app --reload --port 8000" "npm run dev"

# Quality gates
pytest                 # backend
npm test               # frontend
npm run build          # frontend must compile clean
```

Smoke test after scaffold: log in at :3000 → `curl localhost:8000/api/v1/accounts -H "Authorization: Bearer <token-from-cookie sb-* or /docs>"` → expect JSON; `/healthz` unauthenticated.

**Deployment (Phase 1)**: Next.js stays on Vercel. FastAPI deploys as a persistent container (Fly.io/Railway/Render/VPS) — required for connection pooling and the in-process market cache. Repoint `vercel.json` cron entries at the FastAPI cron URLs. Set `CORS_ORIGINS` to the production domain; prefer the session pooler URL in prod too.

---

## 10. Future AI Readiness — FULFILLED (Phase 11, 2026-11-22)

The plan below was written before the AI layer existed. It shipped as **Phase 11 — AI Finance & Expense Intelligence** on 2026-11-22, closely following this shape: a dedicated service package `backend/app/ai/` (client.py, ocr.py, categorizer.py, anomaly.py, forecasting.py, reports.py, rag.py, chat.py) instead of `app/services/ai/`, dedicated routers `app/routers/ai_*.py` instead of a single `ai.py`, provider-agnostic config via `AI_BASE_URL`/`AI_API_KEY`/`AI_MODEL`/`AI_VISION_MODEL`/`AI_EMBEDDING_MODEL`, `BackgroundTasks` for embeddings/anomaly/category-learning, and the legacy `/api/v1/ai/copilot` untouched. Original planning notes retained below for history; the as-built architecture lives in [Architecture.md §7c](Architecture.md), the binding rules in [rules.md §9.6](rules.md), and the endpoint tests in [AI_TESTING_CHECKLIST.md](AI_TESTING_CHECKLIST.md).

The layering makes AI drop-in:

- **`app/services/ai/`** — provider adapters (`gemini.py`) behind an interface (`Categorizer`, `InsightsEngine`, `ChatEngine`) so models can be swapped without touching routers.
- **`app/routers/ai.py`** — `/api/v1/ai/categorize`, `/insights`, `/chat`, authenticated like everything else; Gemini key lives only in backend env.
- **FastAPI `BackgroundTasks`** handle async jobs (bulk-categorize an import) without blocking responses; upgrade path to a real queue (arq/Celery + Redis) is contained in this layer.
- AI reads the same service layer (e.g., `report_service.get_monthly_flows`) — insights and chat never write ad-hoc SQL.
- Chat/insights endpoints can stream via SSE later (`StreamingResponse(media_type="text/event-stream")`) without changing the architecture.
- The `/api/v1/ai/copilot` endpoint ports the existing `src/app/api/ai/copilot/route.ts` behavior first — AI expansion then grows inside an established pattern.

---

## 11. Testing & Validation Checklist

**Backend**
- [ ] Parity tests for the financial kernel (port of `financial.test.ts`, `nepse-wac.test.ts`, `transaction-utils.test.ts`, `currency.test.ts`): minor-unit math, UTC month ranges, anchor-day recurring dates, WAC + SEBON fees, savings-rate zero-income guard.
- [ ] Ledger tests: transfer creates balanced legs; deleting/updating one leg reverses the partner; account balances always reconcile (`SUM(transactions.amount) == balances delta`).
- [ ] Ownership tests: every service call with a mismatched `user_id` returns 403/404 — IDOR sweep across all routers.
- [ ] Auth tests: expired/garbage/wrong-audience token → 401; no token → 401; cron without secret → 401.
- [ ] Contract tests per router with `httpx.AsyncClient` + `asgi-lifespan` (mock DB or a disposable Postgres).

**Frontend**
- [ ] `npm test` stays green (existing Vitest suites).
- [ ] `npm run build` clean after each domain rewire.
- [ ] Grep gates during cleanup: `grep -r "from '@/db'" src` → empty; `grep -r "db.select\|db.query" src` → empty.

**Integration / manual**
- [ ] Login → dashboard loads with data sourced from FastAPI (verify in network tab: no Supabase Postgres calls from the app).
- [ ] Add/edit/delete transaction incl. transfer; balances correct on both accounts.
- [ ] Budgets progress, goals contributions, reports totals match pre-migration values for the same account.
- [ ] Investments: market ticker live, buy/sell updates WAC and realized P&L, snapshots sync.
- [ ] CSV export opens in Excel/Sheets without formula execution; JSON archive complete.
- [ ] Cron endpoints fire correctly via `CRON_SECRET`; `vercel.json` repointed.
- [ ] Load/soak: repeated dashboard hits show stable connection count at Supabase (no pool exhaustion), `X-Process-Time-ms` recorded per endpoint.

---

## 12. Prioritized Implementation Order (the exact checklist)

1. ☐ Scaffold `backend/` (structure §1), requirements, settings, async engine, CORS, `/healthz`, `X-Process-Time` middleware.
2. ☐ JWT validation (`core/security.py`) + `get_current_user` / `get_db` / cron-secret dependencies; verify with a real Supabase token.
3. ☐ Port the financial kernel to `app/utils/` (money, dates, recurring, WAC, CSV sanitize) **with parity unit tests** — no DB needed yet.
4. ☐ ORM models for `profiles`, `accounts`, `categories`, `transactions` (+ relations).
5. ☐ **Categories** router+service; rewire `src/app/settings/categories` + category pickers; delete old queries.
6. ☐ **Accounts** router+service (read + CRUD + archive); rewire `/dashboard/accounts`; delete old queries.
7. ☐ **Transactions** router+service (list w/ keyset pagination + filters, CRUD, transfer, import); rewire `/dashboard/transactions`, `import-dialog`, transaction actions; delete `transaction-actions.ts` logic (keep thin façade for revalidation).
8. ☐ **Dashboard** router+service (summary, SQL aggregates, layout GET/PUT); rewire `/dashboard/page.tsx` + widget data + `layout-actions.ts`.
9. ☐ **Budgets** (+ progress) → rewire `/dashboard/budgets`. ☐ **Goals** → rewire `/dashboard/goals`.
10. ☐ **Reports** router+service → rewire `/dashboard/reports`.
11. ☐ **Profile/preferences** router+service → rewire `/profile/*` + `/settings/*` pages (keep the cookie dual-write on the frontend; DB side now via FastAPI).
12. ☐ ORM models + routers for investments; port `sharehub-service` with TTL cache; **Investments** domain (market, portfolios, buy/sell WAC, watchlists, IPO) → rewire all `/dashboard/investments/*`.
13. ☐ **Exports** (CSV + JSON archive) → rewire `/profile/data-export` + settings.
14. ☐ **Integrations**: Plaid (link-token, exchange, sync) and AI copilot routers → rewire connected-accounts + copilot.
15. ☐ **Cron**: `process-recurring` + `sync-nepse` routers; repoint `vercel.json`.
16. ☐ **Cleanup**: delete `src/db/`, Drizzle/postgres deps, dead actions/handlers; final grep gates; run full Testing & Validation checklist §11.
