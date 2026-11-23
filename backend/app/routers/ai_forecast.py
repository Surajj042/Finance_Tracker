"""Router: AI monthly expense forecasting (Feature 4)."""

from fastapi import APIRouter, Depends
from sqlalchemy.ext.asyncio import AsyncSession

from app.ai import forecasting
from app.core.security import AuthUser
from app.deps import get_current_user, get_read_db

router = APIRouter(prefix="/ai", dependencies=[Depends(get_current_user)])


@router.get("/forecast")
async def get_forecast(
    session: AsyncSession = Depends(get_read_db),
    user: AuthUser = Depends(get_current_user),
):
    return await forecasting.get_forecast(session, user.id)
