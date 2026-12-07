"""Router: accounts, categories, transactions, recurring.

Thin HTTP layer — parse (Pydantic) → authorize (get_current_user) → service.
Routers are registered with router-level auth dependencies so no endpoint can
ship unprotected.
"""

from uuid import UUID

from fastapi import APIRouter, BackgroundTasks, Depends
from sqlalchemy.ext.asyncio import AsyncSession

from app.ai import anomaly, categorizer, rag
from app.core.security import AuthUser
from app.deps import get_current_user, get_db, get_read_db
from app.schemas.ledger import (
    AccountOut,
    AccountSave,
    CategoryOut,
    CategorySave,
    ImportRequest,
    RecurringOut,
    RecurringSave,
    TransactionOut,
    TransactionSave,
    TransferSave,
)
from app.services import account_service, category_service, ledger_service

router = APIRouter(dependencies=[Depends(get_current_user)])


# ---------- Categories ----------

@router.get("/categories", response_model=list[CategoryOut])
async def get_categories(
    session: AsyncSession = Depends(get_read_db),
    user: AuthUser = Depends(get_current_user),
):
    return await category_service.list_categories(session, user.id)


@router.post("/categories", response_model=CategoryOut)
async def post_category(
    data: CategorySave,
    background_tasks: BackgroundTasks,
    session: AsyncSession = Depends(get_db),
    user: AuthUser = Depends(get_current_user),
):
    saved = await category_service.save_category(session, user.id, data)
    if data.id:
        background_tasks.add_task(rag.background_refresh_user_embeddings, user.id, 200)
    return saved


@router.delete("/categories/{category_id}")
async def remove_category(
    category_id: UUID,
    session: AsyncSession = Depends(get_db),
    user: AuthUser = Depends(get_current_user),
):
    await category_service.delete_category(session, user.id, category_id)
    return {"success": True}


@router.post("/categories/ensure-defaults", response_model=list[CategoryOut])
async def ensure_defaults(
    session: AsyncSession = Depends(get_db),
    user: AuthUser = Depends(get_current_user),
):
    return await category_service.ensure_default_categories(
        session, user.id, user.email, None
    )


# ---------- Accounts ----------

@router.get("/accounts", response_model=list[AccountOut])
async def get_accounts(
    session: AsyncSession = Depends(get_read_db),
    user: AuthUser = Depends(get_current_user),
):
    return await account_service.list_accounts(session, user.id)


@router.post("/accounts", response_model=AccountOut)
async def post_account(
    data: AccountSave,
    session: AsyncSession = Depends(get_db),
    user: AuthUser = Depends(get_current_user),
):
    return await account_service.save_account(session, user.id, data)


@router.patch("/accounts/{account_id}/archive")
async def archive(
    account_id: UUID,
    session: AsyncSession = Depends(get_db),
    user: AuthUser = Depends(get_current_user),
):
    await account_service.archive_account(session, user.id, account_id)
    return {"success": True}


@router.patch("/accounts/{account_id}/unarchive")
async def unarchive(
    account_id: UUID,
    session: AsyncSession = Depends(get_db),
    user: AuthUser = Depends(get_current_user),
):
    await account_service.unarchive_account(session, user.id, account_id)
    return {"success": True}


@router.delete("/accounts/{account_id}")
async def delete_account(
    account_id: UUID,
    session: AsyncSession = Depends(get_db),
    user: AuthUser = Depends(get_current_user),
):
    await account_service.delete_account(session, user.id, account_id)
    return {"success": True}


# ---------- Transactions ----------

@router.get("/transactions", response_model=list[TransactionOut])
async def get_transactions(
    limit: int = 100,
    account_id: UUID | None = None,
    type: str | None = None,
    q: str | None = None,
    session: AsyncSession = Depends(get_read_db),
    user: AuthUser = Depends(get_current_user),
):
    limit = max(1, min(limit, 500))
    return await ledger_service.list_transactions(
        session, user.id, limit=limit, account_id=account_id, tx_type=type, search=q
    )


@router.post("/transactions", response_model=TransactionOut)
async def post_transaction(
    data: TransactionSave,
    background_tasks: BackgroundTasks,
    session: AsyncSession = Depends(get_db),
    user: AuthUser = Depends(get_current_user),
):
    txn = await ledger_service.save_transaction(session, user.id, data)
    # Background (post-response): learn manual category choices or fill missing
    # ones, run cheap anomaly checks, and refresh the semantic embedding.
    background_tasks.add_task(
        categorizer.background_after_save, txn.id, user.id, data.merchant, data.category_id
    )
    background_tasks.add_task(anomaly.background_anomaly_check, txn.id, user.id)
    background_tasks.add_task(rag.background_embed_transaction, txn.id, user.id)
    return txn


@router.delete("/transactions/{txn_id}")
async def remove_transaction(
    txn_id: UUID,
    session: AsyncSession = Depends(get_db),
    user: AuthUser = Depends(get_current_user),
):
    await ledger_service.delete_transaction(session, user.id, txn_id)
    return {"success": True}


@router.post("/transactions/transfer")
async def post_transfer(
    data: TransferSave,
    session: AsyncSession = Depends(get_db),
    user: AuthUser = Depends(get_current_user),
):
    await ledger_service.create_transfer(session, user.id, data)
    return {"success": True}


@router.post("/transactions/import", response_model=dict)
async def import_transactions(
    data: ImportRequest,
    background_tasks: BackgroundTasks,
    session: AsyncSession = Depends(get_db),
    user: AuthUser = Depends(get_current_user),
):
    res = await ledger_service.import_transactions(session, user.id, data)
    if res.get("success") and res.get("count", 0) > 0:
        background_tasks.add_task(rag.background_refresh_user_embeddings, user.id, 300)
    return res


# ---------- Recurring ----------

@router.get("/recurring", response_model=list[RecurringOut])
async def get_recurring(
    session: AsyncSession = Depends(get_read_db),
    user: AuthUser = Depends(get_current_user),
):
    return await ledger_service.list_recurring(session, user.id)


@router.post("/recurring")
async def post_recurring(
    data: RecurringSave,
    session: AsyncSession = Depends(get_db),
    user: AuthUser = Depends(get_current_user),
):
    return await ledger_service.save_recurring(session, user.id, data)


@router.delete("/recurring/{recurring_id}")
async def remove_recurring(
    recurring_id: UUID,
    session: AsyncSession = Depends(get_db),
    user: AuthUser = Depends(get_current_user),
):
    return await ledger_service.delete_recurring(session, user.id, recurring_id)
