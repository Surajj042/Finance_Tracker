"""Router: AI Finance Assistant (Feature 6) — tool-calling + hybrid SQL/RAG chat & SSE stream."""

from uuid import UUID

from fastapi import APIRouter, Depends
from fastapi.responses import StreamingResponse
from sqlalchemy.ext.asyncio import AsyncSession

from app.ai import chat, rag
from app.ai.rate_limit import enforce_ai_rate_limit
from app.core.security import AuthUser
from app.deps import get_current_user, get_db, get_read_db
from app.schemas.ai import ChatMessageIn

router = APIRouter(prefix="/ai", dependencies=[Depends(get_current_user)])


@router.post("/chat", dependencies=[Depends(enforce_ai_rate_limit)])
async def post_chat(
    data: ChatMessageIn,
    session: AsyncSession = Depends(get_db),
    user: AuthUser = Depends(get_current_user),
):
    return await chat.chat(
        session, user.id, data.content, data.session_id, current_path=data.current_path
    )


@router.post("/chat/stream", dependencies=[Depends(enforce_ai_rate_limit)])
async def post_chat_stream(
    data: ChatMessageIn,
    session: AsyncSession = Depends(get_db),
    user: AuthUser = Depends(get_current_user),
):
    return StreamingResponse(
        chat.stream_chat_events(
            session, user.id, data.content, data.session_id, current_path=data.current_path
        ),
        media_type="text/event-stream",
        headers={"Cache-Control": "no-cache", "X-Accel-Buffering": "no"},
    )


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


@router.post("/embeddings/backfill", dependencies=[Depends(enforce_ai_rate_limit)])
async def backfill(
    session: AsyncSession = Depends(get_db),
    user: AuthUser = Depends(get_current_user),
):
    """Embed historical or stale transactions."""
    return await rag.backfill_embeddings(session, user.id)
