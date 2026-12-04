import 'server-only';
import { createClient } from '@supabase/supabase-js';
import { getServiceClient } from '@/lib/supabase/server';

const SITE = process.env.NEXT_PUBLIC_SITE_URL ?? 'http://localhost:3000';

/**
 * Ensure a confirmed auth user exists for `email`, and return its id.
 *
 * Public sign-ups are disabled on this instance (`disable_signup: true`), so an
 * auth user can only ever be made here, with the service-role admin API. That
 * is also why this matters beyond the magic link: with no auth user, Supabase
 * refuses "Continue with Google" outright — the person never reaches our
 * allowlist check, they just get turned away (see app/auth/callback/route.ts).
 *
 * `createUser` with `email_confirm: true` SENDS NOTHING. It is not
 * `inviteUserByEmail`; nobody is emailed by this function.
 *
 * Idempotent: an address that already has a user returns that user's id.
 *
 * Callers MUST gate on the members allowlist before calling this.
 */
export async function ensureAuthUser(email: string): Promise<string> {
  const svc = getServiceClient();

  const { data, error } = await svc.auth.admin.createUser({
    email,
    email_confirm: true,
  });
  if (!error && data?.user?.id) return data.user.id;

  if (error && !/already.*(registered|exists)/i.test(error.message)) {
    throw new Error(`ensureAuthUser(createUser): ${error.message}`);
  }

  // Already registered: find the id so the caller can link the members row.
  // listUsers is the only admin lookup-by-email available, so page through it.
  for (let page = 1; page <= 20; page++) {
    const { data: list, error: listErr } = await svc.auth.admin.listUsers({
      page,
      perPage: 200,
    });
    if (listErr) throw new Error(`ensureAuthUser(listUsers): ${listErr.message}`);
    const hit = list.users.find(
      (u) => (u.email ?? '').toLowerCase() === email.toLowerCase(),
    );
    if (hit) return hit.id;
    if (list.users.length < 200) break;
  }
  throw new Error('ensureAuthUser: user reported as existing but not found');
}

/**
 * Ensure a confirmed auth user exists for `email` and send them a magic link.
 * The Magic Link email template points at /auth/callback with a token_hash,
 * which the callback verifies to establish the session.
 *
 * Callers MUST gate on the members allowlist before calling this.
 */
export async function sendMagicLink(email: string): Promise<void> {
  await ensureAuthUser(email);

  const anon = createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    { auth: { persistSession: false, autoRefreshToken: false } },
  );
  const { error } = await anon.auth.signInWithOtp({
    email,
    options: { shouldCreateUser: false, emailRedirectTo: `${SITE}/auth/confirm` },
  });
  if (error) throw new Error(`sendMagicLink(otp): ${error.message}`);
}
