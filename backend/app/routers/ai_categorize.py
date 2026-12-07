"""Router: AI categorization (Feature 2) — single, bulk, correction feedback."""

from fastapi import APIRouter, Depends
from sqlalchemy.ext.asyncio import AsyncSession

from app.ai import categorizer, quick_parse
from app.ai.rate_limit import enforce_ai_rate_limit
from app.core.security import AuthUser
from app.deps import get_current_user, get_db, get_read_db
from app.schemas.ai import (
    BulkCategorizeResult,
    CategorizeRequest,
    CategorizeResult,
    CorrectionRequest,
    QuickParseRequest,
    QuickParseResult,
)

router = APIRouter(prefix="/ai", dependencies=[Depends(get_current_user)])


@router.post(
    "/categorize",
    response_model=CategorizeResult,
    dependencies=[Depends(enforce_ai_rate_limit)],
)
async def categorize(
    data: CategorizeRequest,
    session: AsyncSession = Depends(get_read_db),
    user: AuthUser = Depends(get_current_user),
):
    return await categorizer.categorize_transaction(
        session,
        user.id,
        merchant=data.merchant,
        description=data.description,
        amount=data.amount,
        txn_type=data.type,
    )


@router.post(
    "/categorize/bulk",
    response_model=BulkCategorizeResult,
    dependencies=[Depends(enforce_ai_rate_limit)],
)
async def bulk_categorize(
    session: AsyncSession = Depends(get_db),
    user: AuthUser = Depends(get_current_user),
):
    return await categorizer.bulk_categorize_uncategorized(session, user.id)


@router.post("/categorize/correction")
async def correction(
    data: CorrectionRequest,
    session: AsyncSession = Depends(get_db),
    user: AuthUser = Depends(get_current_user),
):
    await categorizer.record_correction(session, user.id, data.merchant, data.category_id)
    await session.commit()
    return {"success": True}


@router.post(
    "/quick-parse",
    response_model=QuickParseResult,
    dependencies=[Depends(enforce_ai_rate_limit)],
)
async def quick_parse_line(
    data: QuickParseRequest,
    session: AsyncSession = Depends(get_read_db),
    user: AuthUser = Depends(get_current_user),
):
    return await quick_parse.parse_quick_add_with_ai(
        session,
        user.id,
        text=data.text,
        reference_date=data.reference_date,
        default_currency=data.default_currency,
    )
