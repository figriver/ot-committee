'use server'

// Moving an item along, replying to it, recording a fix and judging one.
//
// EVERY ACTION CHECKS WHO IS ASKING, not just that somebody is. A server action
// can be posted to any page, so being reachable only from an owners' screen is
// not a check — and the one action here that is deliberately open to everybody
// (replying) is exactly the one that needs its own rule, because the person who
// raised a note may answer on it and nobody else may.
//
// These run as the signed-in person, through the adapter's client. NO SERVICE
// KEY: the policies the v2 migration installs are what decide, and a service key
// walks straight past them. An app that has to use one puts the rule back in
// code with `mayReadThread` from feedback-thread-write.ts — which is why that
// function exists even though the kit itself does not need it.

import { revalidatePath } from 'next/cache'
import { feedbackClient, feedbackPerson, FEEDBACK_ROUTES } from './feedback-adapter'
import {
  FEEDBACK_STATUSES,
  fromStored,
  kindFromStored,
  statusWord,
  toStored,
  type FeedbackStatus,
} from './feedback-status'
import {
  addReply as addReplyToThread,
  deleteReply as deleteReplyFromThread,
  isMissingTable,
  judgeFixProof,
  notePatchForStatus,
  postStatusLine,
  submitFixProof,
} from './feedback-thread-write'

export type ActionAnswer = { ok: boolean; message: string }

const isStatus = (s: string): s is FeedbackStatus =>
  FEEDBACK_STATUSES.some((x) => x.key === s)

const NOT_SIGNED_IN: ActionAnswer = {
  ok: false,
  message: 'You are signed in but not set up as a person yet.',
}

/** Whether the v2 migration has landed, asked of the database rather than assumed. */
async function schemaIsMigrated(
  supabase: Awaited<ReturnType<typeof feedbackClient>>,
): Promise<boolean> {
  const { error } = await supabase.from('feedback_replies').select('id').limit(1)
  return !isMissingTable(error)
}

function touched() {
  for (const path of Object.values(FEEDBACK_ROUTES)) revalidatePath(path)
}

export async function setItemStatus(formData: FormData): Promise<ActionAnswer> {
  const person = await feedbackPerson()
  if (!person) return NOT_SIGNED_IN
  if (!person.isOwner) return { ok: false, message: 'Only an owner can move an item.' }

  const noteId = String(formData.get('note_id') ?? '')
  const wanted = String(formData.get('status') ?? '')
  const handledNote = String(formData.get('handled_note') ?? '').trim()
  if (!noteId || !isStatus(wanted)) return { ok: false, message: 'That is not a status.' }

  const supabase = await feedbackClient()
  const migrated = await schemaIsMigrated(supabase)

  const stored = toStored(wanted, migrated)
  if (stored === null) {
    return {
      ok: false,
      message: `"${statusWord(wanted)}" needs the feedback v2 database change.`,
    }
  }

  const { data: note, error: readError } = await supabase
    .from('feedback_notes')
    .select('kind, status')
    .eq('id', noteId)
    .maybeSingle()
  if (readError) return { ok: false, message: readError.message }
  if (!note) return { ok: false, message: 'That item is not there any more.' }

  // The same two rules the CHECKs enforce, said here so somebody gets a sentence
  // rather than a constraint violation.
  if (wanted === 'cant_reproduce' && kindFromStored(note.kind as string) !== 'bug') {
    return { ok: false, message: "Only a bug can be Can't reproduce." }
  }
  if (wanted === 'handled_another_way' && !handledNote) {
    return { ok: false, message: 'Say in one line how it was handled.' }
  }

  const patch = notePatchForStatus({
    stored,
    wanted,
    handledNote,
    userId: person.personId,
    migrated,
    now: new Date().toISOString(),
  })

  const { error } = await supabase.from('feedback_notes').update(patch).eq('id', noteId)
  if (error) return { ok: false, message: error.message }

  const was = statusWord(fromStored(note.status as string))
  await postStatusLine(supabase, {
    noteId,
    orgId: person.organizationId,
    authorId: person.personId,
    body: `Moved from ${was} to ${statusWord(wanted)}.`,
  })

  touched()
  return { ok: true, message: `Moved to ${statusWord(wanted)}.` }
}

/**
 * A reply, from either side of the conversation.
 *
 * NOT owner-only, deliberately: the whole point of a thread is that the person
 * who raised the note can answer. Which is exactly why it needs its own rule
 * rather than none.
 */
export async function addReply(formData: FormData): Promise<ActionAnswer> {
  const person = await feedbackPerson()
  if (!person) return NOT_SIGNED_IN

  const noteId = String(formData.get('note_id') ?? '')
  if (!noteId) return { ok: false, message: 'Which item?' }

  const supabase = await feedbackClient()
  const answer = await addReplyToThread(supabase, {
    noteId,
    orgId: person.organizationId,
    authorId: person.personId,
    role: person.isOwner ? 'admin' : 'member',
    body: String(formData.get('body') ?? ''),
  })
  if (answer.ok) touched()
  return answer
}

export async function removeReply(formData: FormData): Promise<ActionAnswer> {
  const person = await feedbackPerson()
  if (!person) return NOT_SIGNED_IN

  const replyId = String(formData.get('reply_id') ?? '')
  if (!replyId) return { ok: false, message: 'Which reply?' }

  const supabase = await feedbackClient()
  const answer = await deleteReplyFromThread(supabase, {
    replyId,
    userId: person.personId,
    role: person.isOwner ? 'admin' : 'member',
  })
  if (answer.ok) touched()
  return answer
}

const BUCKET = 'feedback-images'
const MAX_IMAGE = 5 * 1024 * 1024
const MAX_IMAGES = 4

/**
 * Recording a shipped fix.
 *
 * Pictures go up FIRST: a proof row pointing at a file that failed to upload is
 * worse than no row, and the upload is the part that can fail slowly.
 */
export async function recordFix(formData: FormData): Promise<ActionAnswer> {
  const person = await feedbackPerson()
  if (!person) return NOT_SIGNED_IN
  if (!person.isOwner) return { ok: false, message: 'Only an owner can record a fix.' }

  const noteId = String(formData.get('note_id') ?? '')
  if (!noteId) return { ok: false, message: 'Which item?' }

  const supabase = await feedbackClient()
  const { paths, failure } = await uploadFixImages(
    supabase,
    formData.getAll('images'),
    person.organizationId,
    person.personId,
  )
  if (failure) return { ok: false, message: failure }

  const liveUrl = String(formData.get('live_url') ?? '').trim()
  const release = String(formData.get('release') ?? '').trim()

  const answer = await submitFixProof(supabase, {
    noteId,
    orgId: person.organizationId,
    submittedBy: person.personId,
    explanation: String(formData.get('explanation') ?? ''),
    imagePaths: paths,
    liveUrl: liveUrl || null,
    release: release || null,
  })

  if (!answer.ok) {
    // Don't leave files in the bucket that nothing points at.
    if (paths.length) await supabase.storage.from(BUCKET).remove(paths)
    return answer
  }

  // A fix that has been shipped means somebody was working on it. Saying so here
  // saves moving the status by hand first, and it goes through the same patch
  // builder as every other status move, so handled_note cannot be left stranded.
  const { data: note } = await supabase
    .from('feedback_notes')
    .select('status')
    .eq('id', noteId)
    .maybeSingle()
  if (note && fromStored(note.status as string) !== 'doing') {
    const stored = toStored('doing', true)
    if (stored) {
      await supabase
        .from('feedback_notes')
        .update(
          notePatchForStatus({
            stored,
            wanted: 'doing',
            handledNote: null,
            userId: person.personId,
            migrated: true,
            now: new Date().toISOString(),
          }),
        )
        .eq('id', noteId)
    }
  }

  await postStatusLine(supabase, {
    noteId,
    orgId: person.organizationId,
    authorId: person.personId,
    body: 'A fix was recorded and is waiting for Good or Needs a tweak.',
  })

  touched()
  return answer
}

/**
 * The same checks the bubble's own upload makes — type, size, a sanitised name
 * and the organisation folder first, because the storage policies read that
 * folder to decide.
 */
async function uploadFixImages(
  supabase: Awaited<ReturnType<typeof feedbackClient>>,
  entries: FormDataEntryValue[],
  orgId: string | null,
  personId: string,
): Promise<{ paths: string[]; failure: string | null }> {
  const files = entries.filter(
    (e): e is File => typeof e !== 'string' && e instanceof File && e.size > 0,
  )
  if (files.length === 0) return { paths: [], failure: null }
  if (files.length > MAX_IMAGES) {
    return { paths: [], failure: `Up to ${MAX_IMAGES} pictures, please.` }
  }

  const paths: string[] = []
  const giveUp = async (why: string) => {
    if (paths.length) await supabase.storage.from(BUCKET).remove(paths)
    return { paths: [] as string[], failure: why }
  }

  for (const file of files) {
    if (file.size > MAX_IMAGE) {
      return giveUp(`"${file.name}" is bigger than 5MB. Crop it and try again.`)
    }
    if (!file.type.startsWith('image/')) {
      return giveUp(`"${file.name}" is not a picture.`)
    }
    const folder = orgId ?? 'single'
    const safe = file.name.replace(/[^a-zA-Z0-9._-]/g, '-').slice(-60) || 'picture.png'
    const path = `${folder}/${personId}/fix-${Date.now()}-${paths.length}-${safe}`
    const { error } = await supabase.storage
      .from(BUCKET)
      .upload(path, file, { contentType: file.type, upsert: false })
    if (error) return giveUp(`That picture would not go up: ${error.message}`)
    paths.push(path)
  }
  return { paths, failure: null }
}

/**
 * The two buttons on the call list.
 *
 * Good  → the proof is accepted and the item is Done.
 * Tweak → the proof is set aside with a note saying what is wrong, and the item
 *         is plainly back to Doing. The note is a reply, so the next person
 *         reads WHY without having been on the call.
 */
export async function judgeFix(formData: FormData): Promise<ActionAnswer> {
  const person = await feedbackPerson()
  if (!person) return NOT_SIGNED_IN
  if (!person.isOwner) return { ok: false, message: 'Only an owner can review a fix.' }

  const noteId = String(formData.get('note_id') ?? '')
  const verdict = String(formData.get('verdict') ?? '')
  const note = String(formData.get('note') ?? '').trim()
  if (!noteId || (verdict !== 'good' && verdict !== 'tweak')) {
    return { ok: false, message: 'Press Good or Needs a tweak.' }
  }
  // A rejection with no reason is the thing that wastes the next person's
  // afternoon, so it is refused rather than allowed through empty.
  if (verdict === 'tweak' && !note) {
    return { ok: false, message: 'Say in one line what needs a tweak.' }
  }

  const supabase = await feedbackClient()
  const now = new Date().toISOString()

  const judged = await judgeFixProof(supabase, { noteId, verdict, userId: person.personId, now })
  if (!judged.ok || !judged.movesTo) return { ok: judged.ok, message: judged.message }

  const stored = toStored(judged.movesTo, true)
  if (!stored) return { ok: false, message: 'That status needs the feedback v2 database change.' }

  // Through the shared patch builder, which also clears handled_note. Moving a
  // note that was sitting on "Handled another way" straight to Done otherwise
  // leaves that line behind, and the CHECK refuses the row.
  const { error: statusError } = await supabase
    .from('feedback_notes')
    .update(
      notePatchForStatus({
        stored,
        wanted: judged.movesTo,
        handledNote: null,
        userId: person.personId,
        migrated: true,
        now,
      }),
    )
    .eq('id', noteId)
  if (statusError) return { ok: false, message: statusError.message }

  await postStatusLine(supabase, {
    noteId,
    orgId: person.organizationId,
    authorId: person.personId,
    body: verdict === 'good' ? 'Good — marked Done on the call.' : `Needs a tweak: ${note}`,
  })

  touched()
  return { ok: true, message: judged.message }
}
