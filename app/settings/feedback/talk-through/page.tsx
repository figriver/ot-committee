// Written by the fig-standards feedback kit (v2) for Next 15, where
// searchParams is a promise. The screen itself is in
// app/_feedback/feedback-talk-through-page.tsx and is the same in every app.
import Screen from '../../../_feedback/feedback-talk-through-page'

import { FeedbackChrome } from '@/components/feedback-chrome'

// WRAPPED IN THIS APP'S CHROME — see components/feedback-chrome.tsx.
// The kit's screens render their content and nothing else; every other
// screen in this app draws <AccountBar /> itself.
export const dynamic = 'force-dynamic'

export const metadata = { title: 'Feedback to talk through' }

export default async function Page({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>
}) {
  return (
    <FeedbackChrome>
      <Screen search={one(await searchParams)} />
    </FeedbackChrome>
  )
}

// One value per key. A repeated query key arrives as an array and the screen
// wants a word.
function one(raw: Record<string, string | string[] | undefined>) {
  const pick = (k: string) => (Array.isArray(raw[k]) ? raw[k]![0] : (raw[k] as string | undefined))
  return { status: pick('status'), kind: pick('kind'), done: pick('done'), error: pick('error') }
}
