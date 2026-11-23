"""Supabase JWT validation.

The browser keeps using Supabase Auth exactly as today (cookies via @supabase/ssr,
session refresh in Next.js proxy). FastAPI only VALIDATES the JWT Supabase issued —
it never trusts decoded-but-unverified payloads or client-supplied identity headers.

Supabase projects may issue BOTH token kinds:
- ES256/RS256 asymmetric tokens (current signing keys, kid header)  -> JWKS
- Legacy HS256 tokens (anon keys, sessions from older signing keys) -> JWT secret

The validator dispatches on the token's `alg` header. Reading the header unverified
only selects which key material to use — the signature itself is then fully verified,
so the dispatch cannot be used to bypass validation.
"""

from dataclasses import dataclass

import jwt
from jwt import InvalidTokenError, PyJWKClient, PyJWKClientError

from app.core.config import get_settings

settings = get_settings()

_ASYMMETRIC_ALGORITHMS = ["RS256", "ES256"]


class MisconfiguredAuthError(InvalidTokenError):
    """The token needs key material this backend hasn't been given."""


@dataclass(frozen=True)
class AuthUser:
    """Minimal verified identity derived exclusively from validated claims."""

    id: str
    email: str


_jwks_client = PyJWKClient(
    f"{settings.supabase_url}/auth/v1/.well-known/jwks.json", cache_keys=True
)


def _get_signing_key(token: str):
    """Resolve the signing key for a token.

    - kid present: exact JWKS match (PyJWKClient caches + refreshes).
    - kid absent (e.g. tokens minted before a kid was embedded): fall back to the
      single asymmetric key when the JWKS contains exactly one.
    """
    try:
        return _jwks_client.get_signing_key_from_jwt(token).key
    except PyJWKClientError as exc:
        header = jwt.get_unverified_header(token)
        if header.get("kid") is None:
            jwks = _jwks_client.get_jwk_set()
            keys = list(jwks.keys)
            if len(keys) == 1:
                return keys[0].key
        raise exc


def verify_supabase_token(token: str) -> AuthUser:
    """Validate a Supabase access token; raise InvalidTokenError when invalid."""
    options = {"require": ["exp", "sub"]}

    # Unverified header peek: only chooses the key material (alg/kid). The
    # signature is verified below against that material, so a spoofed header
    # still fails validation.
    header = jwt.get_unverified_header(token)
    alg = header.get("alg", "")

    if alg == "HS256":
        if not settings.supabase_jwt_secret:
            raise MisconfiguredAuthError(
                "Token is HS256-signed but SUPABASE_JWT_SECRET is not configured "
                "(Dashboard -> Settings -> API -> JWT Settings)"
            )
        payload = jwt.decode(
            token,
            settings.supabase_jwt_secret,
            algorithms=["HS256"],
            audience=settings.supabase_audience,
            options=options,
        )
    else:
        # JWKS fetch/matching failures (unreachable endpoint, unknown kid with
        # multiple keys) must surface as 401s, not 500s.
        try:
            key = _get_signing_key(token)
        except PyJWKClientError as exc:
            raise InvalidTokenError(f"Signing key unavailable: {exc}") from exc
        payload = jwt.decode(
            token,
            key,
            algorithms=_ASYMMETRIC_ALGORITHMS,
            audience=settings.supabase_audience,
            options=options,
        )

    return AuthUser(id=payload["sub"], email=payload.get("email", ""))
