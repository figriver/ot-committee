import Link from 'next/link'
import { redirect } from 'next/navigation'
import {
  feedbackClient,
  feedbackPerson,
  FEEDBACK_ROUTES,
  FEEDBACK_IMAGES,
} from './feedback-adapter'
import { setFeedbackStatus, deleteFeedback } from './feedback-actions'
import { when } from './feedback-when'

// Everything people have sent, for whoever runs the place.
//
// The owner test here only decides whether a screen is drawn. The database
// decides what is in it: this page asks for every row and gets back exactly
// what the select policy allows, so an ordinary person who guessed this URL
// would see their own notes and a sentence, not everybody's.

type Note = {
  note_id: string
  person_name: string | null
  kind: string
  kind_word: string
  status: string
  status_word: string
  body: string
  path: string | null
  screen_name: string | null
  access_word: string | null
  theme: string | null
  user_agent: string | null
  image_path: string | null
  has_image: boolean
  created_at: string
  status_changed_at: string | null
  status_changed_by_name: string | null
}

// The standard's seven words (standards/feedback-loop.md, approved 2026-12-10).
//
// v1 had four — new, planned, fixed, wont_do — and an app still on the v1
// migration has only those in its CHECK. That is handled in the database rather
// than here: v2's set_feedback_status translates `new` to `open` and `fixed` to
// `done`, so this list is safe to ship ahead of an app applying the migration,
// and the three words v1 has no room for are simply refused with a sentence.
const STATUSES = [
  { key: 'open', label: 'Open' },
  { key: 'planned', label: 'Planned' },
  { key: 'doing', label: 'Doing' },
  { key: 'done', label: 'Done' },
  { key: 'handled_another_way', label: 'Handled another way' },
  { key: 'wont_do', label: 'Won’t do' },
  { key: 'cant_reproduce', label: 'Can’t reproduce' },
] as const

async function moveIt(formData: FormData) {
  'use server'
  const answer = await setFeedbackStatus(formData)
  redirect(
    `${FEEDBACK_ROUTES.admin}?${answer.ok ? 'done' : 'error'}=${encodeURIComponent(answer.message)}`,
  )
}

async function removeIt(formData: FormData) {
  'use server'
  const answer = await deleteFeedback(formData)
  redirect(
    `${FEEDBACK_ROUTES.admin}?${answer.ok ? 'done' : 'error'}=${encodeURIComponent(answer.message)}`,
  )
}

// WHAT IS IN THE URL, already unwrapped.
//
// Not `searchParams` straight off a page, deliberately. Next 15 made that a
// promise and Next 14 does not have one, and the Fig River apps are on both —
// Company OS is on 14, the Tracker is on 16. A component that took the page's
// own props would need a different signature in each, which is the opposite of
// a kit. install.sh writes the three-line route file that does the unwrapping
// the way that app's Next expects, and this file never has to know.
export type FeedbackSearch = {
  type?: string
  status?: string
  open?: string
  error?: string
  done?: string
}

export default async function FeedbackAdminPage({ search }: { search: FeedbackSearch }) {
  const { type, status, open, error, done } = search
  const person = await feedbackPerson()

  if (!person?.isOwner) {
    return (
      <p className="fk-notice fk-error">
        This one is for whoever runs the place. What you have sent is on your own{' '}
        <Link href={FEEDBACK_ROUTES.mine}>Feedback</Link> screen.
      </p>
    )
  }

  const supabase = await feedbackClient()
  const { data } = await supabase
    .from('v_feedback_notes')
    .select('*')
    .order('created_at', { ascending: false })
  const all = (data ?? []) as unknown as Note[]

  const shownType = ['bug', 'idea'].includes(type ?? '') ? (type as string) : 'all'
  const shownStatus = STATUSES.some((s) => s.key === status) ? (status as string) : 'all'
  const notes = all.filter(
    (n) =>
      (shownType === 'all' || n.kind === shownType) &&
      (shownStatus === 'all' || n.status === shownStatus),
  )

  // The picture, only for the one note being read, and only ever through a URL
  // that expires. The bucket is private: a path on its own opens nothing.
  const opened = open ? (all.find((n) => n.note_id === open) ?? null) : null
  let imageUrl: string | null = null
  if (FEEDBACK_IMAGES && opened?.image_path) {
    const { data: signed } = await supabase.storage
      .from('feedback-images')
      .createSignedUrl(opened.image_path, 300)
    imageUrl = signed?.signedUrl ?? null
  }

  const countOf = (t: string, s: string) =>
    all.filter((n) => (t === 'all' || n.kind === t) && (s === 'all' || n.status === s)).length

  const chip = (label: string, href: string, on: boolean, n: number) =>
    on ? (
      <span className="fk-tab fk-on" key={label} aria-current="true">{`${label} (${n})`}</span>
    ) : (
      <Link className="fk-tab" href={href} key={label}>{`${label} (${n})`}</Link>
    )

  return (
    <div className="fk-page">
      <div className="fk-page-head">
        <h1>Feedback</h1>
        <p className="fk-lede">
          {all.length
            ? `${all.length} ${all.length === 1 ? 'thing' : 'things'} people have sent from inside the app.`
            : 'Nothing has been sent yet.'}
        </p>
      </div>

      {error && <p className="fk-notice fk-error">{error}</p>}
      {done && <p className="fk-notice fk-done">{done}</p>}

      <div className="fk-toolbar">
        <div className="fk-tabs" role="group" aria-label="Which kind">
          {chip('All', `${FEEDBACK_ROUTES.admin}?status=${shownStatus}`, shownType === 'all', countOf('all', shownStatus))}
          {chip('Bugs', `${FEEDBACK_ROUTES.admin}?type=bug&status=${shownStatus}`, shownType === 'bug', countOf('bug', shownStatus))}
          {chip('Ideas', `${FEEDBACK_ROUTES.admin}?type=idea&status=${shownStatus}`, shownType === 'idea', countOf('idea', shownStatus))}
        </div>
        <div className="fk-tabs" role="group" aria-label="Which status">
          {chip('Any', `${FEEDBACK_ROUTES.admin}?type=${shownType}`, shownStatus === 'all', countOf(shownType, 'all'))}
          {STATUSES.map((s) =>
            chip(
              s.label,
              `${FEEDBACK_ROUTES.admin}?type=${shownType}&status=${s.key}`,
              shownStatus === s.key,
              countOf(shownType, s.key),
            ),
          )}
        </div>
      </div>

      {notes.length === 0 && (
        <section className="fk-card">
          <p className="fk-dim-text">Nothing matches those.</p>
        </section>
      )}

      {notes.length > 0 && (
        <section className="fk-card">
          <ul className="fk-list">
            {notes.map((n) => (
              <li key={n.note_id}>
                <Link
                  className="fk-list-link"
                  href={`${FEEDBACK_ROUTES.admin}?type=${shownType}&status=${shownStatus}&open=${n.note_id}`}
                >
                  <span className="fk-badge">{n.kind_word}</span>
                  <span className="fk-list-name">
                    {n.body.slice(0, 80)}
                    {n.body.length > 80 ? '…' : ''}
                  </span>
                  <span className={`fk-badge fk-status-${n.status}`}>{n.status_word}</span>
                  <span className="fk-sub">
                    {[
                      n.person_name,
                      n.screen_name,
                      when(n.created_at),
                      n.has_image ? 'has a picture' : '',
                    ]
                      .filter(Boolean)
                      .join(' · ')}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}

      {opened && (
        <section className="fk-card" id="opened">
          <div className="fk-card-head">
            <h2>{`${opened.kind_word} from ${opened.person_name ?? 'someone'}`}</h2>
            <Link
              className="fk-tab"
              href={`${FEEDBACK_ROUTES.admin}?type=${shownType}&status=${shownStatus}`}
            >
              Close
            </Link>
          </div>

          <p className="fk-body">{opened.body}</p>

          <dl className="fk-facts">
            <dt>Who</dt>
            <dd>
              {opened.person_name ?? 'Not recorded'}
              {opened.access_word ? ` · ${opened.access_word} at the time` : ''}
            </dd>
            <dt>Screen</dt>
            <dd>
              {opened.screen_name ?? 'Not recorded'}
              {opened.path ? ` (${opened.path})` : ''}
            </dd>
            <dt>Sent</dt>
            <dd>{when(opened.created_at)}</dd>
            <dt>Theme</dt>
            <dd>
              {opened.theme === 'dark' ? 'Dark' : opened.theme === 'light' ? 'Light' : 'Not recorded'}
            </dd>
            <dt>Browser</dt>
            <dd className="fk-agent">{opened.user_agent ?? 'Not recorded'}</dd>
            <dt>Where it has got to</dt>
            <dd>
              {opened.status_word}
              {opened.status_changed_by_name ? ` · set by ${opened.status_changed_by_name}` : ''}
              {opened.status_changed_at ? ` · ${when(opened.status_changed_at)}` : ''}
            </dd>
          </dl>

          {FEEDBACK_IMAGES &&
            opened.has_image &&
            (imageUrl ? (
              <div className="fk-preview">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={imageUrl} alt={`The picture sent with this note`} />
                <p className="fk-note">
                  This picture is kept privately. The link above stops working in five minutes.
                </p>
              </div>
            ) : (
              <p className="fk-dim-text">There is a picture, but it could not be opened.</p>
            ))}

          <form action={moveIt} className="fk-row-form">
            <input type="hidden" name="note_id" value={opened.note_id} />
            <label className="fk-label">
              Where it has got to
              <select name="status" defaultValue={opened.status}>
                {STATUSES.map((s) => (
                  <option key={s.key} value={s.key}>
                    {s.label}
                  </option>
                ))}
              </select>
            </label>
            <button type="submit" className="fk-button">
              Save
            </button>
          </form>

          <form action={removeIt} className="fk-row-form">
            <input type="hidden" name="note_id" value={opened.note_id} />
            <button className="fk-button fk-quiet" type="submit">
              Delete it, picture and all
            </button>
            <span className="fk-sub">
              The only certain way to get a client&rsquo;s details back out if somebody put them in.
            </span>
          </form>
        </section>
      )}
    </div>
  )
}
