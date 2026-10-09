const postgres = require('postgres');
require('dotenv').config({ path: '.env.local' });

async function main() {
  const sql = postgres(process.env.DATABASE_URL);
  try {
    await sql.unsafe(`
      CREATE TABLE IF NOT EXISTS "dashboard_layouts" (
        "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        "user_id" uuid NOT NULL REFERENCES "profiles"("id") ON DELETE cascade,
        "layout" text NOT NULL,
        "created_at" timestamp DEFAULT now() NOT NULL,
        "updated_at" timestamp DEFAULT now() NOT NULL,
        CONSTRAINT "dashboard_layouts_user_id_unique" UNIQUE("user_id")
      );
    `);
    console.log('Created dashboard_layouts table.');
  } catch (err) {
    console.error('Error applying migration:', err);
  } finally {
    await sql.end();
  }
}
main();
