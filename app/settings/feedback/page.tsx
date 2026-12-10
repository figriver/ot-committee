// Written by the fig-standards feedback kit for Next 15, where
// searchParams is a promise. The screen itself is in
// app/_feedback/feedback-admin-page.tsx and is the same in every app.
import FeedbackAdminPage, { type FeedbackSearch } from '../../_feedback/feedback-admin-page'

import { FeedbackChrome } from '@/components/feedback-chrome'

// WRAPPED IN THIS APP'S CHROME — see components/feedback-chrome.tsx.
// The kit's screens render their content and nothing else; every other
// screen in this app draws <AccountBar /> itself.
export const dynamic = 'force-dynamic'

export const metadata = { title: 'Feedback' }

export default async function Page({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>
}) {
  return (
    <FeedbackChrome>
      <FeedbackAdminPage search={one(await searchParams)} />
    </FeedbackChrome>
  )
}

// One value per filter. A repeated query key arrives as an array and the
// screen wants a word.
function one(raw: Record<string, string | string[] | undefined>): FeedbackSearch {
  const pick = (k: string) => (Array.isArray(raw[k]) ? raw[k]![0] : (raw[k] as string | undefined))
  return { type: pick('type'), status: pick('status'), open: pick('open'), error: pick('error'), done: pick('done') }
}
