import { drizzle } from 'drizzle-orm/postgres-js';
import postgres from 'postgres';
import * as schema from './schema';

declare global {
  var _postgresClient: postgres.Sql | undefined;
}

// For Supabase Transaction Pooler (port 6543), prepare: false is required to avoid statement prep overhead.
// Cache connection client on globalThis during development to prevent opening dozens of connection pools on HMR reloads.
const queryClient =
  globalThis._postgresClient ||
  postgres(process.env.DATABASE_URL!, {
    prepare: false,
    max: 10,
    idle_timeout: 20,
    connect_timeout: 10,
  });

if (process.env.NODE_ENV !== 'production') {
  globalThis._postgresClient = queryClient;
}

export const db = drizzle(queryClient, { schema });
