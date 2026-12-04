'use client';

import { createBrowserClient } from '@supabase/ssr';

/**
 * Cookie-bound Supabase client for the BROWSER (anon key). Used only to start an
 * OAuth sign-in (`signInWithOAuth`) from the login page.
 *
 * It must be `createBrowserClient` from @supabase/ssr, not plain supabase-js:
 * the ssr client stores the PKCE code verifier in a COOKIE, which is what lets
 * the server route handler at /auth/callback exchange the code for a session.
 * A localStorage-based client would leave the verifier unreachable there.
 *
 * Like ./ssr.ts this is auth only — never board data. Data reads/writes run
 * server-side on the service-role client (./server.ts).
 */
export function getBrowserClient() {
  return createBrowserClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
  );
}
