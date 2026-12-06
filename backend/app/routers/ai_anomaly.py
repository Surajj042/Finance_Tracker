"""Router: AI anomaly detection (Feature 3) — list, bootstrap-scan, dismiss."""

from uuid import UUID

from fastapi import APIRouter, Depends
from sqlalchemy.ext.asyncio import AsyncSession

from app.ai import anomaly
from app.ai.rate_limit import enforce_ai_rate_limit
from app.core.security import AuthUser
from app.deps import get_current_user, get_db

router = APIRouter(prefix="/ai", dependencies=[Depends(get_current_user)])


@router.get("/anomalies")
async def get_anomalies(
    session: AsyncSession = Depends(get_db),  # writes on first-run bootstrap scan
    user: AuthUser = Depends(get_current_user),
):
    """Open anomaly alerts. If the user has none persisted yet (fresh install
    or historical data), run a fast deterministic 90-day scan once, then return."""
    await anomaly.bootstrap_anomalies_if_empty(session, user.id)
    open_anomalies = await anomaly.list_open_anomalies(session, user.id)
    return {"anomalies": open_anomalies}


@router.post("/anomalies/scan", dependencies=[Depends(enforce_ai_rate_limit)])
async def scan_anomalies(
    session: AsyncSession = Depends(get_db),
    user: AuthUser = Depends(get_current_user),
):
    return await anomaly.scan_user_anomalies(session, user.id)


@router.patch("/anomalies/dismiss-all")
async def dismiss_all(
    session: AsyncSession = Depends(get_db),
    user: AuthUser = Depends(get_current_user),
):
    count = await anomaly.dismiss_all_anomalies(session, user.id)
    return {"success": True, "count": count}


@router.delete("/anomalies/delete-all")
async def delete_all(
    session: AsyncSession = Depends(get_db),
    user: AuthUser = Depends(get_current_user),
):
    count = await anomaly.delete_all_anomaly_transactions(session, user.id)
    return {"success": True, "count": count}


@router.patch("/anomalies/{anomaly_id}/dismiss")
async def dismiss(
    anomaly_id: UUID,
    session: AsyncSession = Depends(get_db),
    user: AuthUser = Depends(get_current_user),
):
    dismissed = await anomaly.dismiss_anomaly(session, user.id, anomaly_id)
    from app.core.errors import NotFoundError

    if not dismissed:
        raise NotFoundError("Anomaly not found")
    return {"success": True}
