"""Router: exports, Plaid, AI copilot, cron."""

from datetime import UTC, datetime
from typing import Literal
from uuid import UUID

from fastapi import APIRouter, BackgroundTasks, Depends, Response
from pydantic import Field
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.security import AuthUser
from app.deps import get_current_user, get_db, require_cron_secret
from app.schemas.base import ApiModel
from app.services import ai_service, cron_service, export_service, plaid_service


class PlaidExchangeIn(ApiModel):
    public_token: str = Field(min_length=1, max_length=500)
    institution_name: str | None = Field(default=None, max_length=120)
    institution_id: str | None = Field(default=None, max_length=120)


class AiCopilotIn(ApiModel):
    action: Literal["categorize", "forecast", "anomalies", "query"]
    merchant: str | None = Field(default=None, max_length=255)
    query: str | None = Field(default=None, max_length=500)

router = APIRouter(dependencies=[Depends(get_current_user)])
cron_router = APIRouter(prefix="/cron", dependencies=[Depends(require_cron_secret)])


# ---------- Exports ----------

@router.get("/export/transactions", response_class=Response)
async def export_transactions(
    response: Response,
    q: str | None = None,
    account_id: UUID | None = None,
    category_id: UUID | None = None,
    type: str | None = None,
    session: AsyncSession = Depends(get_db),
    user: AuthUser = Depends(get_current_user),
):
    csv_content = await export_service.export_transactions_csv(
        session,
        user.id,
        q=q,
        account_id=account_id,
        category_id=category_id,
        tx_type=type,
    )
    date_stamp = datetime.now(UTC).strftime("%Y-%m-%d")
    return Response(
        content=csv_content,
        media_type="text/csv",
        headers={
            "Content-Disposition": f'attachment; filename="transactions_export_{date_stamp}.csv"'
        },
    )


@router.get("/export/archive")
async def export_archive(
    response: Response,
    session: AsyncSession = Depends(get_db),
    user: AuthUser = Depends(get_current_user),
):
    archive = await export_service.export_archive(session, user.id, user.email)
    date_stamp = datetime.now(UTC).strftime("%Y-%m-%d")
    return Response(
        content=export_service.dumps_pretty(archive),
        media_type="application/json",
        headers={
            "Content-Disposition": f'attachment; filename="finance_tracker_archive_{date_stamp}.json"'
        },
    )


# ---------- Plaid ----------

@router.post("/plaid/link-token")
async def plaid_link_token(user: AuthUser = Depends(get_current_user)):
    return await plaid_service.create_link_token(user.id)


@router.post("/plaid/exchange-token")
async def plaid_exchange_token(
    data: PlaidExchangeIn,
    session: AsyncSession = Depends(get_db),
    user: AuthUser = Depends(get_current_user),
):
    return await plaid_service.exchange_and_store_token(
        session,
        user.id,
        data.public_token,
        data.institution_name,
        data.institution_id,
    )


@router.post("/plaid/sync")
async def plaid_sync(
    background_tasks: BackgroundTasks,
    session: AsyncSession = Depends(get_db),
    user: AuthUser = Depends(get_current_user),
):
    res = await plaid_service.sync_user_transactions(session, user.id)
    if res.get("imported", 0) or res.get("updated", 0):
        from app.ai import rag

        background_tasks.add_task(rag.background_refresh_user_embeddings, user.id, 300)
    return res


# ---------- AI copilot ----------

@router.post("/ai/copilot")
async def ai_copilot(
    data: AiCopilotIn,
    session: AsyncSession = Depends(get_db),
    user: AuthUser = Depends(get_current_user),
):
    return await ai_service.run_copilot_action(
        session,
        user.id,
        action=data.action,
        merchant=data.merchant,
        query=data.query,
    )


# ---------- Cron ----------

@cron_router.get("/process-recurring")
@cron_router.post("/process-recurring")
async def process_recurring(session: AsyncSession = Depends(get_db)):
    return await cron_service.process_recurring(session)


@cron_router.get("/sync-nepse")
@cron_router.post("/sync-nepse")
async def sync_nepse(session: AsyncSession = Depends(get_db)):
    from app.services import investment_service

    return await investment_service.sync_nepse_snapshots(session)
