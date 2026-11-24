"""Router: investments (market, portfolios, holdings, watchlists, IPO, stocks)."""

from uuid import UUID

from fastapi import APIRouter, Depends, Response
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.security import AuthUser
from app.deps import get_current_user, get_db, get_read_db
from app.schemas.base import ApiBody
from app.schemas.investments import (
    PortfolioHoldingOut,
    PortfolioOut,
    PortfolioSaveResult,
    PortfoliosPayloadOut,
    WatchlistOut,
    WatchlistSaveResult,
    WatchlistsPayloadOut,
)
from app.services import investment_service
from app.services.market import sharehub_service

router = APIRouter(prefix="/investments", dependencies=[Depends(get_current_user)])


@router.get("/market")
async def market(
    response: Response,
    user: AuthUser = Depends(get_current_user),
):
    data = await sharehub_service.get_nepse_home_page_data()
    response.headers["Cache-Control"] = "public, s-maxage=25, stale-while-revalidate=60"
    return data


@router.get("/holdings", response_model=list[PortfolioHoldingOut])
async def holdings(
    session: AsyncSession = Depends(get_read_db),
    user: AuthUser = Depends(get_current_user),
):
    return await investment_service.list_holdings(session, user.id)


@router.get("/portfolios", response_model=PortfoliosPayloadOut)
async def portfolios(
    session: AsyncSession = Depends(get_db),
    user: AuthUser = Depends(get_current_user),
):
    result = await investment_service.list_portfolios(session, user.id)
    if not result:
        default = await investment_service.ensure_default_portfolio(session, user.id)
        result = [default]
    holdings = await investment_service.list_holdings(session, user.id)
    return {"portfolios": result, "holdings": holdings}


@router.post("/portfolios", response_model=PortfolioSaveResult)
async def post_portfolio(
    data: ApiBody,
    session: AsyncSession = Depends(get_db),
    user: AuthUser = Depends(get_current_user),
):
    payload = data.model_dump(by_alias=False)
    portfolio = await investment_service.save_portfolio(
        session,
        user.id,
        {
            "id": payload.get("id"),
            "name": payload.get("name"),
            "description": payload.get("description"),
            "is_default": bool(payload.get("isDefault") or payload.get("is_default")),
        },
    )
    return {"success": True, "portfolio": portfolio}


@router.delete("/portfolios/{portfolio_id}")
async def delete_portfolio(
    portfolio_id: UUID,
    session: AsyncSession = Depends(get_db),
    user: AuthUser = Depends(get_current_user),
):
    await investment_service.delete_portfolio(session, user.id, portfolio_id)
    return {"success": True}


@router.post("/transactions")
async def record_transaction(
    data: ApiBody,
    session: AsyncSession = Depends(get_db),
    user: AuthUser = Depends(get_current_user),
):
    payload = data.model_dump(by_alias=False)
    fees = payload.get("fees")
    result = await investment_service.record_stock_transaction(
        session,
        user.id,
        {
            "portfolio_id": payload.get("portfolioId") or payload.get("portfolio_id"),
            "symbol": payload.get("symbol"),
            "type": payload.get("type") or "buy",
            "quantity": int(payload.get("quantity") or 0),
            "price": int(payload.get("price") or 0),  # paisa
            "fees": int(fees) if fees is not None else None,
            "broker": payload.get("broker"),
            "notes": payload.get("notes"),
        },
    )
    return result


@router.delete("/holdings/{holding_id}")
async def delete_holding(
    holding_id: UUID,
    session: AsyncSession = Depends(get_db),
    user: AuthUser = Depends(get_current_user),
):
    await investment_service.delete_holding(session, user.id, holding_id)
    return {"success": True}


# ---------- Watchlists ----------

@router.get("/watchlists", response_model=WatchlistsPayloadOut)
async def watchlists(
    session: AsyncSession = Depends(get_read_db),
    user: AuthUser = Depends(get_current_user),
):
    lists = await investment_service.list_watchlists(session, user.id)
    items = await investment_service.list_watchlist_items(session, user.id)
    return {"watchlists": lists, "items": items}


@router.post("/watchlists", response_model=WatchlistSaveResult)
async def post_watchlist(
    data: ApiBody,
    session: AsyncSession = Depends(get_db),
    user: AuthUser = Depends(get_current_user),
):
    payload = data.model_dump(by_alias=False)
    watchlist = await investment_service.create_watchlist(
        session, user.id, {"name": payload.get("name"), "description": payload.get("description")}
    )
    return {"success": True, "watchlist": watchlist}


@router.delete("/watchlists/{watchlist_id}")
async def delete_watchlist(
    watchlist_id: UUID,
    session: AsyncSession = Depends(get_db),
    user: AuthUser = Depends(get_current_user),
):
    await investment_service.delete_watchlist(session, user.id, watchlist_id)
    return {"success": True}


@router.post("/watchlists/{watchlist_id}/items")
async def add_watchlist_item(
    watchlist_id: UUID,
    data: ApiBody,
    session: AsyncSession = Depends(get_db),
    user: AuthUser = Depends(get_current_user),
):
    payload = data.model_dump(by_alias=False)
    symbol = payload.get("symbol")
    return await investment_service.add_watchlist_item(session, user.id, watchlist_id, symbol)


@router.delete("/watchlists/items/{item_id}")
async def remove_watchlist_item(
    item_id: UUID,
    session: AsyncSession = Depends(get_db),
    user: AuthUser = Depends(get_current_user),
):
    await investment_service.remove_watchlist_item(session, user.id, item_id)
    return {"success": True}


# ---------- Stock detail & IPO ----------

@router.get("/stocks/{symbol}")
async def stock_detail(
    symbol: str,
    timeframe: str = "1M",
    session: AsyncSession = Depends(get_db),
    user: AuthUser = Depends(get_current_user),
):
    from sqlalchemy import select

    from app.models import Portfolio, Watchlist, WatchlistItem

    stock = await sharehub_service.get_stock_by_symbol(symbol)
    fundamentals = await sharehub_service.get_stock_fundamentals(symbol)
    portfolios = (
        (
            await session.execute(
                select(Portfolio.id, Portfolio.name).where(Portfolio.user_id == user.id)
            )
        ).all()
    )
    watchlists = (
        (
            await session.execute(
                select(Watchlist.id, Watchlist.name).where(Watchlist.user_id == user.id)
            )
        ).all()
    )
    bookmark = (
        await session.execute(
            select(WatchlistItem.id).where(
                WatchlistItem.user_id == user.id,
                WatchlistItem.symbol == symbol.strip().upper(),
            )
        )
    ).scalar_one_or_none()
    return {
        "stock": stock,
        "fundamentals": fundamentals,
        "dividends": sharehub_service.get_stock_dividends(symbol),
        "announcements": sharehub_service.get_stock_announcements(symbol),
        "chart": await sharehub_service.get_stock_chart_data(symbol, timeframe),
        "userPortfolios": [{"id": str(pid), "name": name} for pid, name in portfolios],
        "userWatchlists": [{"id": str(wid), "name": name} for wid, name in watchlists],
        "isBookmarked": bookmark is not None,
    }


@router.get("/ipo")
async def public_offerings(user: AuthUser = Depends(get_current_user)):
    return sharehub_service.get_public_offerings()
