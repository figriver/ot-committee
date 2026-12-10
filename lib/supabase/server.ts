import 'server-only';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { getDbSchema } from './schema';

/**
 * Service-role Supabase client. SERVER ONLY.
 *
 * Slice 1a has no auth and RLS allows only the `authenticated` role, so every
 * database read/write runs here with the service-role key (which bypasses RLS).
 * The anon client is never used for member-spanning reads.
 */
// The schema generic defaults to the literal "public"; DB_SCHEMA makes it a
// runtime value, so widen it (see getDbSchema below).
type AnySchemaClient = SupabaseClient<any, any, any>;

let cached: AnySchemaClient | null = null;

/**
 * Which Postgres schema holds the data. Moved to ./schema.ts so the
 * cookie-bound RLS client (./rls.ts) can read it without importing this module
 * and the service-role key with it. Re-exported here so this file's API is
 * unchanged.
 */
export { getDbSchema } from './schema';

export function getServiceClient(): AnySchemaClient {
  if (cached) return cached;

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;

  if (!url || !key) {
    throw new Error(
      'Missing Supabase env vars. Set NEXT_PUBLIC_SUPABASE_URL and ' +
        'SUPABASE_SERVICE_ROLE_KEY (see .env.local.example).',
    );
  }

  cached = createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
    db: { schema: getDbSchema() },
  });
  return cached;
}
