"""Authenticated AES-256-GCM encryption for server-side BYOK AI secrets.

Keys are stored encrypted at rest (`v1:<iv_b64>:<tag_b64>:<ciphertext_b64>`),
masked on read (`••••1a2b`), and never logged or returned to client bundles.
"""

import base64
import hashlib
import os

from cryptography.hazmat.primitives.ciphers.aead import AESGCM

from app.core.config import get_settings
from app.core.errors import ValidationError


def _derive_32_byte_key() -> bytes:
    settings = get_settings()
    for candidate in (
        settings.ai_key_encryption_secret,
        settings.plaid_token_encryption_key,
    ):
        if candidate:
            try:
                decoded = base64.b64decode(candidate)
                if len(decoded) == 32:
                    return decoded
            except Exception:
                pass
            return hashlib.sha256(candidate.encode("utf-8")).digest()

    # Self-hosting fallback: deterministic HKDF-style SHA-256 derivation from server secret
    seed = settings.supabase_jwt_secret or settings.cron_secret or settings.database_url
    return hashlib.sha256(f"finspace-ai-byok-v1:{seed}".encode()).digest()


def encrypt_secret(plaintext: str) -> str:
    clean = plaintext.strip()
    if not clean:
        raise ValidationError("API key cannot be empty")
    aes = AESGCM(_derive_32_byte_key())
    iv = os.urandom(12)
    encrypted = aes.encrypt(iv, clean.encode("utf-8"), b"finspace-ai-key")
    ciphertext, tag = encrypted[:-16], encrypted[-16:]
    return ":".join(
        [
            "v1",
            base64.b64encode(iv).decode("ascii"),
            base64.b64encode(tag).decode("ascii"),
            base64.b64encode(ciphertext).decode("ascii"),
        ]
    )


def decrypt_secret(envelope: str) -> str:
    parts = (envelope or "").split(":")
    if len(parts) != 4 or parts[0] != "v1":
        raise ValidationError("Stored provider credential is invalid or corrupted")
    _, iv_b64, tag_b64, ct_b64 = parts
    try:
        aes = AESGCM(_derive_32_byte_key())
        plaintext = aes.decrypt(
            base64.b64decode(iv_b64),
            base64.b64decode(ct_b64) + base64.b64decode(tag_b64),
            b"finspace-ai-key",
        )
        return plaintext.decode("utf-8")
    except Exception as exc:
        raise ValidationError("Could not decrypt stored provider credential") from exc


def extract_last4(secret: str | None) -> str | None:
    if not secret:
        return None
    clean = secret.strip()
    if not clean:
        return None
    return clean[-4:] if len(clean) >= 4 else clean


def format_masked_key(last4: str | None) -> str | None:
    if not last4:
        return None
    return f"••••{last4}"
