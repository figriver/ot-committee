import 'server-only';
import { createClient } from '@supabase/supabase-js';
import { getServiceClient, getDbSchema } from '@/lib/supabase/server';
import type { Member } from '@/lib/types';

/** Schemas that hold a members allowlist (migration 0011). */
const ALLOWLIST_SCHEMAS = ['public', 'dev'] as const;

/** How fresh an auth user must be to count as "created by this sign-in". */
const JUST_CREATED_MS = 60_000;

function schemaClient(schema: string) {
  return createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!,
    {
      auth: { persistSession: false, autoRefreshToken: false },
      db: { schema },
    },
  );
}

/**
 * The members row for `email` in the schema this deployment serves, or null.
 * Same lookup the magic-link path uses (`app/login/actions.ts`, `lib/auth.ts`):
 * service-role client, `ilike` for a case-insensitive exact match.
 */
export async function findAllowlistedMember(
  email: string,
): Promise<Member | null> {
  const { data, error } = await getServiceClient()
    .from('members')
    .select('id, email, role, status, auth_uid')
    .ilike('email', email)
    .maybeSingle();
  if (error) throw new Error(`findAllowlistedMember: ${error.message}`);
  return (data as Member) ?? null;
}

/**
 * Is this email on the allowlist of ANY schema (public OR dev)?
 *
 * This exists for one reason: `auth.users` is SHARED by both schemas, but the
 * app only ever reads the one `DB_SCHEMA` names. 27 of the 29 production
 * members have no `dev.members` row, so on a dev run a real member looks
 * uninvited — and deleting "their" auth user would destroy the production
 * account that `public.members.auth_uid` points at. Nothing is deleted unless
 * the address is a stranger to both lists.
 */
export async function emailOnAnyAllowlist(email: string): Promise<boolean> {
  for (const schema of ALLOWLIST_SCHEMAS) {
    const { data, error } = await schemaClient(schema)
      .from('members')
      .select('id')
      .ilike('email', email)
      .maybeSingle();
    // A schema that errors (missing/not exposed) must not license a delete.
    if (error) throw new Error(`emailOnAnyAllowlist(${schema}): ${error.message}`);
    if (data) return true;
  }
  return false;
}

export type OrphanOutcome =
  | 'deleted'
  | 'kept_existing_account'
  | 'kept_on_other_allowlist'
  | 'kept_not_fresh'
  | 'delete_failed';

/**
 * Remove the auth user an uninvited Google sign-in just created — and ONLY
 * that. Every guard below has to pass:
 *
 *   1. exactly one identity, and it is `google` (an account that can also sign
 *      in by email/magic link predates this attempt — never ours to delete);
 *   2. created within the last 60s (it was made by this exchange);
 *   3. the email is on no allowlist in either schema (see emailOnAnyAllowlist).
 *
 * Anything else is left alone: the session is already signed out and
 * `requireMember()` grants nothing without a members row, so keeping a
 * stranger's row is untidy, while deleting a real member's row costs them
 * their account.
 */
export async function deleteOrphanAuthUser(
  userId: string,
  email: string,
): Promise<OrphanOutcome> {
  const svc = getServiceClient();

  const { data, error } = await svc.auth.admin.getUserById(userId);
  if (error || !data?.user) return 'kept_existing_account';
  const user = data.user;

  const providers = (user.identities ?? []).map((i) => i.provider);
  if (providers.length !== 1 || providers[0] !== 'google') {
    return 'kept_existing_account';
  }

  const createdAt = Date.parse(user.created_at ?? '');
  if (!Number.isFinite(createdAt) || Date.now() - createdAt > JUST_CREATED_MS) {
    return 'kept_not_fresh';
  }

  if (await emailOnAnyAllowlist(email)) return 'kept_on_other_allowlist';

  const { error: delErr } = await svc.auth.admin.deleteUser(userId);
  return delErr ? 'delete_failed' : 'deleted';
}

/** For the run report / server logs: which schema's allowlist was consulted. */
export function activeAllowlistSchema(): string {
  return getDbSchema();
}
