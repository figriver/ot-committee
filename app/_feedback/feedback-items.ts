/**
 * ONE list of feedback and action items, across sources.
 *
 * Today there is one source — the in-app bubble's `feedback_notes` — and the
 * task that asked for this screen is explicit that it must be "built so Jim's
 * brief items and call recordings can drop in later as other sources". So the
 * shape of the list is decided HERE, by a type, and a source is a function
 * that returns that type. Adding a second source is a second mapper and a
 * second call; it is never a second screen, a second status vocabulary or a
 * second idea of what "who raised it" means.
 *
 * The status and kind words are not this file's business — they are
 * `feedback-status.ts`, which both screens and the migration read.
 */

import {
  fromStored,
  kindFromStored,
  type FeedbackKind,
  type FeedbackStatus,
} from "./feedback-status";

export type FeedbackSource = "in_app" | "jim_brief" | "call_recording";

export const SOURCE_WORD: Record<FeedbackSource, string> = {
  in_app: "In-app",
  jim_brief: "Jim's brief",
  call_recording: "Call recording",
};

/**
 * Where the item is about. `href` is the page itself, so the item is a way in
 * rather than a label — the rule that anything shown either edits in place
 * or clicks through to where it is edited.
 */
export type FeedbackWhere = { label: string; href: string | null };

/** A fix, offered for review. Null until somebody has shipped one. */
export type FixProof = {
  /** Plain words: what was wrong and what changed. */
  explanation: string;
  /** Private-bucket paths; signed on render, never stored as URLs. */
  imagePaths: string[];
  /** Where to go and look at it working. */
  liveUrl: string | null;
  /** The release it shipped in — a commit, a deployment id, or both. */
  release: string | null;
  submittedAt: string;
  submittedBy: string | null;
  acceptedAt: string | null;
  /** Set when somebody pressed "Needs a tweak"; the note says what. */
  rejectedAt: string | null;
};

export type FeedbackItem = {
  id: string;
  source: FeedbackSource;
  kind: FeedbackKind | null;
  status: FeedbackStatus | null;
  /** The one-line note "Handled another way" carries. */
  handledNote: string | null;
  body: string;
  raisedBy: string | null;
  raisedAt: string;
  where: FeedbackWhere;
  proof: FixProof | null;
  replyCount: number;
};

/** The columns this mapper needs from `v_feedback_notes`. */
export type FeedbackNoteRow = {
  note_id: string;
  person_name: string | null;
  kind: string | null;
  status: string | null;
  body: string;
  path: string | null;
  screen_name: string | null;
  created_at: string;
  handled_note?: string | null;
};

/**
 * The in-app bubble's notes as items.
 *
 * `where` is the path the bubble recorded, which IS the destination — the
 * screen the person was looking at when they wrote it. No guessing and no
 * invented link: a note with no path says so and carries no href, which is the
 * third honest exit in the repo's editable-or-linked rule.
 */
export function itemsFromNotes(
  rows: FeedbackNoteRow[],
  extras: {
    proofs?: Map<string, FixProof>;
    replyCounts?: Map<string, number>;
  } = {}
): FeedbackItem[] {
  return rows.map((r) => ({
    id: r.note_id,
    source: "in_app" as const,
    kind: kindFromStored(r.kind),
    status: fromStored(r.status),
    handledNote: r.handled_note ?? null,
    body: r.body,
    raisedBy: r.person_name,
    raisedAt: r.created_at,
    where: {
      label: r.screen_name ?? r.path ?? "Not recorded",
      href: r.path && r.path.startsWith("/") ? r.path : null,
    },
    proof: extras.proofs?.get(r.note_id) ?? null,
    replyCount: extras.replyCounts?.get(r.note_id) ?? 0,
  }));
}

/**
 * A fix has been shipped and nobody has said Good or Needs a tweak yet.
 *
 * THIS IS WHY THERE IS NO EIGHTH STATUS WORD. The queued task asked for a
 * status "Fixed (ready for review)"; Fig's 2026-12-10 note replaced the
 * prompt's statuses with the standard's seven, which has no such word, and
 * said the call list's **Good** moves an item to Done while **Needs a tweak**
 * sends it back to Doing. Both hold only if "ready for review" is a state
 * DERIVED from the proof rather than stored on the note: an item with an
 * unjudged proof is waiting to be looked at, Good makes it Done, and Needs a
 * tweak clears the proof so it is plainly back to Doing with a note saying
 * why. Adding a word would have put the screen and the standard out of step
 * for every other system that later reads these rows.
 */
export function readyForReview(item: FeedbackItem): boolean {
  const p = item.proof;
  return Boolean(p && !p.acceptedAt && !p.rejectedAt);
}

export type CallGroupKey = "ready" | "bugs" | "ideas" | "questions";

export type CallGroup = {
  key: CallGroupKey;
  title: string;
  /** Said on the screen, so the group explains itself on a call. */
  blurb: string;
  items: FeedbackItem[];
};

/**
 * "Feedback to talk through" — the standard's call list.
 *
 * The standard groups every OPEN note into bugs waiting for an OK, ideas, and
 * questions waiting on somebody. The queued task also wanted a meeting-review
 * screen of fixed items, one by one, with Good and Needs a tweak. Fig merged
 * the two into this one screen, so the fixes awaiting a verdict lead — they
 * are the quickest to clear on a call and the only ones where somebody is
 * waiting on an answer from the room.
 *
 * An item appears in EXACTLY ONE group, first match wins, so working down the
 * screen cannot mean judging the same item twice.
 */
export function callList(items: FeedbackItem[]): CallGroup[] {
  const ready: FeedbackItem[] = [];
  const bugs: FeedbackItem[] = [];
  const ideas: FeedbackItem[] = [];
  const questions: FeedbackItem[] = [];

  for (const item of items) {
    if (readyForReview(item)) {
      ready.push(item);
      continue;
    }
    // Settled items are not talked through. A status we cannot read is left
    // out too: it is a data problem for the list screen, not a call item.
    if (!item.status || !isOpen(item.status)) continue;
    if (item.kind === "question") questions.push(item);
    else if (item.kind === "idea") ideas.push(item);
    else if (item.kind === "bug") bugs.push(item);
  }

  return [
    {
      key: "ready",
      title: "Fixed — ready for review",
      blurb: "Someone shipped a fix and is waiting for Good or Needs a tweak.",
      items: ready,
    },
    {
      key: "bugs",
      title: "Bugs waiting for an OK",
      blurb: "Still open and not yet planned or being worked on.",
      items: bugs,
    },
    { key: "ideas", title: "Ideas", blurb: "Open ideas, newest first.", items: ideas },
    {
      key: "questions",
      title: "Questions waiting on someone",
      blurb: "Open until the person asked, or an admin, answers them.",
      items: questions,
    },
  ];
}

function isOpen(status: FeedbackStatus): boolean {
  return status === "open" || status === "planned" || status === "doing";
}

/** How many items the call list actually holds, for the tile and the heading. */
export function callListCount(groups: CallGroup[]): number {
  return groups.reduce((n, g) => n + g.items.length, 0);
}
