import asyncio
import os
from pathlib import Path
from sqlalchemy import text
from app.core.database import engine

def is_ignorable_error(err_str: str) -> bool:
    err = err_str.lower()
    return any(phrase in err for phrase in [
        "already exists",
        "duplicate",
        "multiple primary keys",
    ])

async def run():
    migrations_dir = Path(__file__).resolve().parents[2] / "supabase" / "migrations"
    files = sorted([f for f in os.listdir(migrations_dir) if f.endswith(".sql")])

    async with engine.connect() as conn:
        raw = await conn.get_raw_connection()
        pg_conn = raw.driver_connection

        # Ensure _migrations table exists
        await pg_conn.execute("""
            CREATE TABLE IF NOT EXISTS public._migrations (
                name text PRIMARY KEY,
                applied_at timestamptz NOT NULL DEFAULT now()
            );
        """)

        res = await pg_conn.fetch("SELECT name FROM public._migrations;")
        applied = set(r["name"] for r in res)

        for f in files:
            if f in applied:
                print(f"Skipping (already applied): {f}")
                continue

            print(f"Applying migration: {f}")
            sql_content = (migrations_dir / f).read_text(encoding="utf-8")

            # Check if there are statement-breakpoints
            statements = [s.strip() for s in sql_content.split("--> statement-breakpoint") if s.strip()]
            if not statements:
                statements = [sql_content]

            for stmt in statements:
                try:
                    await pg_conn.execute(stmt)
                except Exception as e:
                    if is_ignorable_error(str(e)):
                        print(f"  Notice (ignorable): {e}")
                    else:
                        print(f"  Error on statement: {stmt[:100]}...")
                        print(f"  Exception: {e}")
                        raise e

            await pg_conn.execute("INSERT INTO public._migrations (name) VALUES ($1) ON CONFLICT DO NOTHING;", f)
            print(f"Successfully applied: {f}")

    print("All migrations finished!")

if __name__ == "__main__":
    asyncio.run(run())
