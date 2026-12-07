"""Feature 6a: Hybrid lexical + pgvector semantic retrieval over transactions.

Phase 2 upgrades:
- Content-snapshot check skips `embed_texts` when a transaction edit did not
  change its text representation (saves 100% of redundant edit embeddings).
- PII redaction (`redact_sensitive_text`) before generating embeddings so card
  numbers, phone/wallet IDs, and account numbers in `notes` never leave the server.
- Incremental refresh helpers (`refresh_embeddings_for_transactions`,
  `background_refresh_user_embeddings`) keep embeddings fresh after CSV imports,
  Plaid syncs, recurring cron runs, bulk categorization, and category renames.
- `search_similar` enforces a cosine similarity floor (`>= 0.35`), optional
  `start_date` / `end_date` / `tx_type` SQL filters, and enables `pgvector 0.8`
  `hnsw.iterative_scan = 'relaxed_order'` to avoid post-filter under-recall.
- `hybrid_search_transactions` combines PostgreSQL Full-Text Search (`tsvector` +
  `ILIKE`) with optional vector similarity via Reciprocal Rank Fusion (RRF), so
  search works accurately even with 0 embeddings or non-embedding providers.
"""

import json
from datetime import date, datetime, timedelta
from uuid import UUID

from sqlalchemy import text
from sqlalchemy.ext.asyncio import AsyncSession

from app.ai import client
from app.ai.client import AIResponseError, AIUnavailableError
from app.ai.privacy import (
    UserAiPrivacyContext,
    get_user_ai_context,
    redact_sensitive_text,
)
from app.ai.router import ai_execution_scope
from app.core.database import SessionLocal
from app.utils.naive import utcnow

EMBED_BATCH = 64
MIN_SIMILARITY = 0.35
RRF_K = 60


def build_content_text(
    txn: dict, category_name: str | None, *, redact: bool = True
) -> str:
    """Deterministic embedding source text (amounts in major units, PII redacted)."""
    amount_major = abs(txn["amount"]) / 100
    merchant = txn.get("merchant") or "Unknown merchant"
    notes = txn.get("notes") or ""
    if redact:
        merchant = redact_sensitive_text(merchant)
        notes = redact_sensitive_text(notes)

    raw_date = txn["date"]
    date_iso = raw_date.date().isoformat() if hasattr(raw_date, "date") else str(raw_date)[:10]
    parts = [
        merchant,
        f"{category_name or 'Uncategorized'}",
        f"{'income' if txn['amount'] > 0 else 'expense'} {amount_major:,.2f}",
        f"on {date_iso}",
    ]
    if notes:
        parts.append(f"notes: {notes[:400]}")
    return " — ".join(parts)


async def upsert_embedding(
    session: AsyncSession,
    user_id: UUID,
    transaction_id: UUID,
    content_text: str,
    embedding: list[float],
) -> None:
    """One embedding per transaction, upserted via explicit `::vector` cast."""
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


async def embed_transaction(
    session: AsyncSession,
    user_id: UUID,
    txn: dict,
    category_name: str | None,
    *,
    privacy_ctx: UserAiPrivacyContext | None = None,
) -> bool:
    try:
        ctx = privacy_ctx or await get_user_ai_context(session, user_id)
        if not client.is_ai_allowed(ctx):
            return False
        content = build_content_text(txn, category_name, redact=ctx.redact_pii)

        # Skip API call if identical content_text is already indexed
        existing = (
            await session.execute(
                text(
                    """
                    SELECT content_text FROM transaction_embeddings
                    WHERE transaction_id = CAST(:txn_id AS uuid)
                      AND user_id = CAST(:user_id AS uuid)
                    """
                ),
                {"txn_id": str(txn["id"]), "user_id": str(user_id)},
            )
        ).scalar_one_or_none()
        if existing == content:
            return True

        with ai_execution_scope(user_id, "embeddings"):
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


async def refresh_embeddings_for_transactions(
    session: AsyncSession, user_id: UUID, txn_ids: list[UUID]
) -> int:
    """Batch-refresh embeddings for specific transactions (e.g. after bulk categorize)."""
    if not txn_ids:
        return 0
    ctx = await get_user_ai_context(session, user_id)
    if not client.is_ai_allowed(ctx):
        return 0

    id_strings = [str(tid) for tid in txn_ids]
    rows = (
        await session.execute(
            text(
                """
                SELECT t.id, t.amount, t.merchant, t.date, t.notes, c.name, e.content_text
                FROM transactions t
                LEFT JOIN categories c ON c.id = t.category_id
                LEFT JOIN transaction_embeddings e ON e.transaction_id = t.id
                WHERE t.user_id = CAST(:user_id AS uuid)
                  AND CAST(t.id AS text) = ANY(:id_list)
                """
            ),
            {"user_id": str(user_id), "id_list": id_strings},
        )
    ).all()

    pending: list[tuple[UUID, str]] = []
    for r in rows:
        content = build_content_text(
            {"id": r[0], "amount": r[1], "merchant": r[2], "date": r[3], "notes": r[4]},
            r[5],
            redact=ctx.redact_pii,
        )
        if r[6] != content:
            pending.append((r[0], content))

    embedded = 0
    for i in range(0, len(pending), EMBED_BATCH):
        batch = pending[i : i + EMBED_BATCH]
        try:
            with ai_execution_scope(user_id, "embeddings"):
                vectors = await client.embed_texts([c for _, c in batch])
        except (AIUnavailableError, AIResponseError):
            break
        for (tid, content), vector in zip(batch, vectors, strict=True):
            await upsert_embedding(session, user_id, tid, content, vector)
            embedded += 1
        await session.commit()
    return embedded


async def background_refresh_user_embeddings(user_id: UUID, limit: int = 200) -> None:
    """Background task for CSV import / Plaid sync / category rename."""
    async with SessionLocal() as session:
        try:
            await backfill_embeddings(session, user_id, limit=limit)
        except Exception:
            await session.rollback()


async def backfill_embeddings(session: AsyncSession, user_id: UUID, limit: int = 500) -> dict:
    """Embed user transactions that have no embedding OR a stale embedding."""
    ctx = await get_user_ai_context(session, user_id)
    if not client.is_ai_allowed(ctx):
        return {"embedded": 0, "remaining": 0, "aiAvailable": False}

    rows = (
        await session.execute(
            text(
                """
                SELECT t.id, t.amount, t.merchant, t.date, t.notes, c.name, e.content_text
                FROM transactions t
                LEFT JOIN categories c ON c.id = t.category_id
                LEFT JOIN transaction_embeddings e ON e.transaction_id = t.id
                WHERE t.user_id = CAST(:user_id AS uuid)
                  AND (e.transaction_id IS NULL OR t.updated_at > e.updated_at)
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
                WHERE t.user_id = CAST(:user_id AS uuid)
                  AND (e.transaction_id IS NULL OR t.updated_at > e.updated_at)
                """
            ),
            {"user_id": str(user_id)},
        )
    ).scalar_one()

    pending: list[tuple[UUID, str]] = []
    for r in rows:
        content = build_content_text(
            {"id": r[0], "amount": r[1], "merchant": r[2], "date": r[3], "notes": r[4]},
            r[5],
            redact=ctx.redact_pii,
        )
        if r[6] != content:
            pending.append((r[0], content))

    embedded = 0
    for i in range(0, len(pending), EMBED_BATCH):
        batch = pending[i : i + EMBED_BATCH]
        try:
            with ai_execution_scope(user_id, "embeddings"):
                vectors = await client.embed_texts([c for _, c in batch])
        except (AIUnavailableError, AIResponseError):
            break
        for (tid, content), vector in zip(batch, vectors, strict=True):
            await upsert_embedding(session, user_id, tid, content, vector)
            embedded += 1
        await session.commit()

    return {
        "embedded": embedded,
        "remaining": max(0, int(remaining_row or 0) - embedded),
        "aiAvailable": True,
    }


async def search_similar(
    session: AsyncSession,
    user_id: UUID,
    query_embedding: list[float],
    limit: int = 8,
    *,
    min_similarity: float = MIN_SIMILARITY,
    start_date: date | None = None,
    end_date: date | None = None,
    tx_type: str | None = None,
) -> list[dict]:
    """Cosine-similarity retrieval, strictly user-scoped with similarity floor."""
    vector_literal = "[" + ",".join(repr(x) for x in query_embedding) + "]"
    where_clauses = [
        "e.user_id = CAST(:user_id AS uuid)",
        "(1 - (e.embedding <=> CAST(:query AS vector))) >= :min_sim",
    ]
    params: dict = {
        "user_id": str(user_id),
        "query": vector_literal,
        "limit": max(1, min(limit, 20)),
        "min_sim": min_similarity,
    }
    if start_date:
        where_clauses.append("t.date >= :start_dt")
        params["start_dt"] = datetime(start_date.year, start_date.month, start_date.day)
    if end_date:
        where_clauses.append("t.date < :end_excl")
        params["end_excl"] = datetime(end_date.year, end_date.month, end_date.day) + timedelta(days=1)
    if tx_type and tx_type in ("income", "expense", "transfer"):
        where_clauses.append("t.type = :tx_type")
        params["tx_type"] = tx_type

    # pgvector 0.8+: enable relaxed iterative scan when inside a transaction so
    # per-user filtering never starves HNSW candidate pools.
    if session.in_transaction():
        try:
            async with session.begin_nested():
                await session.execute(text("SET LOCAL hnsw.iterative_scan = 'relaxed_order'"))
        except Exception:
            pass

    sql = f"""
        SELECT e.transaction_id, e.content_text,
               1 - (e.embedding <=> CAST(:query AS vector)) AS similarity,
               t.date, t.amount, t.merchant, t.type, c.name AS category_name, t.notes
        FROM transaction_embeddings e
        JOIN transactions t ON t.id = e.transaction_id
        LEFT JOIN categories c ON c.id = t.category_id
        WHERE {" AND ".join(where_clauses)}
        ORDER BY e.embedding <=> CAST(:query AS vector)
        LIMIT :limit
    """
    rows = (await session.execute(text(sql), params)).all()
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
            "notes": r[8],
        }
        for r in rows
    ]


async def search_lexical(
    session: AsyncSession,
    user_id: UUID,
    query: str,
    limit: int = 10,
    *,
    start_date: date | None = None,
    end_date: date | None = None,
    tx_type: str | None = None,
) -> list[dict]:
    """PostgreSQL Full-Text Search (`plainto_tsquery`) + `ILIKE` substring match.
    Zero API cost, never stale, and works when AI/embeddings are off."""
    clean_q = (query or "").strip()
    if not clean_q:
        return []

    tsv_expr = (
        "to_tsvector('simple', coalesce(t.merchant, '') || ' ' "
        "|| coalesce(t.notes, '') || ' ' || coalesce(c.name, ''))"
    )
    match_parts = [f"{tsv_expr} @@ plainto_tsquery('simple', :q)"]
    params: dict = {
        "user_id": str(user_id),
        "q": clean_q,
        "limit": max(1, min(limit, 25)),
    }
    if len(clean_q) >= 3:
        match_parts.extend(
            ["t.merchant ILIKE :like_q", "t.notes ILIKE :like_q", "c.name ILIKE :like_q"]
        )
        params["like_q"] = f"%{clean_q}%"
    where_clauses = [
        "t.user_id = CAST(:user_id AS uuid)",
        f"({' OR '.join(match_parts)})",
    ]
    if start_date:
        where_clauses.append("t.date >= :start_dt")
        params["start_dt"] = datetime(start_date.year, start_date.month, start_date.day)
    if end_date:
        where_clauses.append("t.date < :end_excl")
        params["end_excl"] = datetime(end_date.year, end_date.month, end_date.day) + timedelta(days=1)
    if tx_type and tx_type in ("income", "expense", "transfer"):
        where_clauses.append("t.type = :tx_type")
        params["tx_type"] = tx_type

    sql = f"""
        SELECT t.id, t.date, t.amount, t.merchant, t.type, c.name AS category_name, t.notes,
               ts_rank_cd({tsv_expr}, plainto_tsquery('simple', :q)) AS rank
        FROM transactions t
        LEFT JOIN categories c ON c.id = t.category_id
        WHERE {" AND ".join(where_clauses)}
        ORDER BY rank DESC, t.date DESC
        LIMIT :limit
    """
    rows = (await session.execute(text(sql), params)).all()
    return [
        {
            "transactionId": str(r[0]),
            "date": r[1].date().isoformat() if r[1] else None,
            "amount": r[2],
            "merchant": r[3],
            "type": r[4],
            "categoryName": r[5],
            "notes": r[6],
            "lexicalScore": round(float(r[7] or 0.0), 4),
        }
        for r in rows
    ]


async def hybrid_search_transactions(
    session: AsyncSession,
    user_id: UUID,
    query: str,
    *,
    limit: int = 8,
    start_date: date | None = None,
    end_date: date | None = None,
    tx_type: str | None = None,
    privacy_ctx: UserAiPrivacyContext | None = None,
) -> list[dict]:
    """Hybrid FTS + pgvector search fused with Reciprocal Rank Fusion (RRF)."""
    ctx = privacy_ctx or await get_user_ai_context(session, user_id)
    lexical_hits = await search_lexical(
        session,
        user_id,
        query,
        limit=limit * 2,
        start_date=start_date,
        end_date=end_date,
        tx_type=tx_type,
    )

    vector_hits: list[dict] = []
    if client.is_ai_allowed(ctx) and query.strip():
        try:
            redacted_q = redact_sensitive_text(query) if ctx.redact_pii else query
            with ai_execution_scope(user_id, "embeddings"):
                q_vec = (await client.embed_texts([redacted_q]))[0]
            vector_hits = await search_similar(
                session,
                user_id,
                q_vec,
                limit=limit * 2,
                start_date=start_date,
                end_date=end_date,
                tx_type=tx_type,
            )
        except (AIUnavailableError, AIResponseError):
            vector_hits = []

    by_id: dict[str, dict] = {}
    scores: dict[str, float] = {}

    for rank, item in enumerate(lexical_hits):
        tid = item["transactionId"]
        by_id[tid] = item
        # Slightly boost exact lexical hits so merchant/keyword searches stay crisp
        scores[tid] = scores.get(tid, 0.0) + 1.15 / (RRF_K + rank + 1)

    for rank, item in enumerate(vector_hits):
        tid = item["transactionId"]
        by_id.setdefault(tid, item)
        scores[tid] = scores.get(tid, 0.0) + 1.0 / (RRF_K + rank + 1)

    ranked_ids = sorted(scores.keys(), key=lambda k: scores[k], reverse=True)[:limit]
    return [{**by_id[tid], "rrfScore": round(scores[tid], 5)} for tid in ranked_ids]


def grounding_json(data: dict) -> str:
    return json.dumps(data, ensure_ascii=False, default=str)
