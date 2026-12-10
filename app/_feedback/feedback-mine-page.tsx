import { feedbackClient, feedbackPerson } from './feedback-adapter'
import { when } from './feedback-when'

// What you have sent, and what happened to it.
//
// EVERYBODY GETS THIS SCREEN, and it shows exactly their own notes — not
// because this page filters, but because v_feedback_notes is security_invoker
// and the policy only hands somebody their own unless they run the place.
// Somebody at the lowest level opening this sees their own and nothing else
// even if this file were wrong.
//
// The point of it is the status: somebody who sends a bug and never hears
// anything stops sending bugs.

type Note = {
  note_id: string
  kind_word: string
  status: string
  status_word: string
  body: string
  screen_name: string | null
  created_at: string
}

export default async function FeedbackMinePage() {
  const person = await feedbackPerson()
  if (!person) {
    return <p className="fk-notice fk-error">You are signed in but not set up as a person yet.</p>
  }

  const supabase = await feedbackClient()
  const { data } = await supabase
    .from('v_feedback_notes')
    .select('*')
    .eq('is_mine', true)
    .order('created_at', { ascending: false })
  const notes = (data ?? []) as unknown as Note[]

  return (
    <div className="fk-page">
      <div className="fk-page-head">
        <h1>Feedback</h1>
        <p className="fk-lede">
          {notes.length
            ? `${notes.length} ${notes.length === 1 ? 'thing' : 'things'} you have sent, and where each one has got to.`
            : 'Nothing from you yet. Use the Feedback button in the corner of any screen.'}
        </p>
      </div>

      {notes.length === 0 ? (
        <section className="fk-card">
          <p className="fk-dim-text">You haven&rsquo;t sent anything yet.</p>
          <p className="fk-note">
            The Feedback button is in the corner of every screen. It remembers which screen you were
            on, so you don&rsquo;t have to describe it.
          </p>
        </section>
      ) : (
        <section className="fk-card">
          <div className="fk-card-head">
            <h2>What you&rsquo;ve sent</h2>
            <span className="fk-sub">Newest first</span>
          </div>
          <ul className="fk-list">
            {notes.map((n) => (
              <li key={n.note_id}>
                <span className="fk-badge">{n.kind_word}</span>
                <span className="fk-list-name">
                  {n.body.slice(0, 90)}
                  {n.body.length > 90 ? '…' : ''}
                </span>
                <span className={`fk-badge fk-status-${n.status}`}>{n.status_word}</span>
                <span className="fk-sub">
                  {[n.screen_name, when(n.created_at)].filter(Boolean).join(' · ')}
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  )
}
