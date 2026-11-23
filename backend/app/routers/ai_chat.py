"""Router: AI Finance Assistant (Feature 6) — hybrid SQL + RAG chat."""

from uuid import UUID

from fastapi import APIRouter, Depends
from sqlalchemy.ext.asyncio import AsyncSession

from app.ai import chat, rag
from app.core.security import AuthUser
from app.deps import get_current_user, get_db, get_read_db
from app.schemas.ai import ChatMessageIn

router = APIRouter(prefix="/ai", dependencies=[Depends(get_current_user)])


@router.post("/chat")
async def post_chat(
    data: ChatMessageIn,
    session: AsyncSession = Depends(get_db),
    user: AuthUser = Depends(get_current_user),
):
    return await chat.chat(session, user.id, data.content, data.session_id)


@router.get("/chat/sessions")
async def get_sessions(
    session: AsyncSession = Depends(get_read_db),
    user: AuthUser = Depends(get_current_user),
):
    return {"sessions": await chat.list_sessions(session, user.id)}


@router.get("/chat/sessions/{session_id}")
async def get_messages(
    session_id: UUID,
    session: AsyncSession = Depends(get_read_db),
    user: AuthUser = Depends(get_current_user),
):
    return {"messages": await chat.get_session_messages(session, user.id, session_id)}


@router.post("/embeddings/backfill")
async def backfill(
    session: AsyncSession = Depends(get_db),
    user: AuthUser = Depends(get_current_user),
):
    """Embed historical transactions that don't have a vector yet."""
    return await rag.backfill_embeddings(session, user.id)
