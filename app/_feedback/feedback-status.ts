/**
 * The status and kind words for feedback, in ONE place.
 *
 * These are the words `standards/feedback-loop.md` fixes for every Fig River
 * system. Approved by Fig on 2026-12-10:
 *
 *   Open → Planned → Doing → Done | Handled another way | Won't do |
 *   Can't reproduce (bugs only)
 *
 * and three kinds: Bug, Idea, Question.
 *
 * WHY A MAPPING LAYER AND NOT JUST THE SEVEN WORDS. An app on kit v1 still has
 * the original four in its table (`new`, `planned`, `fixed`, `wont_do`), because
 * widening the CHECK is the v2 migration and applying it to live data is that
 * app's own decision, on its own schedule.
 * `fromStored` therefore reads BOTH vocabularies and answers in the new one,
 * so every screen shows the standard's words from the day it is installed
 * and keeps working, unchanged, the moment the migration lands. After it lands
 * the legacy arm simply stops matching anything — it is not a fallback that
 * rots, it is a rename that has not happened yet.
 *
 * `toStored` is the other direction and is deliberately NARROW: it answers
 * null for any word the live CHECK would refuse. A screen that cannot save a
 * status yet must find that out here, not from a 23514 at the database.
 */

export type FeedbackStatus =
  | "open"
  | "planned"
  | "doing"
  | "done"
  | "handled_another_way"
  | "wont_do"
  | "cant_reproduce";

export type FeedbackKind = "bug" | "idea" | "question";

export const FEEDBACK_STATUSES: readonly {
  key: FeedbackStatus;
  word: string;
  /** Still being worked, so it belongs on the open lists. */
  open: boolean;
  /** Bugs only, per the standard. */
  bugsOnly?: true;
  /** Carries a one-line note saying how, per the standard. */
  needsNote?: true;
}[] = [
  { key: "open", word: "Open", open: true },
  { key: "planned", word: "Planned", open: true },
  { key: "doing", word: "Doing", open: true },
  { key: "done", word: "Done", open: false },
  { key: "handled_another_way", word: "Handled another way", open: false, needsNote: true },
  { key: "wont_do", word: "Won't do", open: false },
  { key: "cant_reproduce", word: "Can't reproduce", open: false, bugsOnly: true },
] as const;

export const FEEDBACK_KINDS: readonly { key: FeedbackKind; word: string }[] = [
  { key: "bug", word: "Bug" },
  { key: "idea", word: "Idea" },
  { key: "question", word: "Question" },
] as const;

/** The four kit v1's CHECK admits, and what each becomes. */
const LEGACY_STATUS: Record<string, FeedbackStatus> = {
  new: "open",
  planned: "planned",
  fixed: "done",
  wont_do: "wont_do",
};

/** Which of the seven a v1 CHECK would still accept. */
const STORABLE_TODAY: Partial<Record<FeedbackStatus, string>> = {
  open: "new",
  planned: "planned",
  done: "fixed",
  wont_do: "wont_do",
};

const BY_KEY = new Map(FEEDBACK_STATUSES.map((s) => [s.key, s]));

/**
 * A stored status in the standard's vocabulary, from either the live words or
 * the ones the migration brings. Unknown text answers null rather than
 * guessing — an unreadable status is something to show as unreadable, never to
 * quietly round to "Open".
 */
export function fromStored(stored: string | null | undefined): FeedbackStatus | null {
  if (!stored) return null;
  const s = stored.trim().toLowerCase();
  if (BY_KEY.has(s as FeedbackStatus)) return s as FeedbackStatus;
  return LEGACY_STATUS[s] ?? null;
}

/**
 * What to write for a status, or null when the live CHECK would refuse it.
 *
 * Null is the honest answer for `doing`, `handled_another_way` and
 * `cant_reproduce` until the migration lands, and the screens say so rather
 * than offering a control that would throw.
 */
export function toStored(status: FeedbackStatus, migrated: boolean): string | null {
  if (migrated) return status;
  return STORABLE_TODAY[status] ?? null;
}

export function statusWord(status: FeedbackStatus | null): string {
  if (!status) return "Unreadable";
  return BY_KEY.get(status)?.word ?? "Unreadable";
}

export function isOpenStatus(status: FeedbackStatus | null): boolean {
  return status ? (BY_KEY.get(status)?.open ?? false) : false;
}

/**
 * The statuses a given kind may be moved to. Only "Can't reproduce" is
 * restricted, and only to bugs — the standard says so in as many words, and
 * here it is also a CHECK in the v2 migration, so the screen and the
 * database cannot disagree about it.
 */
export function statusesFor(kind: FeedbackKind | null): typeof FEEDBACK_STATUSES {
  if (kind === "bug") return FEEDBACK_STATUSES;
  return FEEDBACK_STATUSES.filter((s) => !s.bugsOnly) as unknown as typeof FEEDBACK_STATUSES;
}

const LEGACY_KIND = new Set(["bug", "idea"]);

export function kindFromStored(stored: string | null | undefined): FeedbackKind | null {
  if (!stored) return null;
  const k = stored.trim().toLowerCase();
  if (k === "bug" || k === "idea" || k === "question") return k;
  return null;
}

export function kindWord(kind: FeedbackKind | null): string {
  if (!kind) return "Unreadable";
  return FEEDBACK_KINDS.find((k) => k.key === kind)?.word ?? "Unreadable";
}

/** Whether a kind can be SENT today, as opposed to merely displayed. */
export function kindStorableToday(kind: FeedbackKind): boolean {
  return LEGACY_KIND.has(kind);
}
