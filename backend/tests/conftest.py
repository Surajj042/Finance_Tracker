"""Shared pytest configuration."""

import os

# Dummy DB URL for import-time engine creation (connections are lazy; tests
# never hit Postgres). Keeps the scaffold testable without a running database.
os.environ.setdefault("DATABASE_URL", "postgresql+asyncpg://postgres:postgres@localhost:5432/postgres")
os.environ.setdefault("SUPABASE_URL", "https://test.supabase.co")
os.environ.setdefault("SUPABASE_JWT_SECRET", "test-secret-do-not-use-in-prod")
