// The kit's two plain constants, in a module with NOTHING attached to it.
//
// ---------------------------------------------------------------------------
// WHY THIS FILE IS HERE — it is not in the kit, and it is not a preference.
//
// `feedback-mount.tsx` is a client component ('use client') and takes
// `screenNameFor` and `FEEDBACK_IMAGES` from `./feedback-adapter`. The adapter
// is also where the kit puts `feedbackClient()`, this app's server Supabase
// client. In this app that client is lib/supabase/rls.ts, which imports
// `server-only` and `next/headers` — it has to, because it reads the session
// cookie.
//
// So the adapter sits in BOTH graphs, and the build says so:
//
//     You're importing a component that needs "next/headers".
//     Import trace: ./lib/supabase/rls.ts
//                   ./app/_feedback/feedback-adapter.ts
//                   ./app/_feedback/feedback-mount.tsx
//
// A dynamic `await import()` inside `feedbackClient()` does not help: the edge
// still exists, and Next resolves it statically.
//
// THE KIT DOES NOT HIT THIS IN THE APP IT WAS BUILT IN, which is why it ships
// this way. NEDC OS's adapter returns `createAdminClient()` — the service role,
// which needs no cookie and so imports no `next/headers`. The kit's own
// feedback-thread-write.ts says as much in its header. An app that takes the
// kit's advice and runs as the signed-in person instead is the first to meet
// it. Reported for fig-standards; see docs/run-report-2026-12-10.md.
//
// The fix is the smallest one available: the constants a client component needs
// live here, with no imports at all, and `./feedback-adapter` re-exports them
// so every other kit file keeps importing them from exactly where the kit says.
// One line of one kit file changed (feedback-mount.tsx) — recorded at the top
// of that file.
// ---------------------------------------------------------------------------

// Where the screens live. The owners' three sit under /settings, beside the
// other admin screens — but they are gated by the kit's own owner check and by
// RLS, not by this app's requireAdmin(). See the note in ./feedback-adapter.ts
// for why that is deliberate rather than an omission.
export const FEEDBACK_ROUTES = {
  mine: '/feedback',
  admin: '/settings/feedback',
  items: '/settings/feedback/items',
  talkThrough: '/settings/feedback/talk-through',
}

// FALSE HERE, and it is a decision rather than a default. Pictures need one
// Supabase Storage bucket, and a bucket is NOT schema-split the way the tables
// are — `dev` and `public` would share it. A screenshot pasted into a test note
// on `dev` would land in the same bucket as the committee's real ones, which
// breaks the rule that nothing in a test touches production. Installed with
// --no-pictures; the panel hides the file box and the paste hint, and the
// owners' screens stop asking for signed URLs.
//
// Turning pictures on later means fencing the bucket per schema first, not
// flipping this line.
export const FEEDBACK_IMAGES = false
