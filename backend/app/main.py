"""FinSpace FastAPI application factory.

Presentation (Next.js) → HTTP/JSON (Bearer Supabase JWT) → this API → same
Supabase Postgres. See documents/MIGRATION_PLAN.md.
"""

import asyncio
import time
from contextlib import asynccontextmanager
from typing import ClassVar

from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from sqlalchemy.exc import InterfaceError, InternalError, OperationalError
from starlette.middleware.base import BaseHTTPMiddleware, RequestResponseEndpoint
from starlette.responses import Response
from starlette.types import ASGIApp, Message, Receive, Scope, Send

# Import models so Base.metadata knows every table.
import app.models
from app.core.config import get_settings
from app.core.database import engine, keep_pool_warm
from app.core.errors import AppError
from app.routers import health
from app.routers.ai_anomaly import router as ai_anomaly_router
from app.routers.ai_categorize import router as ai_categorize_router
from app.routers.ai_chat import router as ai_chat_router
from app.routers.ai_forecast import router as ai_forecast_router
from app.routers.ai_ocr import router as ai_ocr_router
from app.routers.ai_reports import router as ai_reports_router
from app.routers.ai_settings import router as ai_settings_router
from app.routers.integrations import cron_router
from app.routers.integrations import router as integrations_router
from app.routers.investments import router as investments_router
from app.routers.ious import router as ious_router
from app.routers.ledger import router as ledger_router
from app.routers.planning import router as planning_router
from app.routers.presets import router as presets_router


class TimingMiddleware(BaseHTTPMiddleware):
    """X-Process-Time-ms on every response — the core diagnostic that splits
    Next render / FastAPI compute / DB query latency during the migration."""

    async def dispatch(self, request: Request, call_next: RequestResponseEndpoint) -> Response:
        start = time.perf_counter()
        response = await call_next(request)
        elapsed_ms = (time.perf_counter() - start) * 1000
        response.headers["X-Process-Time-ms"] = f"{elapsed_ms:.1f}"
        return response


class StaleConnectionRetryMiddleware:
    """Pure ASGI retry middleware for idempotent methods (GET/HEAD/OPTIONS).

    pool_pre_ping is disabled (measured ~450ms/request), so a pooled connection
    that died during an idle gap surfaces as a connection error on first use.
    Starlette's BaseHTTPMiddleware closes its internal send_stream after a
    failed call_next(), which broke retries; a pure ASGI wrapper can safely
    re-run self.app whenever no response headers have been sent yet.
    """

    RETRY_METHODS: ClassVar[set[str]] = {"GET", "HEAD", "OPTIONS"}
    RETRY_EXCEPTIONS: ClassVar[tuple[type[BaseException], ...]] = (
        OperationalError,
        InterfaceError,
        InternalError,
        ConnectionError,
    )
    MAX_ATTEMPTS: ClassVar[int] = 4

    def __init__(self, app: ASGIApp) -> None:
        self.app = app

    async def __call__(self, scope: Scope, receive: Receive, send: Send) -> None:
        if scope["type"] != "http" or scope.get("method", "").upper() not in self.RETRY_METHODS:
            await self.app(scope, receive, send)
            return

        for attempt in range(self.MAX_ATTEMPTS):
            response_started = False

            async def guarded_send(message: Message) -> None:
                nonlocal response_started
                if message["type"] == "http.response.start":
                    response_started = True
                await send(message)

            try:
                await self.app(scope, receive, guarded_send)
                return
            except TimeoutError:
                if response_started or attempt >= 1:
                    raise
            except self.RETRY_EXCEPTIONS:
                if response_started or attempt + 1 >= self.MAX_ATTEMPTS:
                    raise


@asynccontextmanager
async def lifespan(_: FastAPI):
    keeper = asyncio.create_task(keep_pool_warm())
    yield
    keeper.cancel()
    await engine.dispose()  # drain the connection pool cleanly on shutdown


def create_app() -> FastAPI:
    settings = get_settings()
    app = FastAPI(title="FinSpace API", version="1.0.0", lifespan=lifespan)

    app.add_middleware(TimingMiddleware)
    app.add_middleware(StaleConnectionRetryMiddleware)
    app.add_middleware(
        CORSMiddleware,
        allow_origins=settings.cors_origin_list,
        allow_credentials=True,
        allow_methods=["GET", "POST", "PATCH", "PUT", "DELETE", "OPTIONS"],
        allow_headers=["Authorization", "Content-Type", "X-Internal-Key"],
    )

    # Domain routers (plan §5.1) — all /api/v1, all JWT-protected except
    # health (public) and cron (CRON_SECRET bearer).
    app.include_router(health.router, prefix="/api/v1")
    app.include_router(ledger_router, prefix="/api/v1", tags=["ledger"])
    app.include_router(planning_router, prefix="/api/v1", tags=["planning"])
    app.include_router(presets_router, prefix="/api/v1", tags=["presets"])
    app.include_router(ious_router, prefix="/api/v1", tags=["ious"])
    app.include_router(investments_router, prefix="/api/v1", tags=["investments"])
    app.include_router(integrations_router, prefix="/api/v1", tags=["integrations"])
    app.include_router(cron_router, prefix="/api/v1", tags=["cron"])
    app.include_router(ai_categorize_router, prefix="/api/v1", tags=["ai"])
    app.include_router(ai_ocr_router, prefix="/api/v1", tags=["ai"])
    app.include_router(ai_anomaly_router, prefix="/api/v1", tags=["ai"])
    app.include_router(ai_forecast_router, prefix="/api/v1", tags=["ai"])
    app.include_router(ai_reports_router, prefix="/api/v1", tags=["ai"])
    app.include_router(ai_chat_router, prefix="/api/v1", tags=["ai"])
    app.include_router(ai_settings_router, prefix="/api/v1", tags=["ai"])

    @app.exception_handler(AppError)
    async def app_error_handler(_: Request, exc: AppError) -> JSONResponse:
        return JSONResponse(status_code=exc.status_code, content={"detail": exc.detail})

    @app.exception_handler(RequestValidationError)
    async def validation_error_handler(_: Request, exc: RequestValidationError) -> JSONResponse:
        first = exc.errors()[0] if exc.errors() else {}
        field = ".".join(str(part) for part in first.get("loc", [])[1:]) or "body"
        message = first.get("msg", "Validation failed")
        return JSONResponse(
            status_code=422, content={"detail": f"{field}: {message}"}
        )

    return app


app = create_app()
