import postgres from 'postgres';
import fs from 'fs';
import path from 'path';
import * as dotenv from 'dotenv';

dotenv.config({ path: '.env.local' });

if (!process.env.DATABASE_URL) {
  console.error("DATABASE_URL is missing");
  process.exit(1);
}

const sql = postgres(process.env.DATABASE_URL);

// Errors that mean "this migration was already applied" when re-running an
// existing database. Anything else aborts the file and the run.
function isAlreadyAppliedError(message: string): boolean {
  return (
    message.includes('already exists') ||
    message.includes('multiple primary keys')
  );
}

async function run() {
  const migrationsDir = path.join(process.cwd(), 'supabase', 'migrations');
  const files = fs.readdirSync(migrationsDir).filter(f => f.endsWith('.sql')).sort();

  await sql`CREATE TABLE IF NOT EXISTS _migrations (
    name text PRIMARY KEY,
    applied_at timestamptz NOT NULL DEFAULT now()
  )`;

  const appliedRows = await sql<{ name: string }[]>`SELECT name FROM _migrations`;
  const applied = new Set(appliedRows.map((row) => row.name));

  for (const file of files) {
    if (applied.has(file)) {
      console.log(`Skipping (already applied): ${file}`);
      continue;
    }

    console.log(`Running migration: ${file}`);
    const query = fs.readFileSync(path.join(migrationsDir, file), 'utf8');
    const statements = query
      .split('--> statement-breakpoint')
      .map((statement) => statement.trim())
      .filter(Boolean);

    await sql.begin(async (tx) => {
      for (const statement of statements) {
        try {
          await tx.savepoint(async (sp) => {
            await sp.unsafe(statement);
          });
        } catch (error: any) {
          if (!isAlreadyAppliedError(error.message)) {
            throw error;
          }
        }
      }
      await tx`INSERT INTO _migrations (name) VALUES (${file})`;
    });
  }

  console.log("Migrations applied successfully.");
}

run()
  .catch((error) => {
    console.error("Migration failed:", error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await sql.end();
  });
