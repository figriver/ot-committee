#!/usr/bin/env node
/**
 * Turn one feedback-kit migration into one file per schema.
 *
 *   node scripts/split-kit-migration.mjs supabase/migrations/0024_feedback_from_inside_the_app.sql
 *
 * writes  …_dev.sql  and  …_public.sql  beside it, and leaves the input alone.
 *
 * ---------------------------------------------------------------------------
 * WHY THIS EXISTS.
 *
 * This repo has two schemas with identical structure — `public` is the real
 * committee record, `dev` is for testing — and README.md's rule is that every
 * migration applies to BOTH. Migrations 0019-0022 manage it by being
 * schema-AGNOSTIC: unqualified table names, run once with `search_path = dev`
 * and once with `search_path = public`.
 *
 * THAT TRICK CANNOT WORK ON THE KIT'S SQL, and the reason is the kit being
 * careful rather than careless. Every function it creates carries
 * `set search_path = ''`, deliberately, so that nothing a policy reads can be
 * shadowed out from under it by whoever happens to be calling. An empty
 * search_path means every name inside those functions MUST be schema-qualified,
 * so there is no spelling of the kit's SQL that resolves to a different schema
 * depending on how it is run. Stripping `set search_path = ''` would make it
 * agnostic and would also throw away the hardening — the wrong trade for a
 * table whose policies are the only thing keeping one member's notes away from
 * another.
 *
 * So: one file per schema, which is the other option README.md allows. The
 * files are generated rather than hand-edited so the two can never drift, and
 * so the next version of the kit can be re-split in one command instead of
 * re-audited by eye.
 *
 * ---------------------------------------------------------------------------
 * WHAT IT REWRITES, AND WHAT IT MUST NOT.
 *
 * Only two things change, and both are enumerated rather than pattern-matched,
 * because a regex over `public` in a SQL file hits things that have nothing to
 * do with schemas:
 *
 *   1. `public.<name>` where <name> is one of the kit's own objects, or
 *      `members`. Everything the kit creates, plus the one existing table it
 *      points a foreign key at.
 *
 *   2. The schema NAME where it appears as a string literal in a catalogue
 *      lookup — `table_schema = 'public'`, `schemaname = 'public'`,
 *      `nspname = 'public'`. The fences at the end of both migrations assert
 *      their own work through these, so a fence left reading 'public' would
 *      either pass by looking at the wrong schema or fail for no reason.
 *
 * LEFT ALONE, every one of them on purpose:
 *
 *   - `revoke all on function … from public, anon` and any `to public`. That
 *     `public` is the PUBLIC ROLE, not a schema. Rewriting it would revoke from
 *     a role called "dev" that does not exist, and the statement would fail.
 *     This is why rule 1 requires the dot and a known name.
 *   - `auth.uid()`, `auth.jwt()` — auth is NOT schema-split. auth.users is
 *     shared by both schemas (README.md), which is what makes one sign-in work
 *     against either.
 *   - `information_schema.*`, `pg_catalog`, `pg_class`, `pg_policies`,
 *     `pg_constraint`, `pg_trigger` — catalogue views, same in every schema.
 *   - `storage.*` — would matter if pictures were on. They are off here
 *     (--no-pictures) precisely because a Storage bucket is NOT schema-split
 *     the way the tables are, so `dev` and `public` would share one.
 *
 * IT REFUSES RATHER THAN GUESSES. Any `public.<something>` the allowlist does
 * not know stops the run and is named. A new version of the kit that adds a
 * table gets a loud failure here instead of a file that silently left one
 * object pointing at production.
 */

import { readFileSync, writeFileSync } from 'node:fs';

// Everything the two kit migrations create, plus the one table they reference.
// Longest first so `feedback_notes` cannot shadow a longer name sharing its
// prefix.
const KIT_OBJECTS = [
  // tables
  'feedback_notes',
  'feedback_fix_proofs',
  'feedback_replies',
  // functions
  'feedback_current_person',
  'feedback_current_org',
  'feedback_is_owner',
  'feedback_person_name',
  'feedback_rate_limit',
  'feedback_reply_rate_limit',
  'feedback_status_v1_words',
  'set_feedback_status',
  // views
  'v_feedback_notes',
  'v_feedback_replies',
  'v_feedback_fix_proofs',
  // this app's own, referenced by the kit's foreign keys and its three answers
  'members',
  // migration 0027's two helpers, which the members policy calls
  'app_current_member_id',
  'app_current_member_is_admin',
].sort((a, b) => b.length - a.length);

const CATALOGUE_KEYS = ['table_schema', 'schemaname', 'nspname'];

const HEADER = (schema, source) => `-- ============================================================================
-- GENERATED FILE — do not edit by hand.
--
--   schema : ${schema}
--   from   : ${source}
--
-- HOW TO REGENERATE, if the kit changes. The un-split source is NOT kept in
-- this repo: a third file saying \`public.\` everywhere, sitting in the
-- migrations folder next to these two, is a file somebody eventually applies.
-- It is reproducible instead:
--
--   bash /home/claude-hal/fig-standards/kit/feedback/install.sh --no-pictures
--     (answers come from ./feedback-kit.json, which IS committed)
--   mv supabase/migrations/<n>_<name>.sql supabase/migrations/${source.split('/').pop()}
--   node scripts/split-kit-migration.mjs supabase/migrations/${source.split('/').pop()}
--   rm supabase/migrations/${source.split('/').pop()}
--
-- This is the feedback kit's migration with every reference to one of its own
-- objects (and to \`members\`) pointed at the \`${schema}\` schema. Its twin for the
-- other schema sits beside it. Both must be applied — README.md: "When adding a
-- future migration, apply it to BOTH schemas."
--
-- APPLY ORDER: \`dev\` first and prove it there; \`public\` only once Fig has
-- looked. Run it in the Supabase SQL editor as-is — it is fully qualified, so
-- it does NOT need search_path set, unlike migrations 0019-0022.
--
-- Why one file per schema rather than one agnostic file: see the long note at
-- the top of scripts/split-kit-migration.mjs. Short version — the kit's
-- functions carry \`set search_path = ''\` on purpose, and an empty search_path
-- means nothing in them can be left unqualified.
-- ============================================================================

`;

function rewrite(sql, schema, source) {
  const unknown = new Set();

  // Rule 1: public.<known object> -> <schema>.<known object>
  let out = sql.replace(/\bpublic\.([A-Za-z_][A-Za-z0-9_]*)/g, (whole, name) => {
    if (KIT_OBJECTS.includes(name)) return `${schema}.${name}`;
    unknown.add(whole);
    return whole;
  });

  // A `public.` that the rule above did not even LOOK at, because what follows
  // the dot is not an identifier — `format('drop policy %I on public.%I', …)`
  // is the real case, and it is the dangerous one: the rewrite silently skips
  // it, so the `dev` file carries dynamic SQL that names PRODUCTION. Caught the
  // first time it was written, in migration 0027, by reading the output rather
  // than trusting the counter. Now it is the script's job.
  // Scanned with `--` comments stripped: this file's own prose quotes the bad
  // shape when explaining it, and a check that cannot tell a comment from code
  // refuses the very migration that documents the fix.
  const code = sql.replace(/--[^\n]*/g, '');
  for (const m of code.matchAll(/\bpublic\.(?![A-Za-z_])./g)) {
    unknown.add(`${m[0]}  <- not an identifier after the dot; this is invisible to the rewrite`);
  }

  if (unknown.size) {
    throw new Error(
      `${source}: these qualified names are not in the allowlist, so this script ` +
        `will not guess which schema they belong to:\n  ` +
        [...unknown].sort().join('\n  ') +
        `\nAdd them to KIT_OBJECTS if they are kit objects, or confirm they must ` +
        `stay on \`public\` and add an exception.`,
    );
  }

  // Rule 2: the schema name as a string literal in a catalogue lookup.
  for (const key of CATALOGUE_KEYS) {
    out = out.replace(
      new RegExp(`(\\b${key}\\s*=\\s*)'public'`, 'g'),
      `$1'${schema}'`,
    );
  }

  return HEADER(schema, source) + out;
}

const source = process.argv[2];
if (!source) {
  console.error('usage: node scripts/split-kit-migration.mjs <migration.sql>');
  process.exit(2);
}

const sql = readFileSync(source, 'utf8');
const base = source.replace(/\.sql$/, '');

for (const schema of ['dev', 'public']) {
  const out = `${base}_${schema}.sql`;
  const text = rewrite(sql, schema, source);
  writeFileSync(out, text);

  // Say what landed, so the split is checkable without reading the file.
  const hits = (text.match(new RegExp(`\\b${schema}\\.`, 'g')) || []).length;
  const leftOnPublic = (text.match(/\bpublic\.[A-Za-z_]/g) || []).length;
  // `public` as a ROLE, which is `from public` / `to public` with nothing
  // following. The negative lookahead is what keeps `from public.feedback_notes`
  // out of this count — without it the `public` file reports every qualified
  // name as a role grant.
  const roleGrants = (text.match(/\b(?:from|to) public(?![.\w])/g) || []).length;
  console.log(
    `${out}\n` +
      `   ${hits} references now on \`${schema}.\`\n` +
      `   ${leftOnPublic} still on \`public.\` (expected 0 for dev, all of them for public)\n` +
      `   ${roleGrants} grant/revoke against the PUBLIC ROLE, untouched`,
  );
}
