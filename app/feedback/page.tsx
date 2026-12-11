// Written by the fig-standards feedback kit. The screen itself is in
// app/_feedback/feedback-mine-page.tsx and is the same in every app.
//
// WRAPPED IN THIS APP'S CHROME. The kit's export line was:
//
//     export { default } from '../_feedback/feedback-mine-page'
//
// which renders the list and nothing else — no nav, no account bar, no bubble.
// components/feedback-chrome.tsx explains why that wrapper lives in this
// generated route file rather than in the kit's own component.
import FeedbackMinePage from '../_feedback/feedback-mine-page'
import { FeedbackChrome } from '@/components/feedback-chrome'
import { PageIntro } from '@/components/page-intro'

export const metadata = { title: 'My feedback' }

export const dynamic = 'force-dynamic'

export default async function Page() {
  return (
    // The strip goes in THIS generated route file and not in the kit's own
    // component, for the same reason FeedbackChrome does: the kit's screens
    // stay byte-identical so the next version of the kit drops straight in.
    <FeedbackChrome intro={<PageIntro />}>
      <FeedbackMinePage />
    </FeedbackChrome>
  )
}
