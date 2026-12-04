#!/usr/bin/env node
/**
 * Backfill: give every allowlisted member an auth user, and link it.
 *
 * WHY
 *   Supabase runs with `disable_signup: true`, so an auth user can only be made
 *   by the service-role admin API. Until 2026-12-04 one was only made as a side
 *   effect of SENDING a magic link, so members invited without a successful send
 *   have no auth user — and Supabase refuses their "Continue with Google"
 *   outright, before the app's allowlist check ever runs.
 *
 * WHAT IT DOES, per member row with no auth user:
 *   1. auth.admin.createUser({ email, email_confirm: true })  — SENDS NO EMAIL.
 *      This is not inviteUserByEmail. Nobody is contacted by this script.
 *   2. members.update({ auth_uid }) for that row.
 *
 * WHAT IT DELIBERATELY DOES NOT DO:
 *   - It does NOT set status='active'. Status means "has signed in"; these
 *     people have not. Flipping it would wrongly report 13 members as active.
 *   - It does NOT create, delete or modify any members row.
 *   - It does NOT touch a member who already has an auth user.
 *   - It grants no access: `lib/auth.ts` gates on the members row (by email),
 *     not on auth_uid. Access was already granted by being on the list.
 *
 * SAFETY
 *   - Dry run unless `--apply` is passed.
 *   - Refuses to run against `public` unless `--schema public` is explicit.
 *   - Refuses any address that is not well-formed, rather than let the admin
 *     API decide.
 *   - Prints NO email addresses — member ids and a sha256 fingerprint only.
 *   - Writes a JSON ledger of every auth user it creates, which is what the
 *     rollback consumes.
 *
 * ROLLBACK
 *   node scripts/backfill-auth-users.mjs --rollback <ledger.json> --apply
 *   Deletes exactly the auth user ids this script created (and no others),
 *   and nulls auth_uid back on exactly the member rows it set.
 *
 * USAGE
 *   node scripts/backfill-auth-users.mjs --schema dev                 # dry run
 *   node scripts/backfill-auth-users.mjs --schema dev --apply
 *   node scripts/backfill-auth-users.mjs --schema public              # dry run
 *   node scripts/backfill-auth-users.mjs --schema public --apply
 *
 * Needs NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY in the env
 * (.env.local is read automatically).
 */
import { createClient } from '@supabase/supabase-js';
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';

const EMAIL_RE = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;
const argv = process.argv.slice(2);
const has = (f) => argv.includes(f);
const val = (f, d) => (argv.indexOf(f) >= 0 ? argv[argv.indexOf(f) + 1] : d);

const APPLY = has('--apply');
const SCHEMA = val('--schema', 'dev');
const ROLLBACK = val('--rollback', null);

const fp = (e) => createHash('sha256').update(e.toLowerCase()).digest('hex').slice(0, 12);

// .env.local, without pulling in a dependency.
try {
  for (const line of readFileSync('.env.local', 'utf8').split('\n')) {
    const m = line.match(/^\s*([A-Z_][A-Z0-9_]*)\s*=\s*(.*)$/);
    if (m && !process.env[m[1]]) process.env[m[1]] = m[2].trim().replace(/^["']|["']$/g, '');
  }
} catch {
  /* env may already be exported */
}

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!url || !key) {
  console.error('Missing NEXT_PUBLIC_SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY');
  process.exit(1);
}

const admin = createClient(url, key, {
  auth: { persistSession: false, autoRefreshToken: false },
});
const db = createClient(url, key, {
  auth: { persistSession: false, autoRefreshToken: false },
  db: { schema: SCHEMA },
});

/** Every auth user, keyed by lowercased email. */
async function allAuthUsersByEmail() {
  const byEmail = new Map();
  for (let page = 1; page <= 50; page++) {
    const { data, error } = await admin.auth.admin.listUsers({ page, perPage: 200 });
    if (error) throw new Error(`listUsers: ${error.message}`);
    for (const u of data.users) {
      if (u.email) byEmail.set(u.email.toLowerCase(), u.id);
    }
    if (data.users.length < 200) break;
  }
  return byEmail;
}

async function rollback() {
  const ledger = JSON.parse(readFileSync(ROLLBACK, 'utf8'));
  console.log(`Rollback from ${ROLLBACK}`);
  console.log(`  schema        : ${ledger.schema}`);
  console.log(`  created users : ${ledger.created.length}`);
  console.log(`  mode          : ${APPLY ? 'APPLY' : 'DRY RUN'}\n`);

  for (const row of ledger.created) {
    console.log(`  member ${row.member_id}  auth_user ${row.auth_user_id}  fp=${row.email_fp}`);
    if (!APPLY) continue;

    const { error: upErr } = await db
      .from('members')
      .update({ auth_uid: null })
      .eq('id', row.member_id)
      .eq('auth_uid', row.auth_user_id); // only if still OURS
    if (upErr) console.error(`    unlink FAILED: ${upErr.message}`);

    const { error: delErr } = await admin.auth.admin.deleteUser(row.auth_user_id);
    if (delErr) console.error(`    delete FAILED: ${delErr.message}`);
    else console.log('    deleted + unlinked');
  }
  console.log(APPLY ? '\nRollback complete.' : '\nDry run — nothing changed.');
}

async function main() {
  if (ROLLBACK) return rollback();

  if (SCHEMA === 'public' && !has('--schema')) {
    console.error('Refusing to touch public implicitly. Pass --schema public.');
    process.exit(1);
  }

  const { data: members, error } = await db
    .from('members')
    .select('id, email, role, status, auth_uid')
    .order('id');
  if (error) throw new Error(`read members: ${error.message}`);

  const byEmail = await allAuthUsersByEmail();

  const targets = [];
  const skipped = [];
  for (const m of members) {
    const email = String(m.email ?? '').trim().toLowerCase();
    if (byEmail.has(email)) continue; // already has an auth user
    if (!EMAIL_RE.test(email)) {
      skipped.push({ member_id: m.id, reason: 'not a well-formed email address' });
      continue;
    }
    targets.push({ member_id: m.id, email, email_fp: fp(email), status: m.status });
  }

  console.log(`Schema          : ${SCHEMA}`);
  console.log(`Mode            : ${APPLY ? 'APPLY' : 'DRY RUN'}`);
  console.log(`Members         : ${members.length}`);
  console.log(`Already have one: ${members.length - targets.length - skipped.length}`);
  console.log(`To create       : ${targets.length}`);
  console.log(`Skipped         : ${skipped.length}\n`);

  for (const s of skipped) console.log(`  SKIP  ${s.member_id}  ${s.reason}`);
  if (skipped.length) console.log('');

  const ledger = { schema: SCHEMA, created: [] };

  for (const t of targets) {
    if (!APPLY) {
      console.log(`  WOULD CREATE  member ${t.member_id}  fp=${t.email_fp}  status=${t.status}`);
      continue;
    }
    const { data, error: cErr } = await admin.auth.admin.createUser({
      email: t.email,
      email_confirm: true,
    });
    if (cErr || !data?.user?.id) {
      console.error(`  FAILED  member ${t.member_id}  fp=${t.email_fp}  ${cErr?.message ?? 'no id'}`);
      continue;
    }
    const authUid = data.user.id;
    const { error: uErr } = await db
      .from('members')
      .update({ auth_uid: authUid })
      .eq('id', t.member_id);
    if (uErr) {
      console.error(`  LINK FAILED  member ${t.member_id}  auth_user ${authUid}  ${uErr.message}`);
    }
    ledger.created.push({ member_id: t.member_id, auth_user_id: authUid, email_fp: t.email_fp });
    console.log(`  CREATED  member ${t.member_id}  auth_user ${authUid}  fp=${t.email_fp}`);
  }

  if (APPLY && ledger.created.length) {
    const path = val('--ledger', `backfill-ledger-${SCHEMA}.json`);
    writeFileSync(path, JSON.stringify(ledger, null, 1));
    console.log(`\nLedger written: ${path}  (rollback input)`);
  }
  console.log(APPLY ? '\nDone.' : '\nDry run — nothing changed.');
}

main().catch((e) => {
  console.error(e.message);
  process.exit(1);
});
