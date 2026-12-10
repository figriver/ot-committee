// THE ONLY FILE IN THE KIT WRITTEN BY HAND, apart from the screen names.
// Everything else — the table, the policies, the views, the panel and the four
// screens — is byte-identical to fig-standards/kit/feedback.
//
// Everything here runs on the server, as the signed-in member.
// NO SERVICE KEY: the policies in migrations 0024/0025 are what decide who
// reads what, and a service key walks straight past them. See the long note in
// lib/supabase/rls.ts for why this one app has two clients and which belongs
// where.

import type { SupabaseClient } from '@supabase/supabase-js'

// --- 1. This app's server Supabase client -----------------------------------
// The cookie-bound one that runs as the person who pressed the button, pinned
// to DB_SCHEMA so a local run writes `dev` and production writes `public`.
//
// This module is SERVER-ONLY in practice, and after the change recorded at the
// top of feedback-mount.tsx no client component imports it, so the static
// import below is safe. See app/_feedback/feedback-config.ts for the build
// error that got us here.
import { getRlsClient } from '@/lib/supabase/rls'

export async function feedbackClient(): Promise<SupabaseClient> {
  return await getRlsClient()
}

// --- 2. Who is signed in ------------------------------------------------------
// A person here is a `members` row — the allowlist (0004). Matched BY EMAIL,
// case-insensitively, which is exactly what lib/auth.ts getCurrentMember()
// does, and exactly what the migration's feedback_current_person() does in SQL.
// The kit requires those two to agree: if the SQL resolves a different row from
// the TypeScript, every insert is refused by the insert policy.
//
// NOT auth_uid, deliberately. 4 of the 29 production members have an auth user
// but a null `auth_uid` — it fills in by itself on their first completed
// sign-in — so keying on it would quietly refuse those four, and the refusal
// would look like a kit bug rather than a missing column.
//
// organizationId is null: one committee. The migration's
// feedback_current_org() answers null too, and the two have to agree.
//
// accessLevel is recorded on the note as the sender's level AT THE TIME, not
// joined, so a member who is made an admin next year does not retroactively
// turn their old note into an admin's. The words are this app's own, 'admin'
// and 'member'.

export type FeedbackPerson = {
  personId: string
  organizationId: string | null
  isOwner: boolean
  accessLevel: string | null
}

export async function feedbackPerson(): Promise<FeedbackPerson | null> {
  const supabase = await feedbackClient()

  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user?.email) return null

  // Read through the RLS client, as them. `members` carries
  // members_authenticated_all (0001), so a signed-in member may read it; the
  // unique index on lower(email) (0004) means this is at most one row.
  const { data: member } = await supabase
    .from('members')
    .select('id, role')
    .ilike('email', user.email) // exact, case-insensitive — as lib/auth.ts
    .maybeSingle()
  if (!member) return null

  return {
    personId: member.id as string,
    organizationId: null,
    // "Owner" in the kit means admin here: the same word the app's own
    // requireAdmin() gate uses, and the same test the migration's
    // feedback_is_owner() makes in SQL.
    isOwner: member.role === 'admin',
    accessLevel: (member.role as string) ?? null,
  }
}

// --- 3. The name of a screen --------------------------------------------------
// See screen-names.ts. A note that says "Org Board" is worth reading; one that
// says /board/4 is a puzzle.
export { screenNameFor } from './screen-names'

// --- 4. Where the screens live, and whether pictures are on -------------------
// Both are defined in ./feedback-config, a module with no imports, because
// feedback-mount.tsx is a client component and needs FEEDBACK_IMAGES without
// dragging the server Supabase client into the browser bundle. That file has
// the whole story.
//
// A NOTE ON THE OWNERS' THREE, because the obvious assumption is wrong. They
// live under /settings, but this app has NO app/settings/layout.tsx — each
// settings page calls requireAdmin() for itself. The kit's pages do NOT, and
// should not: requireAdmin() REDIRECTS to /board, and the kit's own screens
// answer a non-owner with a sentence on the page instead ("This one is for
// whoever runs the place"), which is what CHECKS.md section A item 2 asks to
// see. The gate is isOwner() from feedbackPerson() above, and behind it the
// row-level security policies, which is the pair the kit is built around.
// Verified as a plain member on 2026-12-10: the sentence, no list, no rows.
//
// RE-EXPORTED FROM HERE so every other kit file goes on importing them from
// './feedback-adapter', exactly as the kit writes it. Nothing else changes.
export { FEEDBACK_ROUTES, FEEDBACK_IMAGES } from './feedback-config'
