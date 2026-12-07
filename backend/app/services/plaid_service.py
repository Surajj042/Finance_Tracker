"""Plaid open-banking service — parity ports of plaid-service.ts, plaid-crypto.ts,
and the /api/plaid/* route handlers."""

import base64
import os
from datetime import UTC, datetime
from uuid import UUID

import httpx
from cryptography.hazmat.primitives.ciphers.aead import AESGCM
from sqlalchemy import select, update
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.cache import app_cache
from app.core.config import get_settings
from app.core.errors import ServiceUnavailableError, ValidationError
from app.models import Account, PlaidItem, Transaction
from app.utils.dates import parse_date_input
from app.utils.money import to_minor_units
from app.utils.naive import to_naive_utc, utcnow

settings = get_settings()

PLAID_URLS = {
    "sandbox": "https://sandbox.plaid.com",
    "development": "https://development.plaid.com",
    "production": "https://production.plaid.com",
}
BASE_URL = PLAID_URLS.get(settings.plaid_env, PLAID_URLS["sandbox"])


def _credentials() -> dict:
    if not settings.plaid_client_id or not settings.plaid_secret:
        raise ValidationError(
            "Open Banking is not configured. Set PLAID_CLIENT_ID and PLAID_SECRET."
        )
    return {"client_id": settings.plaid_client_id, "secret": settings.plaid_secret}


async def _plaid_post(path: str, payload: dict) -> dict:
    body = {**_credentials(), **payload}
    async with httpx.AsyncClient(timeout=15) as client:
        res = await client.post(f"{BASE_URL}{path}", json=body)
    if res.status_code >= 400:
        is_json = res.headers.get("content-type", "").startswith("application/json")
        detail = res.json().get("error_message") if is_json else None
        raise ServiceUnavailableError(detail or f"Plaid request failed ({res.status_code})")
    return res.json()


# ---------- Token crypto (AES-256-GCM, wire-compatible with plaid-crypto.ts) ----------

def _encryption_key() -> bytes:
    raw = settings.plaid_token_encryption_key
    if not raw:
        raise ValidationError("PLAID_TOKEN_ENCRYPTION_KEY is not configured")
    key = base64.b64decode(raw)
    if len(key) != 32:
        raise ValidationError("PLAID_TOKEN_ENCRYPTION_KEY must be 32 bytes, base64-encoded")
    return key


def encrypt_token(plaintext: str) -> str:
    """v1:<iv b64>:<tag b64>:<ciphertext b64> — identical format to the TS helper."""
    aes = AESGCM(_encryption_key())
    iv = os.urandom(12)
    encrypted = aes.encrypt(iv, plaintext.encode("utf-8"), None)
    ciphertext, tag = encrypted[:-16], encrypted[-16:]
    return ":".join(
        ["v1", base64.b64encode(iv).decode(), base64.b64encode(tag).decode(),
         base64.b64encode(ciphertext).decode()]
    )


def decrypt_token(payload: str) -> str:
    parts = payload.split(":")
    if len(parts) != 4 or parts[0] != "v1":
        raise ValidationError("Invalid encrypted Plaid token")
    _, iv, tag, ciphertext = parts
    aes = AESGCM(_encryption_key())
    plaintext = aes.decrypt(
        base64.b64decode(iv), base64.b64decode(ciphertext) + base64.b64decode(tag), None
    )
    return plaintext.decode("utf-8")


# ---------- Plaid API surface ----------

async def create_link_token(user_id: str) -> dict:
    data = await _plaid_post("/link/token/create", {
        "client_name": "FinSpace Wealth",
        "country_codes": ["US", "CA", "GB"],
        "language": "en",
        "user": {"client_user_id": user_id},
        "products": ["transactions"],
    })
    return {"linkToken": data["link_token"], "expiration": data.get("expiration")}


async def exchange_public_token(public_token: str) -> dict:
    data = await _plaid_post("/item/public_token/exchange", {"public_token": public_token})
    return {"accessToken": data["access_token"], "itemId": data["item_id"]}


async def get_accounts(access_token: str) -> list[dict]:
    data = await _plaid_post("/accounts/get", {"access_token": access_token})
    return data.get("accounts", []) if isinstance(data.get("accounts"), list) else []


def map_plaid_account_type(account_type: str, subtype: str | None) -> str:
    if account_type == "depository":
        return "savings" if subtype == "savings" else "checking"
    if account_type == "credit":
        return "credit"
    if account_type in ("investment", "brokerage"):
        return "investment"
    return "cash"


def _plaid_balance_minor(acc: dict, acc_type: str, currency: str | None = None) -> int:
    balances = acc.get("balances") or {}
    raw_balance = balances.get("current")
    if raw_balance is None:
        raw_balance = balances.get("available") or 0
    cur = currency or balances.get("iso_currency_code") or "NPR"
    balance_minor = to_minor_units(float(raw_balance), cur) if isinstance(raw_balance, (int, float)) else 0
    # Liability balances are stored negative across ledger accounts so link matches sync.
    return -abs(balance_minor) if acc_type == "credit" else balance_minor


def map_plaid_transaction_to_ledger(
    user_id: UUID, account_id: UUID, tx: dict, currency: str | None = None
) -> dict:
    """Plaid outflows are positive; the ledger stores expenses negative (parity)."""
    cur = currency or tx.get("iso_currency_code") or "NPR"
    amount = -to_minor_units(float(tx["amount"]), cur)
    return {
        "user_id": user_id,
        "account_id": account_id,
        "amount": amount,
        "type": "expense" if amount < 0 else "income",
        "merchant": tx.get("merchant_name") or tx.get("name") or "Plaid transaction",
        "date": to_naive_utc(parse_date_input(tx["date"])),
        "notes": "Imported via Plaid",
        "status": "completed",
        "plaid_transaction_id": tx["transaction_id"],
    }


async def sync_transactions_page(access_token: str, cursor: str | None) -> dict:
    payload = {"access_token": access_token, "count": 500}
    if cursor:
        payload["cursor"] = cursor
    data = await _plaid_post("/transactions/sync", payload)
    return {
        "added": data.get("added", []),
        "modified": data.get("modified", []),
        "removed": data.get("removed", []),
        "nextCursor": data.get("next_cursor"),
        "hasMore": bool(data.get("has_more")),
    }


# ---------- Route-handler logic (parity ports) ----------

async def exchange_and_store_token(
    session: AsyncSession,
    user_id: UUID,
    public_token: str,
    institution_name: str | None,
    institution_id: str | None,
) -> dict:
    """Port of /api/plaid/exchange-token: exchange, fetch authoritative accounts,
    upsert the plaid_item and mirror accounts in one transaction."""
    exchanged = await exchange_public_token(public_token)
    access_token = exchanged["accessToken"]
    item_id = exchanged["itemId"]

    plaid_accounts = await get_accounts(access_token)
    encrypted = encrypt_token(access_token)

    from sqlalchemy.dialects.postgresql import insert as pg_insert

    saved = 0
    async with session.begin():
        item = (
            await session.execute(
                pg_insert(PlaidItem)
                .values(
                    user_id=user_id,
                    item_id=item_id,
                    institution_id=institution_id,
                    institution_name=institution_name,
                    access_token_encrypted=encrypted,
                )
                .on_conflict_do_update(
                    index_elements=["user_id", "item_id"],
                    set_={
                        "institution_id": institution_id,
                        "institution_name": institution_name,
                        "access_token_encrypted": encrypted,
                        "updated_at": utcnow(),
                    },
                )
                .returning(PlaidItem.id)
            )
        ).scalar_one()

        for acc in plaid_accounts:
            name = acc.get("official_name") or acc.get("name") or f"{institution_name or 'Connected'} Account"
            acc_type = map_plaid_account_type(acc.get("type", ""), acc.get("subtype"))
            acc_currency = str((acc.get("balances") or {}).get("iso_currency_code") or "NPR").upper()
            balance_minor = _plaid_balance_minor(acc, acc_type, acc_currency)

            await session.execute(
                pg_insert(Account)
                .values(
                    user_id=user_id,
                    name=name,
                    type=acc_type,
                    currency=acc_currency,
                    balance=balance_minor,
                    institution=institution_name or "Open Banking",
                    plaid_item_id=item,
                    plaid_account_id=acc["account_id"],
                )
                .on_conflict_do_update(
                    index_elements=["user_id", "plaid_account_id"],
                    set_={
                        "name": name,
                        "type": acc_type,
                        "currency": acc_currency,
                        "balance": balance_minor,
                        "institution": institution_name or "Open Banking",
                        "plaid_item_id": item,
                        "is_archived": False,
                        "updated_at": utcnow(),
                    },
                )
            )
            saved += 1

    app_cache.invalidate(f"accounts:{user_id}")
    app_cache.invalidate(f"dashboard:{user_id}")
    return {
        "success": True,
        "message": "Bank account connection established successfully",
        "itemId": item_id,
        "accountsCreated": saved,
    }


async def sync_user_transactions(session: AsyncSession, user_id: UUID) -> dict:
    """Port of /api/plaid/sync: cursor-paged transaction sync + balance reset."""
    from sqlalchemy import delete as sa_delete

    imported = updated = removed = 0
    errors: list[str] = []

    # Open begin() before the initial SELECT so SQLAlchemy's autobegin doesn't
    # collide with an explicit nested session.begin().
    async with session.begin():
      items = list(
          (
              await session.execute(select(PlaidItem).where(PlaidItem.user_id == user_id))
          )
          .scalars()
          .all()
      )
      if not items:
          raise ValidationError("No linked Plaid items")

      for item in items:
        try:
            access_token = decrypt_token(item.access_token_encrypted)
            local_accounts = list(
                (
                    await session.execute(
                        select(Account).where(
                            Account.user_id == user_id, Account.plaid_item_id == item.id
                        )
                    )
                )
                .scalars()
                .all()
            )
            account_by_plaid_id = {a.plaid_account_id: a for a in local_accounts if a.plaid_account_id}

            cursor = item.transactions_cursor
            has_more = True
            pages = 0

            while has_more and pages < 10:
                page = await sync_transactions_page(access_token, cursor)

                for tx in page["added"]:
                    if tx.get("pending"):
                        continue
                    local = account_by_plaid_id.get(tx["account_id"])
                    if not local:
                        continue
                    from sqlalchemy.dialects.postgresql import insert as pg_insert

                    values = map_plaid_transaction_to_ledger(
                        user_id, local.id, tx, getattr(local, "currency", None)
                    )
                    result = await session.execute(
                        pg_insert(Transaction)
                        .values(**values)
                        .on_conflict_do_update(
                            index_elements=["user_id", "plaid_transaction_id"],
                            set_={k: v for k, v in values.items()
                                  if k not in ("user_id", "plaid_transaction_id")},
                        )
                        .returning(Transaction.id)
                    )
                    imported += len(result.all())

                for tx in page["modified"]:
                    if tx.get("pending"):
                        continue
                    local = account_by_plaid_id.get(tx["account_id"])
                    if not local:
                        continue
                    values = map_plaid_transaction_to_ledger(
                        user_id, local.id, tx, getattr(local, "currency", None)
                    )
                    result = await session.execute(
                        update(Transaction)
                        .where(
                            Transaction.user_id == user_id,
                            Transaction.plaid_transaction_id == tx["transaction_id"],
                        )
                        .values(**{k: v for k, v in values.items()
                                   if k not in ("user_id", "plaid_transaction_id")})
                        .returning(Transaction.id)
                    )
                    updated += len(result.all())

                for tx in page["removed"]:
                    result = await session.execute(
                        sa_delete(Transaction)
                        .where(
                            Transaction.user_id == user_id,
                            Transaction.plaid_transaction_id == tx["transaction_id"],
                        )
                        .returning(Transaction.id)
                    )
                    removed += len(result.all())

                cursor = page["nextCursor"]
                has_more = page["hasMore"]
                pages += 1

            await session.execute(
                update(PlaidItem)
                .where(PlaidItem.id == item.id, PlaidItem.user_id == user_id)
                .values(transactions_cursor=cursor, updated_at=utcnow())
            )

            # Balances are authoritative from Plaid: set, never increment.
            for acc in await get_accounts(access_token):
                local = account_by_plaid_id.get(acc["account_id"])
                if not local:
                    continue
                balance_minor = _plaid_balance_minor(acc, local.type, getattr(local, "currency", None))
                await session.execute(
                    update(Account)
                    .where(Account.id == local.id, Account.user_id == user_id)
                    .values(balance=balance_minor, updated_at=utcnow())
                )
        except Exception as exc:
            errors.append(str(exc))

    app_cache.invalidate(f"accounts:{user_id}")
    app_cache.invalidate(f"dashboard:{user_id}")

    if errors and len(errors) == len(items):
        raise ServiceUnavailableError(errors[0])

    return {"success": True, "imported": imported, "updated": updated, "removed": removed,
            "errors": errors}


def now_iso() -> str:
    return datetime.now(UTC).isoformat()
