/**
 * The ONE writer of `feedback_replies` and `feedback_fix_proofs`, and the ONE
 * place that decides who may read or add to a note's thread.
 *
 * WHY A SEAM AND NOT JUST THE TWO INSERTS. Both tables are append-only free
 * text, and both are read by the person who raised the note as well as by
 * whoever runs the place. The repo already works this way for every table of
 * that shape: one file writes it, and a test scans the tree and fails if a
 * second writer appears. NEDC OS, where this was built, has that scan as
 * `lib/feedback-thread-write.test.ts`; an app installing the kit wants its own,
 * and `CHECKS.md` asks for it.
 *
 * WHY THE VISIBILITY RULE IS IN CODE HERE AND NOT ONLY IN RLS. The migration
 * carries RLS policies saying exactly this — owner, or the person whose note it
 * is — and those are what protect the tables from a signed-in browser. But
 * these screens read and write with `createAdminClient()`, the service role,
 * because they have to resolve names out of `auth.users` (the kit's own note
 * explains why). A service key walks straight past RLS. So the policy is the
 * fence and `mayReadThread` is the gate: both say the same sentence, and
 * neither is load-bearing on its own.
 *
 * WHERE THIS IS HEADED. `standards/in-app-messaging.md` says a feedback note IS
 * a conversation and that replies belong in `messages` alongside
 * `conversations`, `message_mentions` and `message_reads`. None of that is
 * built in any Fig River system yet. These rows are deliberately narrow — an
 * author, a body, and a kind saying whether a person wrote it or the OS
 * recorded a status change — so they can be backfilled into `messages` when
 * messaging Phase 1 lands, rather than migrated out of a shape that guessed.
 */

import type { FeedbackStatus } from "./feedback-status";

/**
 * "That table is not there yet", which here means the kit's v2 migration
 * (feedback_action_items) has not been applied.
 *
 * THERE ARE TWO CODES AND ONLY ONE OF THEM EVER ARRIVES. Postgres raises
 * `42P01` (undefined_table) for raw SQL — which is what `db query` returns and
 * what this repo's migrations and proofs see. But these screens go through
 * PostgREST, which answers its OWN code, **`PGRST205`**, with the message
 * "Could not find the table 'public.feedback_replies' in the schema cache".
 * Measured against live, not assumed.
 *
 * Getting this wrong is not a small thing, and it is why this is a function
 * rather than a constant compared inline. Every screen built ahead of this
 * migration decides whether to degrade gracefully or throw by asking this
 * question, so a predicate that is never true turns all of that careful
 * "say what is missing" behaviour into a 500 — which is exactly what it did:
 * `/todos` answered 500 on the preview, and the two admin screens would have
 * too. Nothing caught it earlier because the only login on this machine is a
 * member, and a member is turned away BEFORE any of these reads run.
 *
 * `42P01` is kept because it is the right answer for the same question asked
 * over SQL, and because older PostgREST did pass it through.
 */
export const UNDEFINED_TABLE = "42P01";
export const POSTGREST_MISSING_TABLE = "PGRST205";

export function isMissingTable(error: { code?: string; message?: string } | null): boolean {
  if (!error) return false;
  if (error.code === POSTGREST_MISSING_TABLE || error.code === UNDEFINED_TABLE) return true;
  // Last resort, for a PostgREST version that changes its code again. Narrow
  // on purpose: it must not swallow a permission error or a typo in a column.
  return /could not find the table/i.test(error.message ?? "");
}

/**
 * Just enough Supabase shape to call, so the unit tests can pass a small fake
 * instead of a client. The real argument is always `createAdminClient()`.
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Db = { from: (table: string) => any };

export type ThreadRole = "admin" | "member";

export type Reply = {
  id: string;
  noteId: string;
  authorId: string | null;
  body: string;
  kind: "person" | "status_change";
  createdAt: string;
};

export type WriteAnswer = { ok: boolean; message: string };

/** The two outcomes of a review on the call list. */
export type Verdict = "good" | "tweak";

/**
 * May this person see this note's thread at all?
 *
 * Whoever runs the place sees everything. Everybody else sees the threads of
 * the notes they raised themselves, and nothing else — the same sentence the
 * notes' own policies have carried since the kit went in, applied to a second
 * table. Answering `false` for a note that is not there is deliberate: "it
 * does not exist" and "it is not yours" are the same answer to someone who may
 * not see it, and telling the two apart is how an id becomes a probe.
 */
export async function mayReadThread(
  db: Db,
  noteId: string,
  userId: string,
  role: ThreadRole
): Promise<boolean> {
  if (role === "admin") return true;
  const { data, error } = await db
    .from("feedback_notes")
    .select("person_id")
    .eq("id", noteId)
    .maybeSingle();
  if (error || !data) return false;
  return data.person_id === userId;
}

/**
 * The patch that moves a note's status.
 *
 * BOTH callers use this, and that is the point. `handled_note` has a CHECK with
 * two directions: "Handled another way" must carry a line, and every other
 * status must carry none. So a status move that forgets to clear the note is
 * refused by the database with a 23514 naming a constraint rather than a row.
 * The call list's Good / Needs a tweak buttons move a status too, and when they
 * were written separately they forgot exactly that — which is why there is one
 * function instead of two patches that look similar.
 */
export function notePatchForStatus(args: {
  stored: string;
  wanted: FeedbackStatus;
  handledNote: string | null;
  userId: string;
  migrated: boolean;
  now: string;
}): Record<string, unknown> {
  const patch: Record<string, unknown> = {
    status: args.stored,
    status_changed_at: args.now,
    status_changed_by: args.userId,
  };
  // The column only exists after the migration; setting it before would be a
  // 42703 on a perfectly good status move.
  if (args.migrated) {
    patch.handled_note =
      args.wanted === "handled_another_way" ? args.handledNote : null;
  }
  return patch;
}

/**
 * Somebody typing into a note's thread.
 *
 * The caller passes the role it has already established; this function does
 * not trust the note id alone. A member replying to a note they did not raise
 * is refused here, because the service-role client would otherwise let it
 * through — the RLS policy that would have stopped it is not consulted.
 */
export async function addReply(
  db: Db,
  args: {
    noteId: string;
    orgId: string | null;
    authorId: string;
    role: ThreadRole;
    body: string;
  }
): Promise<WriteAnswer> {
  const body = args.body.trim();
  if (!body) return { ok: false, message: "Write something first." };
  if (body.length > 4000) {
    return { ok: false, message: "That is longer than a reply can be (4,000 characters)." };
  }

  const allowed = await mayReadThread(db, args.noteId, args.authorId, args.role);
  if (!allowed) return { ok: false, message: "That is not your note." };

  const { error } = await db.from("feedback_replies").insert({
    note_id: args.noteId,
    organization_id: args.orgId,
    author_id: args.authorId,
    body,
    kind: "person",
  });
  if (error) {
    if (isMissingTable(error)) {
      return {
        ok: false,
        message: "Replies need the feedback v2 database change, which has not been applied yet.",
      };
    }
    return { ok: false, message: error.message };
  }
  return { ok: true, message: "Added." };
}

/**
 * The line the standard asks for: "each change posts a line in the thread."
 *
 * Best-effort on purpose. Before the migration there is no thread to post
 * into, and a status change that WORKED must never be reported as failed
 * because its narration had nowhere to go. Anything other than "no such table"
 * is logged, because that one would be a real fault hiding.
 */
export async function postStatusLine(
  db: Db,
  args: { noteId: string; orgId: string | null; authorId: string; body: string }
): Promise<void> {
  const { error } = await db.from("feedback_replies").insert({
    note_id: args.noteId,
    organization_id: args.orgId,
    author_id: args.authorId,
    body: args.body,
    kind: "status_change",
  });
  if (error && !isMissingTable(error)) {
    console.error("feedback: could not post the status line", error.message);
  }
}

/**
 * A reply, taken back off.
 *
 * Free text is where a client's phone number or email lands by accident, which
 * is the same reason the notes themselves can be deleted. Only whoever runs the
 * place, or the person who wrote the reply, may remove one — and a status line
 * the OS wrote is nobody's to delete, because it is the record of what
 * happened rather than something somebody said.
 */
export async function deleteReply(
  db: Db,
  args: { replyId: string; userId: string; role: ThreadRole }
): Promise<WriteAnswer> {
  const { data: reply, error: readError } = await db
    .from("feedback_replies")
    .select("id, author_id, kind")
    .eq("id", args.replyId)
    .maybeSingle();
  if (readError) {
    if (isMissingTable(readError)) {
      return { ok: false, message: "Replies need the feedback v2 database change." };
    }
    return { ok: false, message: readError.message };
  }
  if (!reply) return { ok: false, message: "That reply is not there any more." };
  if (reply.kind === "status_change") {
    return { ok: false, message: "That line is the record of a status change, not a reply." };
  }
  if (args.role !== "admin" && reply.author_id !== args.userId) {
    return { ok: false, message: "That is not your reply." };
  }

  const { error } = await db.from("feedback_replies").delete().eq("id", args.replyId);
  if (error) return { ok: false, message: error.message };
  return { ok: true, message: "Taken off." };
}

/**
 * A shipped fix, offered for review.
 *
 * This is what makes the call list's lead group reachable. Everything the
 * queued task asked for is here and nothing is optional-by-accident: the plain
 * words are required, and a fix with no live link and no release is allowed
 * but says so on the screen rather than being refused — a fix to a thing that
 * never had a URL is a real case.
 *
 * `imagePaths` are paths in the private bucket, never URLs: a stored URL
 * outlives its signature and starts answering 400 a week later.
 */
export async function submitFixProof(
  db: Db,
  args: {
    noteId: string;
    orgId: string | null;
    submittedBy: string;
    explanation: string;
    imagePaths: string[];
    liveUrl: string | null;
    release: string | null;
  }
): Promise<WriteAnswer & { proofId?: string }> {
  const explanation = args.explanation.trim();
  if (!explanation) {
    return { ok: false, message: "Say in plain words what was wrong and what changed." };
  }
  if (args.liveUrl && !/^https?:\/\//i.test(args.liveUrl)) {
    return { ok: false, message: "A live link has to start with http:// or https://." };
  }

  const { data, error } = await db
    .from("feedback_fix_proofs")
    .insert({
      note_id: args.noteId,
      organization_id: args.orgId,
      explanation,
      image_paths: args.imagePaths,
      live_url: args.liveUrl,
      release: args.release,
      submitted_by: args.submittedBy,
    })
    .select("id")
    .maybeSingle();

  if (error) {
    if (isMissingTable(error)) {
      return {
        ok: false,
        message:
          "Recording a fix needs the feedback v2 database change, which has not been applied yet.",
      };
    }
    return { ok: false, message: error.message };
  }
  return { ok: true, message: "Recorded, and it is on the call list.", proofId: data?.id };
}

/**
 * Good, or Needs a tweak — the verdict on the newest unjudged fix.
 *
 * Returns the status the note should move to, rather than moving it: the note
 * is `feedback_notes`, which is not this seam's table, and two files writing
 * one row is the thing the seams exist to stop.
 */
export async function judgeFixProof(
  db: Db,
  args: { noteId: string; verdict: Verdict; userId: string; now: string }
): Promise<WriteAnswer & { movesTo?: FeedbackStatus }> {
  const { data: proof, error: proofError } = await db
    .from("feedback_fix_proofs")
    .select("id")
    .eq("note_id", args.noteId)
    .is("accepted_at", null)
    .is("rejected_at", null)
    .order("submitted_at", { ascending: false })
    .limit(1)
    .maybeSingle();

  if (proofError) {
    if (isMissingTable(proofError)) {
      return {
        ok: false,
        message:
          "Reviewing a fix needs the feedback v2 database change, which has not been applied yet.",
      };
    }
    return { ok: false, message: proofError.message };
  }
  if (!proof) return { ok: false, message: "There is no fix waiting on this one." };

  const patch =
    args.verdict === "good"
      ? { accepted_at: args.now, accepted_by: args.userId }
      : { rejected_at: args.now, rejected_by: args.userId };

  const { error } = await db.from("feedback_fix_proofs").update(patch).eq("id", proof.id);
  if (error) return { ok: false, message: error.message };

  return {
    ok: true,
    message: args.verdict === "good" ? "Marked Done." : "Sent back to Doing with your note.",
    movesTo: args.verdict === "good" ? "done" : "doing",
  };
}

/**
 * One note's thread, oldest first, because a conversation reads downwards.
 *
 * Answers an empty list when the table is not there yet, so a screen built
 * ahead of its migration shows "no replies" rather than an error page.
 */
export async function loadThread(
  db: Db,
  noteId: string
): Promise<{ replies: Reply[]; migrated: boolean }> {
  const { data, error } = await db
    .from("feedback_replies")
    .select("id, note_id, author_id, body, kind, created_at")
    .eq("note_id", noteId)
    .order("created_at", { ascending: true });

  if (error) {
    if (isMissingTable(error)) return { replies: [], migrated: false };
    throw new Error(`Could not read the thread: ${error.message}`);
  }

  const replies: Reply[] = (data ?? []).map(
    (r: {
      id: string;
      note_id: string;
      author_id: string | null;
      body: string;
      kind: string;
      created_at: string;
    }) => ({
      id: r.id,
      noteId: r.note_id,
      authorId: r.author_id,
      body: r.body,
      kind: r.kind === "status_change" ? "status_change" : "person",
      createdAt: r.created_at,
    })
  );
  return { replies, migrated: true };
}
