import Link from 'next/link'
import { redirect } from 'next/navigation'
import { feedbackClient, feedbackPerson, FEEDBACK_ROUTES, FEEDBACK_IMAGES } from './feedback-adapter'
import { loadFeedbackItems } from './feedback-items-load'
import { callList, callListCount, readyForReview } from './feedback-items'
import { FEEDBACK_STATUSES, isOpenStatus, statusesFor, toStored } from './feedback-status'
import { ItemCard, MigrationNotice, ProofPanel, RecordFixForm, ReplyBox, Thread } from './feedback-parts'
import { addReply, recordFix, removeReply, setItemStatus } from './feedback-items-actions'

// Feedback & action items — ONE list of everything anybody has raised.
//
// The list standards/feedback-loop.md calls for. One source today, the in-app
// bubble; anything else an app collects (a brief, a call recording) arrives as
// another MAPPER in feedback-items.ts, never as another screen.
//
// The owner test here only decides whether the list is drawn. The database
// decides what is IN it: this page asks for every row and gets back exactly what
// the select policy allows, so somebody who guessed the URL sees their own notes
// and a sentence, not everybody's.

async function move(formData: FormData) {
  'use server'
  const answer = await setItemStatus(formData)
  redirect(`${FEEDBACK_ROUTES.items}?${answer.ok ? 'done' : 'error'}=${encodeURIComponent(answer.message)}`)
}

async function reply(formData: FormData) {
  'use server'
  const answer = await addReply(formData)
  redirect(`${FEEDBACK_ROUTES.items}?${answer.ok ? 'done' : 'error'}=${encodeURIComponent(answer.message)}`)
}

async function unreply(formData: FormData) {
  'use server'
  const answer = await removeReply(formData)
  redirect(`${FEEDBACK_ROUTES.items}?${answer.ok ? 'done' : 'error'}=${encodeURIComponent(answer.message)}`)
}

async function fixed(formData: FormData) {
  'use server'
  const answer = await recordFix(formData)
  redirect(`${FEEDBACK_ROUTES.items}?${answer.ok ? 'done' : 'error'}=${encodeURIComponent(answer.message)}`)
}

/** One value per filter. The route file unwraps whatever its Next version gives. */
export type FeedbackItemsSearch = {
  status?: string
  kind?: string
  done?: string
  error?: string
}

export default async function FeedbackItemsPage({
  search = {},
}: {
  search?: FeedbackItemsSearch
}) {
  const person = await feedbackPerson()
  if (!person) {
    return <p className="fk-notice fk-error">You are signed in but not set up as a person yet.</p>
  }
  if (!person.isOwner) {
    return (
      <div className="fk-page">
        <div className="fk-page-head">
          <h1>Feedback &amp; action items</h1>
          <p className="fk-lede">
            This one is for whoever runs the place. What you have sent is on your own{' '}
            <Link href={FEEDBACK_ROUTES.mine}>Feedback</Link> screen.
          </p>
        </div>
      </div>
    )
  }

  const { status, kind, done, error } = search
  const supabase = await feedbackClient()
  const { items, migrated, threads, imageUrls } = await loadFeedbackItems(supabase, {
    images: FEEDBACK_IMAGES,
  })

  const shownStatus = FEEDBACK_STATUSES.some((s) => s.key === status) ? status : 'all'
  const shownKind = ['bug', 'idea', 'question'].includes(kind ?? '') ? kind : 'all'
  const shown = items.filter(
    (i) =>
      (shownStatus === 'all' || i.status === shownStatus) &&
      (shownKind === 'all' || i.kind === shownKind),
  )

  const open = items.filter((i) => isOpenStatus(i.status)).length
  const waiting = items.filter(readyForReview).length
  const toTalk = callListCount(callList(items))

  return (
    <div className="fk-page">
      <div className="fk-page-head">
        <h1>Feedback &amp; action items</h1>
        <p className="fk-lede">
          Everything anybody has raised, in one place, whatever it came in on. Each
          item says where it came from, who raised it and which page it is about.
        </p>
      </div>

      <MigrationNotice migrated={migrated} />

      {done && <p className="fk-notice fk-done">{done}</p>}
      {error && <p className="fk-notice fk-error">{error}</p>}

      <div className="fk-facts">
        <span>
          <strong>{open}</strong> still open
        </span>
        <span>
          <strong>{waiting}</strong> fixes waiting on a verdict
        </span>
        <span>
          <Link href={FEEDBACK_ROUTES.talkThrough}>
            <strong>{toTalk}</strong> to talk through
          </Link>
        </span>
      </div>

      {/* The chips sieve rows already on the page — no second read, and each
          carries its own count so you can see there are four Open without
          opening anything. */}
      <div className="fk-choices">
        {[{ key: 'all', word: 'All' }, ...FEEDBACK_STATUSES.map((s) => ({ key: s.key, word: s.word }))].map(
          (s) => {
            const on = shownStatus === s.key
            const n = s.key === 'all' ? items.length : items.filter((i) => i.status === s.key).length
            const href = `${FEEDBACK_ROUTES.items}?status=${s.key}${shownKind === 'all' ? '' : `&kind=${shownKind}`}`
            return on ? (
              <span key={s.key} aria-current="true" className="fk-tab fk-tab-on">
                {s.word} ({n})
              </span>
            ) : (
              <Link key={s.key} href={href} className="fk-tab">
                {s.word} ({n})
              </Link>
            )
          },
        )}
      </div>

      {shown.length === 0 ? (
        <p className="fk-dim-text">
          Nothing here with those filters.{' '}
          <Link href={FEEDBACK_ROUTES.items}>Clear filters</Link>
        </p>
      ) : (
        <ul className="fk-items">
          {shown.map((item) => (
            <ItemCard key={item.id} item={item}>
              <ProofPanel item={item} imageUrls={imageUrls} />

              {/* The status is a small control and the person is already reading
                  the row, so it is edited in place rather than on another page. */}
              <form action={move} className="fk-row-form">
                <input type="hidden" name="note_id" value={item.id} />
                <label className="fk-sr-only" htmlFor={`fk-status-${item.id}`}>
                  Move this item
                </label>
                <select id={`fk-status-${item.id}`} name="status" defaultValue={item.status ?? 'open'}>
                  {statusesFor(item.kind).map((s) => {
                    const storable = toStored(s.key, migrated) !== null
                    return (
                      <option key={s.key} value={s.key} disabled={!storable}>
                        {s.word}
                        {storable ? '' : ' — needs the database change'}
                      </option>
                    )
                  })}
                </select>
                <input name="handled_note" placeholder="If handled another way, how?" />
                <button type="submit" className="fk-button">
                  Move
                </button>
              </form>

              {/* A disclosure, not always open: the list has to stay scannable,
                  and the whole point of a list is reading down it. */}
              <details className="fk-thread-wrap">
                <summary className="fk-sub">
                  {item.replyCount > 0
                    ? `Thread (${item.replyCount} ${item.replyCount === 1 ? 'reply' : 'replies'})`
                    : 'Thread, and record a fix'}
                </summary>
                <Thread
                  replies={threads.get(item.id) ?? []}
                  canRemove={new Set((threads.get(item.id) ?? []).map((r) => r.id))}
                  onRemove={unreply}
                />
                <ReplyBox noteId={item.id} action={reply} migrated={migrated} />
                {readyForReview(item) ? (
                  <p className="fk-sub">
                    A fix is waiting for Good or Needs a tweak on the{' '}
                    <Link href={FEEDBACK_ROUTES.talkThrough}>call list</Link>.
                  </p>
                ) : (
                  <RecordFixForm
                    noteId={item.id}
                    action={fixed}
                    migrated={migrated}
                    images={FEEDBACK_IMAGES}
                  />
                )}
              </details>
            </ItemCard>
          ))}
        </ul>
      )}
    </div>
  )
}
