// Loading the feedback items, their fix proofs and their threads.
//
// IT READS THE THREE VIEWS, NOT THE TABLES, and that is the whole design. The
// views are `security_invoker`, so row-level security answers "which of these
// may I see" and this file never decides it. The same read, run by somebody who
// raised two notes, hands back two notes; run by an owner, it hands back all of
// them. There is no filter here to get wrong.
//
// NO SERVICE KEY, for the same reason the adapter says so in capitals: a service
// key walks straight past the policies that are the only thing protecting other
// people's notes. An app that has to use one — because its people live somewhere
// the signed-in role cannot read — has to put the visibility rule back in code,
// and `mayReadThread` in feedback-thread-write.ts is that rule, written once.
//
// HOW IT BEHAVES BEFORE THE v2 MIGRATION. The notes exist from v1, so the list
// is real immediately; the proofs and replies do not, so those reads come back
// "no such table" and this answers `migrated: false` instead of throwing. The
// screens then say what is missing and whose decision it is, rather than showing
// an error page or — worse — an empty list that looks like good news.

import type { SupabaseClient } from '@supabase/supabase-js'
import { isMissingTable, type Reply } from './feedback-thread-write'
import {
  itemsFromNotes,
  type FeedbackItem,
  type FeedbackNoteRow,
  type FixProof,
} from './feedback-items'

/** The kit's private bucket. Proof pictures go in the same one as the notes'. */
const BUCKET = 'feedback-images'
/** Long enough to read a call list, short enough not to be a shareable URL. */
const SIGNED_FOR_SECONDS = 60 * 60

/** A reply with its author's name already on it, ready to render. */
export type ShownReply = Reply & { authorName: string | null }

export type FeedbackLoad = {
  items: FeedbackItem[]
  /** False until the v2 migration is applied: no proofs, no replies. */
  migrated: boolean
  /** Every note's thread, oldest first, keyed by note id. */
  threads: Map<string, ShownReply[]>
  /**
   * Signed, time-limited URLs for each proof picture, keyed by the stored path.
   * The bucket is private, so a path is not a link — and a signed URL is never
   * stored, because it would outlive its signature.
   */
  imageUrls: Map<string, string>
}

type ProofRow = {
  note_id: string
  explanation: string
  image_paths: string[] | null
  live_url: string | null
  release: string | null
  submitted_at: string
  submitted_by_name: string | null
  accepted_at: string | null
  rejected_at: string | null
}

type ReplyRow = {
  reply_id: string
  note_id: string
  author_id: string | null
  author_name: string | null
  body: string
  kind: string
  created_at: string
}

export async function loadFeedbackItems(
  supabase: SupabaseClient,
  opts: { images?: boolean } = {}
): Promise<FeedbackLoad> {
  const { data: noteRows, error: notesError } = await supabase
    .from('v_feedback_notes')
    .select('*')
    .order('created_at', { ascending: false })
  if (notesError) {
    throw new Error(`Could not read feedback notes: ${notesError.message}`)
  }

  const rows = (noteRows ?? []) as unknown as FeedbackNoteRow[]

  const { data: proofRows, error: proofError } = await supabase
    .from('v_feedback_fix_proofs')
    .select(
      'note_id, explanation, image_paths, live_url, release, submitted_at, submitted_by_name, accepted_at, rejected_at'
    )
    .order('submitted_at', { ascending: false })

  if (isMissingTable(proofError)) {
    return {
      items: itemsFromNotes(rows),
      migrated: false,
      threads: new Map(),
      imageUrls: new Map(),
    }
  }
  if (proofError) throw new Error(`Could not read fix proofs: ${proofError.message}`)

  // Newest proof per note wins: a second one is a re-submission after "Needs a
  // tweak", and it is the new one the room is being asked about.
  const proofs = new Map<string, FixProof>()
  for (const p of (proofRows ?? []) as ProofRow[]) {
    if (proofs.has(p.note_id)) continue
    proofs.set(p.note_id, {
      explanation: p.explanation,
      imagePaths: p.image_paths ?? [],
      liveUrl: p.live_url,
      release: p.release,
      submittedAt: p.submitted_at,
      submittedBy: p.submitted_by_name,
      acceptedAt: p.accepted_at,
      rejectedAt: p.rejected_at,
    })
  }

  // Every thread in ONE read rather than one per item: a list shows a dozen-odd
  // cards and a query each would be an N+1 that grows with use.
  const { data: replyRows, error: replyError } = await supabase
    .from('v_feedback_replies')
    .select('reply_id, note_id, author_id, author_name, body, kind, created_at')
    .order('created_at', { ascending: true })
  if (replyError && !isMissingTable(replyError)) {
    throw new Error(`Could not read replies: ${replyError.message}`)
  }

  const threads = new Map<string, ShownReply[]>()
  const replyCounts = new Map<string, number>()
  for (const r of (replyRows ?? []) as ReplyRow[]) {
    const list = threads.get(r.note_id) ?? []
    list.push({
      id: r.reply_id,
      noteId: r.note_id,
      authorId: r.author_id,
      body: r.body,
      kind: r.kind === 'status_change' ? 'status_change' : 'person',
      createdAt: r.created_at,
      authorName: r.author_name,
    })
    threads.set(r.note_id, list)
    // What the card's "2 replies" counts is what somebody SAID. The lines the
    // system writes when a status moves are in the thread but are not replies,
    // and counting them would make every status change look like an answer.
    if (r.kind !== 'status_change') {
      replyCounts.set(r.note_id, (replyCounts.get(r.note_id) ?? 0) + 1)
    }
  }

  const imageUrls =
    opts.images === false
      ? new Map<string, string>()
      : await signImages(supabase, [...proofs.values()].flatMap((p) => p.imagePaths))

  return {
    items: itemsFromNotes(rows, { proofs, replyCounts }),
    migrated: true,
    threads,
    imageUrls,
  }
}

/**
 * Signed URLs for the proof pictures.
 *
 * The bucket is private, which is the point — a bug report's screenshot can
 * hold anything that was on the screen. A failure to sign is not a failure of
 * the page: the picture is simply not shown and the screen says how many it
 * could not open, rather than rendering a broken image.
 */
async function signImages(
  supabase: SupabaseClient,
  paths: string[]
): Promise<Map<string, string>> {
  const out = new Map<string, string>()
  const wanted = [...new Set(paths)]
  if (wanted.length === 0) return out

  const { data, error } = await supabase.storage
    .from(BUCKET)
    .createSignedUrls(wanted, SIGNED_FOR_SECONDS)
  if (error || !data) return out
  for (const row of data) {
    if (row.signedUrl && row.path) out.set(row.path, row.signedUrl)
  }
  return out
}

/** One note, for the screen the person who raised it reads. */
export async function loadOneFeedbackItem(
  supabase: SupabaseClient,
  noteId: string,
  opts: { images?: boolean } = {}
): Promise<{
  item: FeedbackItem
  thread: ShownReply[]
  imageUrls: Map<string, string>
  migrated: boolean
} | null> {
  // No permission check here and none needed: the views are security_invoker,
  // so a note this person may not see simply is not in what comes back.
  const load = await loadFeedbackItems(supabase, opts)
  const item = load.items.find((i) => i.id === noteId)
  if (!item) return null
  return {
    item,
    thread: load.threads.get(noteId) ?? [],
    imageUrls: load.imageUrls,
    migrated: load.migrated,
  }
}
