"""Router: exports, Plaid, AI copilot, cron."""

from datetime import UTC, datetime

from fastapi import APIRouter, Depends, Response
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.security import AuthUser
from app.deps import get_current_user, get_db, require_cron_secret
from app.schemas.base import ApiBody
from app.services import ai_service, cron_service, export_service, plaid_service

router = APIRouter(dependencies=[Depends(get_current_user)])
cron_router = APIRouter(prefix="/cron", dependencies=[Depends(require_cron_secret)])


# ---------- Exports ----------

@router.get("/export/transactions", response_class=Response)
async def export_transactions(
    response: Response,
    session: AsyncSession = Depends(get_db),
    user: AuthUser = Depends(get_current_user),
):
    csv_content = await export_service.export_transactions_csv(session, user.id)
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
    data: ApiBody,
    session: AsyncSession = Depends(get_db),
    user: AuthUser = Depends(get_current_user),
):
    payload = data.model_dump(by_alias=False)
    public_token = payload.get("publicToken") or payload.get("public_token")
    if not public_token:
        from app.core.errors import ValidationError

        raise ValidationError("Missing publicToken parameter")
    return await plaid_service.exchange_and_store_token(
        session,
        user.id,
        public_token,
        payload.get("institutionName") or payload.get("institution_name"),
        payload.get("institutionId") or payload.get("institution_id"),
    )


@router.post("/plaid/sync")
async def plaid_sync(
    session: AsyncSession = Depends(get_db),
    user: AuthUser = Depends(get_current_user),
):
    return await plaid_service.sync_user_transactions(session, user.id)


# ---------- AI copilot ----------

@router.post("/ai/copilot")
async def ai_copilot(
    data: ApiBody,
    session: AsyncSession = Depends(get_db),
    user: AuthUser = Depends(get_current_user),
):
    from sqlalchemy import select

    from app.models import Account, Category, Transaction

    payload = data.model_dump(by_alias=False)
    action = payload.get("action")
    merchant = payload.get("merchant")
    query = payload.get("query")

    if action == "categorize":
        if not merchant:
            from app.core.errors import ValidationError

            raise ValidationError("Missing merchant parameter")
        categories = list(
            (
                await session.execute(
                    select(Category.id, Category.name, Category.type).where(
                        Category.user_id == user.id
                    )
                )
            ).all()
        )
        as_dicts = [{"id": str(c.id), "name": c.name, "type": c.type} for c in categories]
        return {"success": True, "result": await ai_service.categorize_merchant(merchant, as_dicts)}

    if action == "forecast":
        accounts = list(
            (
                await session.execute(select(Account).where(Account.user_id == user.id))
            ).scalars()
        )
        total_balance = sum(a.balance for a in accounts if not a.is_archived)
        transactions = list(
            (
                await session.execute(
                    select(Transaction)
                    .where(Transaction.user_id == user.id)
                    .order_by(Transaction.date.desc())
                    .limit(200)
                )
            ).scalars()
        )
        tx_dicts = [{"amount": t.amount, "date": t.date, "type": t.type} for t in transactions]
        return {"success": True, "forecast": ai_service.forecast_cash_flow(tx_dicts, total_balance)}

    if action == "anomalies":
        transactions = list(
            (
                await session.execute(
                    select(Transaction)
                    .where(Transaction.user_id == user.id)
                    .order_by(Transaction.date.desc())
                    .limit(150)
                )
            ).scalars()
        )
        tx_dicts = [
            {"id": str(t.id), "merchant": t.merchant, "amount": t.amount,
             "date": t.date, "categoryId": t.category_id, "type": t.type}
            for t in transactions
        ]
        return {"success": True, "anomalies": ai_service.detect_spending_anomalies(tx_dicts)}

    if action == "query":
        if not query:
            from app.core.errors import ValidationError

            raise ValidationError("Missing query parameter")
        return {"success": True, "queryResult": ai_service.parse_natural_language_query(query)}

    from app.core.errors import ValidationError

    raise ValidationError("Invalid action")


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
