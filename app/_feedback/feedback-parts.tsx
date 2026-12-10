// The pieces both v2 screens share: an item's card, the fix proof, the thread,
// a reply box, and the form that records a fix.
//
// Server components throughout. The only interactivity is forms posting to
// server actions, which is also why there is no client state to keep in step.
//
// The classes are the kit's own `fk-` ones, so an app gets these screens looking
// like the rest of its feedback panel without a single colour named here. Six
// variables decide how they look; see README.md.

import Link from 'next/link'
import { SOURCE_WORD, readyForReview, type FeedbackItem } from './feedback-items'
import { kindWord, statusWord } from './feedback-status'
import type { ShownReply } from './feedback-items-load'
import { when } from './feedback-when'

/**
 * What is missing, why, and whose decision it is.
 *
 * Shown until the v2 migration is applied. It is deliberately NOT a dead end: it
 * names the migration, says what is unavailable, and says what has to happen.
 * The alternative — an empty list — looks like good news and is not.
 */
export function MigrationNotice({ migrated }: { migrated: boolean }) {
  if (migrated) return null
  return (
    <div className="fk-notice fk-waiting">
      <p className="fk-notice-head">Replies and fix proof are waiting on a database change</p>
      <p className="fk-note">
        The feedback v2 migration adds the Question kind, the full status words,
        the one-line note for &ldquo;Handled another way&rdquo;, fix proof and
        replies. It has not been applied here yet. Everything below is real and
        read from the notes that already exist; what needs the new tables says so
        where it sits.
      </p>
    </div>
  )
}

/**
 * A separator that only the text carries.
 *
 * Invisible on screen — the chips are already spaced — and present in the DOM,
 * so they read as separate words to a screen reader and to anybody who copies
 * the row. Without it the card reads `In-appBugDoing`, which is what a gap
 * between inline elements does to text: it looks spaced and reads glued.
 */
function Sep() {
  return <span className="fk-sr-only">, </span>
}

/** A colour carries no meaning on its own, so the word is always there. */
function StatusBadge({ item }: { item: FeedbackItem }) {
  return (
    <span className={`fk-badge fk-status-${item.status ?? 'unreadable'}`}>
      {statusWord(item.status)}
    </span>
  )
}

export function ItemCard({
  item,
  children,
}: {
  item: FeedbackItem
  children?: React.ReactNode
}) {
  return (
    <li className="fk-item">
      <div className="fk-item-head">
        <div className="fk-chips">
          <span className="fk-badge fk-source">{SOURCE_WORD[item.source]}</span>
          <Sep />
          <span className="fk-badge">{kindWord(item.kind)}</span>
          <Sep />
          <StatusBadge item={item} />
          {readyForReview(item) && (
            <>
              <Sep />
              <span className="fk-badge fk-ready">Ready for review</span>
            </>
          )}
        </div>
        <span className="fk-sub">
          {item.raisedBy ?? 'Someone'} · {when(item.raisedAt)}
        </span>
      </div>

      <p className="fk-body">{item.body}</p>

      <p className="fk-sub">
        {/* The page it is about is a way in, not a label. A note with no path
            recorded carries no link rather than an invented one. */}
        {item.where.href ? (
          <>
            On <Link href={item.where.href}>{item.where.label}</Link>
          </>
        ) : (
          <>Page not recorded</>
        )}
        {item.replyCount > 0 && (
          <>
            {' '}
            · {item.replyCount} {item.replyCount === 1 ? 'reply' : 'replies'}
          </>
        )}
      </p>

      {item.handledNote && (
        <p className="fk-sub">
          Handled another way: <span className="fk-said">{item.handledNote}</span>
        </p>
      )}

      {children}
    </li>
  )
}

/**
 * The shipped fix, as the room sees it on the call.
 *
 * All four things the standard's review step needs: the plain-words
 * explanation, the screenshots, the live link and the release. The pictures are
 * SHOWN, not counted — "3 screenshots" is a sentence about a fix, and a picture
 * of the finished thing is the proof itself.
 */
export function ProofPanel({
  item,
  imageUrls,
}: {
  item: FeedbackItem
  imageUrls?: Map<string, string>
}) {
  const p = item.proof
  if (!p) return null
  const shots = p.imagePaths.map((path) => ({ path, url: imageUrls?.get(path) ?? null }))
  const unopenable = shots.filter((s) => !s.url).length

  return (
    <div className="fk-proof">
      <p className="fk-label">The fix</p>
      <p className="fk-body">{p.explanation}</p>
      <p className="fk-sub">
        {p.submittedBy ? `${p.submittedBy} · ` : ''}
        {when(p.submittedAt)}
        {p.release ? <> · released {p.release}</> : <> · no release recorded</>}
        {p.liveUrl ? (
          <>
            {' '}
            ·{' '}
            <a href={p.liveUrl} target="_blank" rel="noreferrer">
              See it live
            </a>
          </>
        ) : (
          <> · no live link</>
        )}
      </p>

      {shots.some((s) => s.url) && (
        <div className="fk-shots">
          {shots
            .filter((s) => s.url)
            .map((s) => (
              // The bucket is private, so this is a signed URL with an hour on
              // it. Opening it full size is the same link, which is why it is an
              // anchor round the picture rather than a viewer of our own.
              <a key={s.path} href={s.url ?? undefined} target="_blank" rel="noreferrer">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={s.url ?? undefined} alt="The finished result, as shipped" />
              </a>
            ))}
        </div>
      )}
      {unopenable > 0 && (
        <p className="fk-sub">
          {unopenable} {unopenable === 1 ? 'picture' : 'pictures'} could not be opened.
        </p>
      )}
    </div>
  )
}

/**
 * One note's thread.
 *
 * Two sorts of line, and they do not look alike on purpose: what a person said,
 * and what the system recorded when a status moved. Mixing them would make the
 * history read as if somebody had typed it.
 */
export function Thread({
  replies,
  canRemove,
  onRemove,
}: {
  replies: ShownReply[]
  /** Ids this viewer may take back off, already decided by the caller. */
  canRemove?: Set<string>
  onRemove?: (formData: FormData) => Promise<void>
}) {
  if (replies.length === 0) {
    return <p className="fk-sub">Nothing said on this one yet.</p>
  }
  return (
    <ol className="fk-thread">
      {replies.map((r) =>
        r.kind === 'status_change' ? (
          <li key={r.id} className="fk-system-line">
            <em>{r.body}</em> <span className="fk-sub">· {when(r.createdAt)}</span>
          </li>
        ) : (
          <li key={r.id} className="fk-reply">
            <p className="fk-body">{r.body}</p>
            <p className="fk-sub">
              {r.authorName ?? 'Someone'} · {when(r.createdAt)}
              {canRemove?.has(r.id) && onRemove && (
                <>
                  {' '}
                  ·{' '}
                  <form action={onRemove} className="fk-inline-form">
                    <input type="hidden" name="reply_id" value={r.id} />
                    <button type="submit" className="fk-linkish">
                      Take it off
                    </button>
                  </form>
                </>
              )}
            </p>
          </li>
        ),
      )}
    </ol>
  )
}

/** A box to answer in. Both sides of the conversation get the same one. */
export function ReplyBox({
  noteId,
  action,
  migrated,
}: {
  noteId: string
  action: (formData: FormData) => Promise<void>
  migrated: boolean
}) {
  if (!migrated) {
    return <p className="fk-sub">Replying needs the feedback v2 database change.</p>
  }
  return (
    <form action={action} className="fk-row-form">
      <input type="hidden" name="note_id" value={noteId} />
      <label className="fk-sr-only" htmlFor={`fk-reply-${noteId}`}>
        Reply to this item
      </label>
      <textarea id={`fk-reply-${noteId}`} name="body" rows={2} placeholder="Reply…" />
      <button type="submit" className="fk-button">
        Reply
      </button>
    </form>
  )
}

/**
 * Recording a shipped fix.
 *
 * Without this there is nothing that can ever put an item into the call list's
 * lead group, so the review screen would be a screen that is always empty. The
 * four things the standard wants are the four fields.
 */
export function RecordFixForm({
  noteId,
  action,
  migrated,
  images = true,
}: {
  noteId: string
  action: (formData: FormData) => Promise<void>
  migrated: boolean
  images?: boolean
}) {
  if (!migrated) {
    return <p className="fk-sub">Recording a fix needs the feedback v2 database change.</p>
  }
  return (
    <form action={action} className="fk-form fk-fixform">
      <input type="hidden" name="note_id" value={noteId} />
      <p className="fk-label">Record the fix</p>

      <label className="fk-sr-only" htmlFor={`fk-why-${noteId}`}>
        What was wrong and what changed
      </label>
      <textarea
        id={`fk-why-${noteId}`}
        name="explanation"
        rows={3}
        required
        placeholder="In plain words: what was wrong, and what changed."
      />

      <div className="fk-field-row">
        <label className="fk-sr-only" htmlFor={`fk-live-${noteId}`}>
          A link to it working
        </label>
        <input
          id={`fk-live-${noteId}`}
          name="live_url"
          type="url"
          placeholder="https://… where you can see it working"
        />
        <label className="fk-sr-only" htmlFor={`fk-rel-${noteId}`}>
          The release it shipped in
        </label>
        <input id={`fk-rel-${noteId}`} name="release" placeholder="The release it shipped in" />
      </div>

      <div className="fk-field-row">
        {images && (
          <>
            <label className="fk-sub" htmlFor={`fk-shots-${noteId}`}>
              Screenshots of the finished result
            </label>
            <input id={`fk-shots-${noteId}`} name="images" type="file" accept="image/*" multiple />
          </>
        )}
        <button type="submit" className="fk-button">
          Record it
        </button>
      </div>
    </form>
  )
}
