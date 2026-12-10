'use client'

// ===========================================================================
// THE ONE LINE OF THE KIT THIS APP HAD TO CHANGE, and the only one.
//
// The kit's version of the import below is:
//
//     import { screenNameFor, FEEDBACK_IMAGES } from './feedback-adapter'
//
// This is a client component, so that import puts './feedback-adapter' in the
// browser bundle's graph — and this app's adapter answers feedbackClient() with
// lib/supabase/rls.ts, the cookie-bound client, which imports `server-only` and
// `next/headers`. The build refuses it:
//
//     You're importing a component that needs "next/headers".
//     Import trace: ./lib/supabase/rls.ts
//                   ./app/_feedback/feedback-adapter.ts
//                   ./app/_feedback/feedback-mount.tsx
//
// Both names are taken from where they actually live instead. `screenNameFor`
// is pure and already its own file; FEEDBACK_IMAGES moved to ./feedback-config,
// which the adapter re-exports so no OTHER kit file changes. Behaviour is
// identical.
//
// WHY THE KIT DOES NOT HIT THIS: NEDC OS, where v2 was built, answers
// feedbackClient() with the SERVICE-ROLE client, which needs no cookie and so
// imports no `next/headers`. Any app that takes the kit's own advice and runs
// as the signed-in person meets this on its first build. Worth fixing upstream
// — the kit could import these two from './screen-names' and a config module
// in every app, with no loss. Reported in docs/run-report-2026-12-10.md.
// ===========================================================================

import { usePathname } from 'next/navigation'
import { FeedbackBubble } from './feedback-bubble'
import { screenNameFor } from './screen-names'
import { FEEDBACK_IMAGES } from './feedback-config'

// The bubble needs the path to name the screen, and the path changes without
// the layout re-rendering. usePathname is the only thing that notices, so the
// mount is a client component and the layout stays a server one.
//
// Keyed on the path so the panel closes when somebody navigates: a note half
// typed about Monthly Close must not be sent about Today.
//
// Put this in the signed-in layout, behind whatever that layout already uses to
// mean "somebody is signed in":
//
//   import { FeedbackMount } from './feedback-mount'
//   ...
//   {me && <FeedbackMount />}
export function FeedbackMount() {
  const path = usePathname()
  return <FeedbackBubble key={path} screenName={screenNameFor(path)} withPictures={FEEDBACK_IMAGES} />
}
