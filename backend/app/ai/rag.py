"""Feature 6: pgvector semantic index over transactions.

content_text is a deterministic snapshot (merchant, category, amount, date,
notes); embeddings come from the provider-agnostic client and are upserted
one-per-transaction. Vector writes/searches use raw SQL with explicit
`::vector` casts — asyncpg needs the pgvector type registered for ORM-bound
parameters, and the cast sidesteps that without a custom type. EVERY query
filters by user_id (rules.md §5.1) even though the HNSW index spans users.
"""

import json
from uuid import UUID

from sqlalchemy import text
from sqlalchemy.ext.asyncio import AsyncSession

from app.ai import client
from app.ai.client import AIResponseError, AIUnavailableError
from app.core.database import SessionLocal
from app.utils.naive import utcnow

EMBED_BATCH = 64


def build_content_text(txn: dict, category_name: str | None) -> str:
    """Deterministic embedding source text. Amounts render in major units for
    semantic usefulness; the DB always keeps minor units."""
    amount_major = abs(txn["amount"]) / 100
    parts = [
        f"{txn['merchant'] or 'Unknown merchant'}",
        f"{category_name or 'Uncategorized'}",
        f"{'income' if txn['amount'] > 0 else 'expense'} {amount_major:,.2f}",
        f"on {txn['date'].date().isoformat() if hasattr(txn['date'], 'date') else txn['date']}",
    ]
    if txn.get("notes"):
        parts.append(f"notes: {txn['notes']}")
    return " — ".join(parts)


async def upsert_embedding(
    session: AsyncSession,
    user_id: UUID,
    transaction_id: UUID,
    content_text: str,
    embedding: list[float],
) -> None:
    """One embedding per transaction, upserted. Raw SQL: str param + ::vector."""
    model = client_settings_model()
    vector_literal = "[" + ",".join(repr(x) for x in embedding) + "]"
    await session.execute(
        text(
            """
            INSERT INTO transaction_embeddings
                (user_id, transaction_id, content_text, embedding, model, updated_at)
            VALUES (:user_id, :txn_id, :content, CAST(:embedding AS vector), :model, :updated_at)
            ON CONFLICT (transaction_id) DO UPDATE
                SET content_text = EXCLUDED.content_text,
                    embedding = EXCLUDED.embedding,
                    model = EXCLUDED.model,
                    updated_at = EXCLUDED.updated_at
            """
        ),
        {
            "user_id": str(user_id),
            "txn_id": str(transaction_id),
            "content": content_text,
            "embedding": vector_literal,
            "model": model,
            "updated_at": utcnow(),
        },
    )


def client_settings_model() -> str:
    from app.core.config import get_settings

    return get_settings().ai_embedding_model


async def embed_transaction(session: AsyncSession, user_id: UUID, txn: dict, category_name: str | None) -> bool:
    try:
        if not client.ai_enabled():
            return False
        content = build_content_text(txn, category_name)
        vectors = await client.embed_texts([content])
        await upsert_embedding(session, user_id, txn["id"], content, vectors[0])
        await session.commit()
        return True
    except (AIUnavailableError, AIResponseError):
        await session.rollback()
        return False


async def background_embed_transaction(transaction_id: UUID, user_id: UUID) -> None:
    """Post-response hook: refresh this transaction's embedding (create/update)."""
    async with SessionLocal() as session:
        try:
            row = (
                await session.execute(
                    text(
                        """
                        SELECT t.id, t.user_id, t.amount, t.merchant, t.date, t.notes, c.name
                        FROM transactions t
                        LEFT JOIN categories c ON c.id = t.category_id
                        WHERE t.id = CAST(:txn_id AS uuid) AND t.user_id = CAST(:user_id AS uuid)
                        """
                    ),
                    {"txn_id": str(transaction_id), "user_id": str(user_id)},
                )
            ).first()
            if not row:
                return
            txn = {
                "id": row[0],
                "user_id": row[1],
                "amount": row[2],
                "merchant": row[3],
                "date": row[4],
                "notes": row[5],
            }
            await embed_transaction(session, user_id, txn, row[6])
        except Exception:
            await session.rollback()


async def backfill_embeddings(session: AsyncSession, user_id: UUID, limit: int = 500) -> dict:
    """Embed user transactions that have no (or stale) embedding yet."""
    if not client.ai_enabled():
        return {"embedded": 0, "remaining": 0, "aiAvailable": False}

    rows = (
        await session.execute(
            text(
                """
                SELECT t.id, t.amount, t.merchant, t.date, t.notes, c.name
                FROM transactions t
                LEFT JOIN categories c ON c.id = t.category_id
                LEFT JOIN transaction_embeddings e ON e.transaction_id = t.id
                WHERE t.user_id = CAST(:user_id AS uuid)
                  AND e.transaction_id IS NULL
                ORDER BY t.date DESC
                LIMIT :limit
                """
            ),
            {"user_id": str(user_id), "limit": limit},
        )
    ).all()

    remaining_row = (
        await session.execute(
            text(
                """
                SELECT count(*) FROM transactions t
                LEFT JOIN transaction_embeddings e ON e.transaction_id = t.id
                WHERE t.user_id = CAST(:user_id AS uuid) AND e.transaction_id IS NULL
                """
            ),
            {"user_id": str(user_id)},
        )
    ).scalar_one()

    embedded = 0
    for i in range(0, len(rows), EMBED_BATCH):
        batch = rows[i : i + EMBED_BATCH]
        contents = [
            build_content_text(
                {
                    "id": r[0],
                    "amount": r[1],
                    "merchant": r[2],
                    "date": r[3],
                    "notes": r[4],
                },
                r[5],
            )
            for r in batch
        ]
        try:
            vectors = await client.embed_texts(contents)
        except (AIUnavailableError, AIResponseError):
            break
        for r, content, vector in zip(batch, contents, vectors, strict=True):
            await upsert_embedding(session, user_id, r[0], content, vector)
            embedded += 1
        await session.commit()

    return {
        "embedded": embedded,
        "remaining": max(0, remaining_row - embedded),
        "aiAvailable": True,
    }


async def search_similar(
    session: AsyncSession, user_id: UUID, query_embedding: list[float], limit: int = 8
) -> list[dict]:
    """Cosine-similarity retrieval, strictly user-scoped."""
    vector_literal = "[" + ",".join(repr(x) for x in query_embedding) + "]"
    rows = (
        await session.execute(
            text(
                """
                SELECT e.transaction_id, e.content_text,
                       1 - (e.embedding <=> CAST(:query AS vector)) AS similarity,
                       t.date, t.amount, t.merchant, t.type, c.name AS category_name
                FROM transaction_embeddings e
                JOIN transactions t ON t.id = e.transaction_id
                LEFT JOIN categories c ON c.id = t.category_id
                WHERE e.user_id = CAST(:user_id AS uuid)
                ORDER BY e.embedding <=> CAST(:query AS vector)
                LIMIT :limit
                """
            ),
            {"user_id": str(user_id), "query": vector_literal, "limit": limit},
        )
    ).all()
    return [
        {
            "transactionId": str(r[0]),
            "contentText": r[1],
            "similarity": round(float(r[2]), 4),
            "date": r[3].date().isoformat() if r[3] else None,
            "amount": r[4],
            "merchant": r[5],
            "type": r[6],
            "categoryName": r[7],
        }
        for r in rows
    ]


def grounding_json(data: dict) -> str:
    return json.dumps(data, ensure_ascii=False, default=str)
