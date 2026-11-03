const postgres = require('postgres');
const fs = require('fs');
require('dotenv').config({ path: '.env.local' });

async function main() {
  const sql = postgres(process.env.DATABASE_URL);
  try {
    const migration = fs.readFileSync('supabase/migrations/0007_material_sphinx.sql', 'utf8');
    const statements = migration.split('--> statement-breakpoint').map(s => s.trim()).filter(s => s);
    
    for (const stmt of statements) {
      console.log('Executing:', stmt);
      await sql.unsafe(stmt);
    }
    console.log('Migration applied successfully.');
  } catch (err) {
    console.error('Error applying migration:', err);
  } finally {
    await sql.end();
  }
}
main();
