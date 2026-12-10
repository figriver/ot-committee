import Link from 'next/link'
import { redirect } from 'next/navigation'
import { feedbackClient, feedbackPerson, FEEDBACK_ROUTES, FEEDBACK_IMAGES } from './feedback-adapter'
import { loadFeedbackItems } from './feedback-items-load'
import { callList, callListCount } from './feedback-items'
import { ItemCard, MigrationNotice, ProofPanel, ReplyBox, Thread } from './feedback-parts'
import { addReply, judgeFix } from './feedback-items-actions'

// "Feedback to talk through" — the call list from standards/feedback-loop.md §5.
//
// ONE screen doing two jobs. The standard wants every open note grouped — bugs
// waiting for an OK, ideas, questions waiting on somebody — so a call is worked
// straight down it. The review of shipped fixes leads, because those are the
// quickest to clear and the only ones where somebody is waiting on the room.
//
// Nothing has to be re-typed into another tool: the verdict IS the status change
// and the note IS the reply.

async function judge(formData: FormData) {
  'use server'
  const answer = await judgeFix(formData)
  redirect(
    `${FEEDBACK_ROUTES.talkThrough}?${answer.ok ? 'done' : 'error'}=${encodeURIComponent(answer.message)}`,
  )
}

async function reply(formData: FormData) {
  'use server'
  const answer = await addReply(formData)
  redirect(
    `${FEEDBACK_ROUTES.talkThrough}?${answer.ok ? 'done' : 'error'}=${encodeURIComponent(answer.message)}`,
  )
}

export type FeedbackTalkSearch = { done?: string; error?: string }

export default async function FeedbackTalkThroughPage({
  search = {},
}: {
  search?: FeedbackTalkSearch
}) {
  const person = await feedbackPerson()
  if (!person) {
    return <p className="fk-notice fk-error">You are signed in but not set up as a person yet.</p>
  }
  if (!person.isOwner) {
    return (
      <div className="fk-page">
        <div className="fk-page-head">
          <h1>Feedback to talk through</h1>
          <p className="fk-lede">
            This one is for whoever runs the place. What you have sent is on your own{' '}
            <Link href={FEEDBACK_ROUTES.mine}>Feedback</Link> screen.
          </p>
        </div>
      </div>
    )
  }

  const { done, error } = search
  const supabase = await feedbackClient()
  const { items, migrated, threads, imageUrls } = await loadFeedbackItems(supabase, {
    images: FEEDBACK_IMAGES,
  })
  const groups = callList(items)
  const total = callListCount(groups)

  return (
    <div className="fk-page">
      <div className="fk-page-head">
        <h1>Feedback to talk through</h1>
        <p className="fk-lede">
          {total === 0
            ? 'Nothing is waiting to be talked through.'
            : `${total} ${total === 1 ? 'item' : 'items'} to work down on the call. Reply in place and set the status — nothing needs re-typing anywhere else.`}
        </p>
      </div>

      <MigrationNotice migrated={migrated} />

      {done && <p className="fk-notice fk-done">{done}</p>}
      {error && <p className="fk-notice fk-error">{error}</p>}

      {groups.map((group) => (
        <section key={group.key} className="fk-card">
          <div className="fk-card-head">
            <h2>
              {group.title} <span className="fk-sub">({group.items.length})</span>
            </h2>
            <span className="fk-sub">{group.blurb}</span>
          </div>

          {group.items.length === 0 ? (
            <p className="fk-dim-text">
              {group.key === 'ready'
                ? migrated
                  ? 'No fix is waiting on a verdict.'
                  : 'Fix proof needs the database change above, so nothing can be waiting here yet.'
                : 'Nothing here.'}
            </p>
          ) : (
            <ul className="fk-items">
              {group.items.map((item) => (
                <ItemCard key={item.id} item={item}>
                  <ProofPanel item={item} imageUrls={imageUrls} />

                  {group.key === 'ready' && (
                    <form action={judge} className="fk-row-form">
                      <input type="hidden" name="note_id" value={item.id} />
                      <label className="fk-sr-only" htmlFor={`fk-tweak-${item.id}`}>
                        What needs a tweak
                      </label>
                      <input
                        id={`fk-tweak-${item.id}`}
                        name="note"
                        placeholder="If it needs a tweak, what?"
                      />
                      <button type="submit" name="verdict" value="good" className="fk-button fk-good">
                        Good
                      </button>
                      <button type="submit" name="verdict" value="tweak" className="fk-button">
                        Needs a tweak
                      </button>
                    </form>
                  )}

                  {/* The call's own words go on the record here, not in
                      somebody's notebook: the person who raised it reads the
                      same thread from their own screen. */}
                  <Thread replies={threads.get(item.id) ?? []} />
                  <ReplyBox noteId={item.id} action={reply} migrated={migrated} />

                  <p className="fk-sub">
                    <Link href={FEEDBACK_ROUTES.items}>Open it in the full list</Link>
                  </p>
                </ItemCard>
              ))}
            </ul>
          )}
        </section>
      ))}
    </div>
  )
}
