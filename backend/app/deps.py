"""Shared FastAPI dependencies: DB session, current user, cron secret.

Identity comes ONLY from a validated Supabase JWT. Routers must never read
identity from query params, request bodies, or custom headers (the Next.js
proxy already strips x-user-id / x-user-email / x-user-metadata).
"""

import hmac

from fastapi import Depends, Header, HTTPException, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from jwt import InvalidTokenError
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.database import get_read_session, get_session
from app.core.security import AuthUser, verify_supabase_token

bearer_scheme = HTTPBearer(auto_error=False)


async def get_db(session: AsyncSession = Depends(get_session)) -> AsyncSession:
    return session


async def get_read_db(session: AsyncSession = Depends(get_read_session)) -> AsyncSession:
    """Autocommit session for GET-only endpoints — skips BEGIN/COMMIT round trips."""
    return session


async def get_current_user(
    creds: HTTPAuthorizationCredentials | None = Depends(bearer_scheme),
) -> AuthUser:
    if creds is None:
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Missing bearer token")
    try:
        return verify_supabase_token(creds.credentials)
    except InvalidTokenError as exc:
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Invalid or expired token") from exc


async def require_cron_secret(authorization: str = Header(default="")) -> None:
    """Dependency for /api/v1/cron/* endpoints (mirrors the Next.js CRON_SECRET gate)."""
    from app.core.config import get_settings

    expected = get_settings().cron_secret
    expected_header = f"Bearer {expected}" if expected else ""
    if not expected or not hmac.compare_digest(authorization.encode(), expected_header.encode()):
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Invalid cron secret")
