"""Tests for Supabase JWT validation and FastAPI auth dependencies."""

from datetime import UTC, datetime, timedelta

import jwt
import pytest

from app.core.config import get_settings
from app.core.security import verify_supabase_token

SECRET = get_settings().supabase_jwt_secret


def make_token(
    sub: str = "user-123",
    email: str = "user@example.com",
    expires_delta: timedelta = timedelta(hours=1),
    audience: str | None = "authenticated",
) -> str:
    now = datetime.now(UTC)
    payload = {
        "sub": sub,
        "email": email,
        "role": "authenticated",
        "iat": int(now.timestamp()),
        "exp": int((now + expires_delta).timestamp()),
    }
    if audience is not None:
        payload["aud"] = audience
    return jwt.encode(payload, SECRET, algorithm="HS256")


class TestVerifySupabaseToken:
    def test_valid_token_returns_verified_identity(self):
        user = verify_supabase_token(make_token())
        assert user.id == "user-123"
        assert user.email == "user@example.com"

    def test_expired_token_rejected(self):
        with pytest.raises(jwt.InvalidTokenError):
            verify_supabase_token(make_token(expires_delta=timedelta(hours=-1)))

    def test_garbage_token_rejected(self):
        with pytest.raises(jwt.InvalidTokenError):
            verify_supabase_token("not-a-jwt")

    def test_wrong_signature_rejected(self):
        forged = jwt.encode({"sub": "attacker", "aud": "authenticated",
                             "exp": int(datetime.now(UTC).timestamp()) + 3600},
                            "wrong-secret", algorithm="HS256")
        with pytest.raises(jwt.InvalidTokenError):
            verify_supabase_token(forged)

    def test_wrong_audience_rejected(self):
        token = make_token(audience="other-service")
        with pytest.raises(jwt.InvalidTokenError):
            verify_supabase_token(token)

    def test_missing_sub_rejected(self):
        now = int(datetime.now(UTC).timestamp())
        token = jwt.encode({"aud": "authenticated", "exp": now + 3600}, SECRET, algorithm="HS256")
        with pytest.raises(jwt.InvalidTokenError):
            verify_supabase_token(token)


class TestDependencies:
    @pytest.mark.asyncio
    async def test_missing_bearer_is_401(self):
        from fastapi import HTTPException

        from app.deps import get_current_user

        with pytest.raises(HTTPException) as exc:
            await get_current_user(creds=None)
        assert exc.value.status_code == 401

    @pytest.mark.asyncio
    async def test_invalid_bearer_is_401(self):
        from fastapi import HTTPException
        from fastapi.security import HTTPAuthorizationCredentials

        from app.deps import get_current_user

        creds = HTTPAuthorizationCredentials(scheme="Bearer", credentials="garbage")
        with pytest.raises(HTTPException) as exc:
            await get_current_user(creds=creds)
        assert exc.value.status_code == 401

    @pytest.mark.asyncio
    async def test_valid_bearer_returns_user(self):
        from fastapi.security import HTTPAuthorizationCredentials

        from app.deps import get_current_user

        creds = HTTPAuthorizationCredentials(scheme="Bearer", credentials=make_token())
        user = await get_current_user(creds=creds)
        assert user.id == "user-123"

    @pytest.mark.asyncio
    async def test_cron_secret_gate(self):
        from fastapi import HTTPException

        from app.deps import require_cron_secret

        with pytest.raises(HTTPException) as exc:
            await require_cron_secret(authorization="Bearer wrong")
        assert exc.value.status_code == 401

        # Unset/unconfigured secret also denies access
        with pytest.raises(HTTPException):
            await require_cron_secret(authorization="")


class TestAlgorithmDispatch:
    """Supabase projects can issue ES256 (JWKS) and legacy HS256 tokens."""

    def test_hs256_token_without_secret_raises_clear_error(self):
        import os

        from app.core import security

        os.environ["SUPABASE_JWT_SECRET"] = ""  # force JWKS-only mode
        security.settings.supabase_jwt_secret = None
        try:
            token = make_token()
            with pytest.raises(security.MisconfiguredAuthError) as exc:
                security.verify_supabase_token(token)
            assert "SUPABASE_JWT_SECRET" in str(exc.value)
        finally:
            security.settings.supabase_jwt_secret = SECRET
            os.environ["SUPABASE_JWT_SECRET"] = SECRET

    def test_es256_header_dispatches_to_jwks_path(self):
        """An ES256 header must NOT be validated with the HS256 secret.

        The JWKS client is stubbed (offline test): a spoofed ES256 header
        must fail via the JWKS path instead of passing through HS256.
        """
        import base64
        import json

        from jwt import PyJWKClientError

        from app.core import security

        token = jwt.encode(
            {"sub": "user-es", "aud": "authenticated",
             "exp": int(datetime.now(UTC).timestamp()) + 600},
            SECRET, algorithm="HS256",
        )
        _h, p, _sig = token.split(".")
        forged_header = base64.urlsafe_b64encode(
            json.dumps({"alg": "ES256", "typ": "JWT", "kid": "nonexistent"}).encode()
        ).rstrip(b"=").decode()
        forged = f"{forged_header}.{p}.sig"

        def _no_key(_token):
            raise PyJWKClientError("Unable to find a signing key that matches")

        original = security._jwks_client.get_signing_key_from_jwt
        security._jwks_client.get_signing_key_from_jwt = _no_key
        try:
            with pytest.raises(jwt.InvalidTokenError):
                security.verify_supabase_token(forged)
        finally:
            security._jwks_client.get_signing_key_from_jwt = original
