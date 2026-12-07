"""Liveness endpoints (unauthenticated)."""

from fastapi import APIRouter

router = APIRouter(tags=["health"])

API_VERSION = "1.0.0"


@router.api_route("/healthz", methods=["GET", "HEAD"])
async def healthz() -> dict[str, str]:
    """Process liveness. DB connectivity is checked lazily on first request —
    add a readiness probe that pings the DB when orchestrators need one."""
    return {"status": "ok", "version": API_VERSION}
