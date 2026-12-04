import { createServerClient, type CookieOptions } from '@supabase/ssr';
import { NextResponse, type NextRequest } from 'next/server';
import { getServiceClient } from '@/lib/supabase/server';
import {
  activeAllowlistSchema,
  deleteOrphanAuthUser,
  findAllowlistedMember,
} from '@/lib/oauth-allowlist';

/**
 * OAuth return leg (currently only Google; the magic link does NOT come here —
 * it lands on /auth/confirm and verifies via POST /auth/verify).
 *
 * Exchanges the PKCE code for a session, then enforces the SAME invite-only
 * allowlist the magic link enforces: a row in `members`, matched
 * case-insensitively, read with the service-role client.
 *
 * An uninvited email is signed straight back out, its brand-new auth user is
 * removed when it is safe to do so (see lib/oauth-allowlist.ts), and it is told
 * plainly that it has not been invited. No members row is ever created here —
 * being invited is something an admin does in Settings > Members.
 *
 * Note the deliberate difference from the magic-link path: /login neutralises
 * its reply so it never reveals who is on the list. Here the person has already
 * proven they own the Google account, so a vague answer would only strand them.
 *
 * Excluded from middleware (its matcher skips `auth/`), so this handler owns its
 * own cookies and redirects.
 */
export async function GET(request: NextRequest) {
  const { origin, searchParams } = request.nextUrl;

  const code = searchParams.get('code');
  const providerError = searchParams.get('error');

  const bounce = (error: string) =>
    NextResponse.redirect(`${origin}/login?error=${error}`);

  // Google itself refused or the person hit "cancel" on the consent screen.
  if (providerError) return bounce('google_failed');
  if (!code) return bounce('google_failed');

  // Cookies the auth client wants to set, applied to whichever response wins.
  // Order is preserved, so a later sign-out overrides the session it replaces.
  const pending: { name: string; value: string; options: CookieOptions }[] = [];
  const apply = (response: NextResponse) => {
    pending.forEach(({ name, value, options }) =>
      response.cookies.set(name, value, options),
    );
    return response;
  };

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(cookiesToSet) {
          cookiesToSet.forEach((cookie) => {
            request.cookies.set(cookie.name, cookie.value);
            pending.push(cookie as (typeof pending)[number]);
          });
        },
      },
    },
  );

  const { data, error } = await supabase.auth.exchangeCodeForSession(code);
  if (error || !data.user?.email) return bounce('google_failed');

  const user = data.user;
  const email = (user.email ?? '').toLowerCase();

  /**
   * Reject and clean up. `signOut` queues the cookie removals; the explicit
   * sweep afterwards is belt-and-braces, so no `sb-*` cookie can outlive a
   * refusal even if the client's removal shape ever changes.
   */
  const refuse = async (reason: string) => {
    await supabase.auth.signOut();
    const response = apply(bounce(reason));
    for (const cookie of request.cookies.getAll()) {
      if (cookie.name.startsWith('sb-')) response.cookies.delete(cookie.name);
    }
    return response;
  };

  // Google hands us a verified address for a real account; refuse anything else
  // rather than let an unverified address claim an allowlisted one.
  if (user.user_metadata?.email_verified === false) {
    await refuseAndLog(email, user.id, 'unverified');
    return refuse('not_invited');
  }

  const member = await findAllowlistedMember(email);

  if (!member) {
    await refuseAndLog(email, user.id, 'uninvited');
    return refuse('not_invited');
  }

  // Invited: same bookkeeping the magic-link verify does. The auth user already
  // existed (the invite created it), so Google links a second identity to it
  // and `user.id` is unchanged — no duplicate account, no new members row.
  await getServiceClient()
    .from('members')
    .update({ auth_uid: user.id, status: 'active' })
    .ilike('email', email);

  return apply(NextResponse.redirect(`${origin}/board`));
}

/**
 * Log the refusal and clean up after it.
 *
 * The cleanup must never decide the outcome: if the allowlist lookup or the
 * delete throws (a schema the API can't reach, the Auth admin API down), the
 * caller still signs the person out and still shows them the message. A 500
 * here would leave them holding a session instead — harmless against
 * `requireMember()`, but not what this route promises.
 */
async function refuseAndLog(email: string, userId: string, reason: string) {
  let outcome: string;
  try {
    outcome = await deleteOrphanAuthUser(userId, email);
  } catch (err) {
    outcome = `cleanup_failed: ${err instanceof Error ? err.message : String(err)}`;
  }
  console.info(
    `[auth/callback] refused google sign-in (${reason}, schema=${activeAllowlistSchema()}, auth_user=${outcome})`,
  );
}
