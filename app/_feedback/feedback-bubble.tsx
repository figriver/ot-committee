'use client'

import { useEffect, useRef, useState } from 'react'
import { sendFeedback } from './feedback-actions'

// The bubble, on every screen inside the app, for everybody signed in.
// Somebody at the lowest level hitting something broken is exactly who this is
// for.
//
// WHY THIS IS A CLIENT COMPONENT AND NOT A LINK TO A PAGE. Three of the things
// a note carries are only knowable in the browser: which theme is actually
// painted, what the browser is, and — the useful one — where the person was
// standing when they pressed it. Send them to a page to report a bug and the
// page they were on is the first thing lost.
//
// NO "CAPTURE THIS SCREEN", and that is a decision rather than a gap. A page
// cannot photograph itself: the browser's own screen-share prompt is alarming
// on a bug report, and a library that re-draws the page into a canvas produces
// an approximation that gets fonts, SVGs and anything scrolled wrong — a
// picture that does not match what the person saw is worse than no picture at
// all. Paste does the job in one keystroke, and the box says so.
//
// EVERY CLASS HERE STARTS fk-. The kit brings its own layout so it looks the
// same in nine apps; the colours come from the app, through the six variables
// in css/feedback.css. Nothing here names a colour.

const KINDS = [
  { value: 'bug', label: 'Bug', hint: 'Something is broken or wrong' },
  { value: 'idea', label: 'Idea', hint: 'Something you would like' },
] as const

export function FeedbackBubble({
  screenName,
  withPictures = true,
}: {
  screenName: string
  withPictures?: boolean
}) {
  const [open, setOpen] = useState(false)
  const [kind, setKind] = useState<'bug' | 'idea'>('bug')
  const [image, setImage] = useState<File | null>(null)
  const [preview, setPreview] = useState<string | null>(null)
  const [sending, setSending] = useState(false)
  const [said, setSaid] = useState<{ ok: boolean; message: string } | null>(null)
  const [pasteKey, setPasteKey] = useState('Ctrl+V')
  const box = useRef<HTMLTextAreaElement>(null)

  // What the browser knows and the server cannot: the theme actually painted,
  // not the one stored. Somebody on "follow my computer" has no stored theme at
  // all, and that is the commonest case.
  //
  // Reads the three ways the Fig River apps mark dark — data-theme, a .dark
  // class, and the system setting — so the kit answers correctly in all of
  // them without being told which this app uses.
  function paintedTheme() {
    if (typeof document === 'undefined') return 'light'
    const root = document.documentElement
    const set = root.getAttribute('data-theme')
    if (set === 'dark' || set === 'light') return set
    if (root.classList.contains('dark')) return 'dark'
    return window.matchMedia?.('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'
  }

  // In an effect, not in the render: a client component is rendered on the
  // server first, where there is no navigator, and reading it during render
  // crashes the page rather than the panel.
  useEffect(() => {
    const mac = /Mac|iPhone|iPad/.test(navigator.userAgent)
    setPasteKey(mac ? '⌘V' : 'Ctrl+V')
  }, [])

  useEffect(() => {
    if (open) box.current?.focus()
  }, [open])

  // Escape closes it, like every other panel.
  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open])

  useEffect(() => {
    if (!image) {
      setPreview(null)
      return
    }
    const url = URL.createObjectURL(image)
    setPreview(url)
    return () => URL.revokeObjectURL(url)
  }, [image])

  // Paste is the whole point of leaving "capture this screen" out: every
  // computer has a screenshot key, and this turns the clipboard into the
  // attachment without anybody choosing a file.
  function onPaste(e: React.ClipboardEvent) {
    if (!withPictures) return
    const file = Array.from(e.clipboardData.files).find((f) => f.type.startsWith('image/'))
    if (file) {
      setImage(file)
      e.preventDefault()
    }
  }

  async function submit(formData: FormData) {
    setSending(true)
    setSaid(null)
    formData.set('kind', kind)
    formData.set('path', window.location.pathname + window.location.search)
    formData.set('screen_name', screenName)
    formData.set('theme', paintedTheme())
    formData.set('user_agent', navigator.userAgent)
    if (image) formData.set('image', image)
    const answer = await sendFeedback(formData)
    setSending(false)
    setSaid(answer)
    if (answer.ok) {
      setImage(null)
      if (box.current) box.current.value = ''
      setKind('bug')
    }
  }

  if (!open) {
    return (
      <button type="button" className="fk-bubble" onClick={() => setOpen(true)}>
        <span aria-hidden="true">💬</span>
        <span className="fk-bubble-word">Feedback</span>
      </button>
    )
  }

  return (
    <div className="fk-panel" role="dialog" aria-label="Send feedback">
      <div className="fk-head">
        <strong>Tell us about this screen</strong>
        <button type="button" className="fk-button fk-quiet fk-small" onClick={() => setOpen(false)}>
          Close
        </button>
      </div>

      <form action={submit} className="fk-form">
        <fieldset className="fk-field">
          <legend>What is it?</legend>
          <div className="fk-choices">
            {KINDS.map((k) => (
              <label key={k.value} className="fk-tick">
                <input
                  type="radio"
                  name="kind_choice"
                  value={k.value}
                  checked={kind === k.value}
                  onChange={() => setKind(k.value)}
                />
                <span className="fk-tick-word">{k.label}</span>
                <span className="fk-sub">{k.hint}</span>
              </label>
            ))}
          </div>
        </fieldset>

        <label className="fk-label">
          {kind === 'bug' ? 'What happened?' : 'What would you like?'}
          <textarea
            ref={box}
            name="body"
            rows={5}
            required
            maxLength={4000}
            onPaste={onPaste}
            placeholder={
              kind === 'bug'
                ? 'What you did, and what happened instead.'
                : 'What you would like to be able to do.'
            }
          />
        </label>

        {/* The one line that does the only job a screen can do here. It cannot
            stop anybody typing somebody's email; it can make sure nobody can
            say they were never told.

            REWORDED FOR THIS APP (Fig, 2026-12-10). The kit says "client phone
            numbers or emails", which is right in the Client Delivery Tracker it
            came from. THIS APP HAS NO CLIENTS — it has members of the CC
            Nashville OT Committee — so a warning about clients is a warning
            about nobody, and the one person it needs to stop is the one about
            to type a fellow member's mobile number into the box. The kit's own
            README is clear that this sentence is the whole of the defence, so
            it has to name the people it is actually defending.

            The second of the two kit lines this app changes; the other is in
            feedback-mount.tsx. Both are recorded in
            docs/run-report-2026-12-10.md. */}
        <p className="fk-note">
          <strong>Please don&rsquo;t include anyone&rsquo;s phone number or email.</strong>
          {withPictures ? (
            <>
              {' '}
              Take a screenshot the usual way and press {pasteKey} in the box above to attach it, or
              choose a file below.
            </>
          ) : null}
        </p>

        {withPictures && (
          <label className="fk-label">
            A picture, if it helps
            <input
              type="file"
              accept="image/png,image/jpeg,image/gif,image/webp"
              onChange={(e) => setImage(e.target.files?.[0] ?? null)}
            />
          </label>
        )}

        {preview && (
          <div className="fk-preview">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={preview} alt="The picture you are about to send" />
            <button
              type="button"
              className="fk-button fk-quiet fk-small"
              onClick={() => setImage(null)}
            >
              Take the picture off
            </button>
          </div>
        )}

        <button type="submit" className="fk-button" disabled={sending}>
          {sending ? 'Sending…' : 'Send it'}
        </button>
      </form>

      {said && <p className={said.ok ? 'fk-notice fk-done' : 'fk-notice fk-error'}>{said.message}</p>}
    </div>
  )
}
