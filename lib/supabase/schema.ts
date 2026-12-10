/**
 * Which Postgres schema holds the data.
 *
 *   public (default) = PRODUCTION — the real committee record. Never seed or
 *                      test against it.
 *   dev              = DEVELOPMENT — same table structure, throwaway data.
 *                      Seed and truncate freely.
 *
 * One Supabase project, two schemas (migration 0011). Vercel leaves DB_SCHEMA
 * unset, so production gets `public`; .env.local sets DB_SCHEMA=dev so local
 * runs and tests never touch real records. Auth is unaffected — auth.users is
 * shared by both.
 *
 * WHY THIS IS ITS OWN FILE. It used to live in ./server.ts beside the
 * service-role client. Two clients now need it — that one, and the cookie-bound
 * RLS client in ./rls.ts that the feedback kit reads and writes through — and
 * ./rls.ts must be able to answer "which schema" WITHOUT importing the module
 * that holds the service-role key. One line of env-reading, in one place, with
 * nothing else attached to it.
 *
 * Deliberately NOT marked `server-only`: it reads one non-secret env var and is
 * imported by both server clients. The secret lives in ./server.ts, which is.
 */
export function getDbSchema(): string {
  return process.env.DB_SCHEMA?.trim() || 'public';
}
