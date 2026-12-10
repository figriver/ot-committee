import 'server-only';
import { createServerClient } from '@supabase/ssr';
import { cookies } from 'next/headers';
import type { SupabaseClient } from '@supabase/supabase-js';
import { getDbSchema } from './schema';

/**
 * Cookie-bound Supabase client that runs AS THE SIGNED-IN MEMBER, pinned to
 * DB_SCHEMA. Server only. Used by the feedback kit (app/_feedback) and by
 * nothing else — for now.
 *
 * ---------------------------------------------------------------------------
 * WHY THIS FILE EXISTS, because it looks like it contradicts the two files
 * beside it and it does not.
 *
 * This app has two clients already, and the rule between them is in their own
 * comments: ./server.ts is the service-role client and does all the DATA, and
 * ./ssr.ts is the cookie-bound anon client and does only AUTH. That split is
 * there because every table in migrations 0001-0022 carries one policy —
 * `<table>_authenticated_all ... for all to authenticated using (true)` — so
 * RLS is on but decides nothing. Under it the anon client could read
 * everything, which is no narrower than the service role, and the service role
 * is what the server actions were written against. "The Company OS trap" in
 * ./ssr.ts is about a THIRD case: a policy that is genuinely restrictive, read
 * with the anon client, handing back zero rows.
 *
 * The feedback kit's tables are the first in this app whose policies really
 * decide something: a member reads their own notes, an admin reads all
 * (fig-standards/kit/feedback/sql/*). Two things have to be true at once:
 *
 *   1. RLS has to be the thing that enforces it, not the page. That is the
 *      kit's whole point, and it is the reason its install.sh REFUSES an
 *      answer naming an admin client: a service key walks straight past the
 *      policies, and then the only fence left is a filter somebody can forget.
 *   2. Identity must never be taken from the client.
 *
 * Both hold here. The JWT comes out of the session cookie, server-side, and
 * Postgres derives the member from it (`auth.jwt() ->> 'email'` inside
 * feedback_current_person(), matched case-insensitively against `members` —
 * the same match lib/auth.ts getCurrentMember() does). The browser sends no
 * identity and is never asked for one; it could not usefully lie, because
 * nothing it sends is read as "who I am".
 *
 * So: the service-role client keeps every table that was written against it,
 * and this one is used where a policy has an opinion. Reach for this one when
 * adding a table whose rows are not everybody's business.
 *
 * ---------------------------------------------------------------------------
 * THE SCHEMA, AND WHY IT IS ON THIS CLIENT AND NOT ON ./ssr.ts's.
 *
 * ./ssr.ts creates its client with no `db.schema`, so it talks to `public` —
 * correct there, because it only ever touches `auth`, which is not
 * schema-split. This one carries DB_SCHEMA, so a local run or a done-check
 * reads and writes `dev.feedback_notes` and production reads
 * `public.feedback_notes`. Without it every test note would land in the real
 * committee record, which is the exact failure README.md's two-schema section
 * is about.
 *
 * `dev` has to stay in Supabase -> Settings -> API -> Exposed schemas
 * (`public,graphql_public,dev`) or PostgREST answers PGRST106 for it. It is
 * listed today; it was checked with the anon key on 2026-12-10.
 */
export async function getRlsClient(): Promise<SupabaseClient> {
  const cookieStore = await cookies();

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !anonKey) {
    throw new Error(
      'Missing Supabase env vars. Set NEXT_PUBLIC_SUPABASE_URL and ' +
        'NEXT_PUBLIC_SUPABASE_ANON_KEY (see .env.local.example).',
    );
  }

  return createServerClient(url, anonKey, {
    db: { schema: getDbSchema() },
    cookies: {
      getAll() {
        return cookieStore.getAll();
      },
      setAll(cookiesToSet) {
        // Throws in a Server Component render (cookies are read-only there);
        // the middleware refreshes the session, so it's safe to ignore. Same
        // shape as ./ssr.ts, same reason.
        try {
          cookiesToSet.forEach(({ name, value, options }) =>
            cookieStore.set(name, value, options),
          );
        } catch {
          /* no-op in RSC render */
        }
      },
    },
  }) as unknown as SupabaseClient;
}
