"""SQLAlchemy models for AI Finance & Expense Intelligence tables.

Created by supabase/migrations/0015_ai_intelligence.sql. Every table carries
user_id and stays RLS'd (defense in depth — rules.md §5.4).
"""

from datetime import date, datetime
from uuid import UUID

from sqlalchemy import (
    BigInteger,
    Boolean,
    Date,
    DateTime,
    Double,
    ForeignKey,
    Index,
    Text,
    UniqueConstraint,
)
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.dialects.postgresql import UUID as PGUUID
from sqlalchemy.orm import Mapped, mapped_column

from app.core.database import Base


class AiCategoryCorrection(Base):
    """Feature 2 feedback loop: merchant → the category the user actually chose."""

    __tablename__ = "ai_category_corrections"

    id: Mapped[UUID] = mapped_column(
        PGUUID(as_uuid=True), primary_key=True, server_default="gen_random_uuid()"
    )
    user_id: Mapped[UUID] = mapped_column(
        PGUUID(as_uuid=True), ForeignKey("profiles.id", ondelete="CASCADE"), nullable=False
    )
    merchant: Mapped[str] = mapped_column(Text, nullable=False)  # normalized (lower, trimmed)
    category_id: Mapped[UUID] = mapped_column(
        PGUUID(as_uuid=True), ForeignKey("categories.id", ondelete="CASCADE"), nullable=False
    )
    created_at: Mapped[datetime] = mapped_column(
        DateTime, nullable=False, server_default="now()"
    )

    __table_args__ = (
        UniqueConstraint("user_id", "merchant", name="ai_category_corrections_user_merchant_key"),
        Index("ai_category_corrections_user_id_idx", "user_id"),
    )


class AiAnomaly(Base):
    """Feature 3: persisted, dismissable anomaly flags."""

    __tablename__ = "ai_anomalies"

    id: Mapped[UUID] = mapped_column(
        PGUUID(as_uuid=True), primary_key=True, server_default="gen_random_uuid()"
    )
    user_id: Mapped[UUID] = mapped_column(
        PGUUID(as_uuid=True), ForeignKey("profiles.id", ondelete="CASCADE"), nullable=False
    )
    transaction_id: Mapped[UUID] = mapped_column(
        PGUUID(as_uuid=True), ForeignKey("transactions.id", ondelete="CASCADE"), nullable=False
    )
    category_id: Mapped[UUID | None] = mapped_column(
        PGUUID(as_uuid=True), ForeignKey("categories.id", ondelete="SET NULL")
    )
    anomaly_type: Mapped[str] = mapped_column(Text, nullable=False)
    severity: Mapped[str] = mapped_column(Text, nullable=False, default="medium")
    amount: Mapped[int] = mapped_column(BigInteger, nullable=False)  # signed minor units
    baseline_amount: Mapped[int | None] = mapped_column(BigInteger)  # historical mean
    z_score: Mapped[float | None] = mapped_column(Double)
    explanation: Mapped[str] = mapped_column(Text, nullable=False)
    is_dismissed: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    created_at: Mapped[datetime] = mapped_column(
        DateTime, nullable=False, server_default="now()"
    )

    __table_args__ = (
        Index("ai_anomalies_user_id_idx", "user_id"),
        UniqueConstraint(
            "user_id", "transaction_id", "anomaly_type", name="ai_anomalies_user_txn_type_key"
        ),
    )


class AiReport(Base):
    """Feature 5: persisted generated reports (view/export without re-paying LLM cost)."""

    __tablename__ = "ai_reports"

    id: Mapped[UUID] = mapped_column(
        PGUUID(as_uuid=True), primary_key=True, server_default="gen_random_uuid()"
    )
    user_id: Mapped[UUID] = mapped_column(
        PGUUID(as_uuid=True), ForeignKey("profiles.id", ondelete="CASCADE"), nullable=False
    )
    title: Mapped[str] = mapped_column(Text, nullable=False)
    period_type: Mapped[str] = mapped_column(Text, nullable=False)  # monthly|quarterly|custom
    period_start: Mapped[date] = mapped_column(Date, nullable=False)
    period_end: Mapped[date] = mapped_column(Date, nullable=False)
    metrics: Mapped[dict] = mapped_column(JSONB, nullable=False)
    content: Mapped[str] = mapped_column(Text, nullable=False)  # markdown body
    model: Mapped[str | None] = mapped_column(Text)
    created_at: Mapped[datetime] = mapped_column(
        DateTime, nullable=False, server_default="now()"
    )

    __table_args__ = (Index("ai_reports_user_id_idx", "user_id"),)


class TransactionEmbedding(Base):
    """Feature 6: semantic index over transactions (pgvector).

    The `embedding vector(1536)` column is intentionally NOT mapped here:
    vector writes/searches go through raw SQL with explicit `::vector` casts
    (see app/ai/rag.py) because asyncpg needs the pgvector type registered for
    parameterized ORM access. Only the metadata columns are mapped."""

    __tablename__ = "transaction_embeddings"

    id: Mapped[UUID] = mapped_column(
        PGUUID(as_uuid=True), primary_key=True, server_default="gen_random_uuid()"
    )
    user_id: Mapped[UUID] = mapped_column(
        PGUUID(as_uuid=True), ForeignKey("profiles.id", ondelete="CASCADE"), nullable=False
    )
    transaction_id: Mapped[UUID] = mapped_column(
        PGUUID(as_uuid=True),
        ForeignKey("transactions.id", ondelete="CASCADE"),
        nullable=False,
        unique=True,
    )
    content_text: Mapped[str] = mapped_column(Text, nullable=False)
    model: Mapped[str] = mapped_column(Text, nullable=False)
    updated_at: Mapped[datetime] = mapped_column(
        DateTime, nullable=False, server_default="now()"
    )

    __table_args__ = (Index("transaction_embeddings_user_id_idx", "user_id"),)


class AiChatSession(Base):
    """Feature 6: one financial-assistant conversation per user."""

    __tablename__ = "ai_chat_sessions"

    id: Mapped[UUID] = mapped_column(
        PGUUID(as_uuid=True), primary_key=True, server_default="gen_random_uuid()"
    )
    user_id: Mapped[UUID] = mapped_column(
        PGUUID(as_uuid=True), ForeignKey("profiles.id", ondelete="CASCADE"), nullable=False
    )
    title: Mapped[str] = mapped_column(Text, nullable=False, default="New chat")
    created_at: Mapped[datetime] = mapped_column(
        DateTime, nullable=False, server_default="now()"
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime, nullable=False, server_default="now()"
    )

    __table_args__ = (Index("ai_chat_sessions_user_id_idx", "user_id"),)


class AiChatMessage(Base):
    """Feature 6: persisted turns. `grounding` keeps the exact deterministic
    evidence (SQL aggregates + vector hits) behind each assistant answer."""

    __tablename__ = "ai_chat_messages"

    id: Mapped[UUID] = mapped_column(
        PGUUID(as_uuid=True), primary_key=True, server_default="gen_random_uuid()"
    )
    session_id: Mapped[UUID] = mapped_column(
        PGUUID(as_uuid=True),
        ForeignKey("ai_chat_sessions.id", ondelete="CASCADE"),
        nullable=False,
    )
    user_id: Mapped[UUID] = mapped_column(
        PGUUID(as_uuid=True), ForeignKey("profiles.id", ondelete="CASCADE"), nullable=False
    )
    role: Mapped[str] = mapped_column(Text, nullable=False)  # user | assistant
    content: Mapped[str] = mapped_column(Text, nullable=False)
    grounding: Mapped[dict | None] = mapped_column(JSONB)
    created_at: Mapped[datetime] = mapped_column(
        DateTime, nullable=False, server_default="now()"
    )

    __table_args__ = (Index("ai_chat_messages_session_id_idx", "session_id"),)
