/**
 * THE USER MANUAL — one help article per page, and the short tour that goes
 * with it. One list, in the repo, and nothing is written twice.
 *
 * Follows fig-standards/standards/in-app-help.md and standards/guided-tours.md.
 * The shape is copied from consulting-dashboardv2 (lib/manual.ts,
 * components/help/*, tests/unit/manual.test.ts) and restyled for this app's
 * tokens — same mechanism, this app's words and this app's CSS.
 *
 *  - Articles are FILES: content/manual/<slug>.md. They are files and not rows
 *    so they change in the same commit as the page they describe, get reviewed
 *    in the same diff, and can be checked at build time.
 *  - `scripts/check-manual.mjs` runs from `prebuild` and FAILS THE BUILD when a
 *    nav page has no entry, an entry points at a page the nav no longer offers,
 *    an entry has no file, a file has no entry, an article is a stub or skips
 *    one of its four required sections, or a tour is outside 2–4 stops.
 *  - Changing how a page works means changing its article AND its tour in the
 *    same change. Out-of-date help is a bug, not a documentation chore.
 *
 * This file must stay plain, erasable TypeScript — no enums, no decorators,
 * type-only imports marked `import type` — because the check script imports it
 * directly under Node's type stripping, with no build step.
 */

/** Who the page is for. Matches the nav: Settings is admin-only. */
export type Audience = 'everyone' | 'admins';

/** The nav area a page belongs to, in the account bar's own words. */
export type ManualSection =
  | 'Org Board'
  | 'Stats'
  | 'Meeting'
  | 'Hatting'
  | 'Events'
  | 'Settings'
  | 'You';

/**
 * One stop on a page's tour.
 *
 * `find` is tried in order until something is on screen, so a stop can name a
 * desktop target and its phone equivalent and work at both widths:
 *   'Some exact words'  — an element whose visible text is exactly that
 *   '.some-class'       — the first VISIBLE element with that class
 *   '@name'             — the first VISIBLE element with data-tour="name"
 */
export interface TourStop {
  find: string[];
  title: string;
  /** One or two plain sentences. */
  body: string;
}

export interface ManualEntry {
  /** The page, exactly as the nav links to it. */
  href: string;
  /** /help/<slug> and content/manual/<slug>.md */
  slug: string;
  title: string;
  /** One sentence, for the help index and the tour's offer. */
  summary: string;
  section: ManualSection;
  audience: Audience;
  /**
   * Extra paths this entry OWNS, as a regular expression source. Needed where
   * the nav href is not the page you land on: /meeting redirects to
   * /meeting/<week>, and the tour has to run there.
   */
  pagePattern?: string;
  /** The page's tour: two to four stops, all on this page. */
  tour: TourStop[];
}

/** The four things every article must say, as its section headings. */
export const REQUIRED_HEADINGS = [
  '## What this page shows',
  '## Where the numbers come from',
  '## What you can do here',
  '## When something looks wrong',
] as const;

export const MANUAL: ManualEntry[] = [
  // ── Org Board ──────────────────────────────────────────────────────────────
  {
    href: '/board',
    slug: 'org-board',
    title: 'Org Board',
    section: 'Org Board',
    audience: 'everyone',
    summary: 'The whole committee on one board — who holds which post, and what each part is for.',
    tour: [
      {
        find: ['OT Committee Org Board'],
        title: 'The committee, top to bottom',
        body: 'Chairman, then the executives, then the seven divisions with their departments and posts. HFA on a box means nobody is on that post yet.',
      },
      {
        find: ['@board-exec'],
        title: 'Who it reports to',
        body: 'Each division hangs off the executive it reports to. On a phone the Chairman and executives are summarised in this strip instead.',
      },
      {
        find: ['@board-division'],
        title: 'Open a division',
        body: 'Tap a division to see its departments, sections, posts and VFPs. On a computer, right-click any box (or use its ▾ caret) to edit it in place.',
      },
    ],
  },

  // ── Stats ─────────────────────────────────────────────────────────────────
  {
    href: '/dashboard',
    slug: 'my-stats',
    title: 'My Stats',
    section: 'Stats',
    audience: 'everyone',
    summary: 'Your own graphs: your hours, and every stat on the post or posts you hold.',
    tour: [
      {
        find: ['.db-branch', '.db-empty'],
        title: 'One card per stat',
        body: 'Your hours and each stat you are responsible for, grouped by the branch of the board it reaches you through. A gap in a line is a week nobody reported.',
      },
      {
        find: ['.db-controls'],
        title: 'Scale and range',
        body: 'These two change every card at once, so you are never comparing a weekly line against a quarterly one.',
      },
      {
        find: ['Enter a report →'],
        title: 'Where the numbers come from',
        body: 'Nothing here is typed on this page. It all comes from the weekly report you fill in on Enter.',
      },
    ],
  },
  {
    href: '/stats',
    slug: 'enter-your-week',
    title: 'Enter',
    section: 'Stats',
    audience: 'everyone',
    summary: 'Your weekly report: your hours, your posts’ stats and your wins, for one week.',
    tour: [
      {
        find: ['.rpt-weeknav'],
        title: 'One week at a time',
        body: 'Everything on this page belongs to the week named here. Use Prev and Next to correct a week you missed, while it is still open.',
      },
      {
        find: ['.rpt-form'],
        title: 'Your numbers',
        body: 'Hours is once a week, for you. Each stat below it belongs to a post you hold. Leave a box empty if there is nothing to report — type 0 for a real zero.',
      },
      {
        find: ['.wins-add-enter'],
        title: 'Wins go in with the numbers',
        body: 'Your wins are part of the same weekly report. Write one in plain words and tag it to an area, and it shows up at the meeting.',
      },
    ],
  },
  {
    href: '/committee',
    slug: 'committee-stats',
    title: 'Committee Stats',
    section: 'Stats',
    audience: 'everyone',
    summary: 'Every stat on the committee, grouped by division or department — the surface gone through at the meeting.',
    tour: [
      {
        find: ['.cm-chips'],
        title: 'Area by area',
        body: 'These chips jump to one group and open it. All groups puts them back, which is how the meeting goes through them in order.',
      },
      {
        find: ['.cm-controls'],
        title: 'Scale, range and grouping',
        body: 'Group by division for the seven-division view, or by department to go a level finer. Every graph on the page follows.',
      },
      {
        find: ['.cm-group', '.cm-empty'],
        title: 'Inside a group',
        body: 'Each card is one stat, with its own graph. A group can be folded away, and a card’s History link opens every week ever reported for it.',
      },
    ],
  },
  {
    href: '/stats/bulk',
    slug: 'bulk-stats-entry',
    title: 'Bulk stats entry',
    section: 'Stats',
    audience: 'admins',
    summary: 'Admins only: enter or correct many stats across several weeks in one grid.',
    tour: [
      {
        find: ['.bulk-weekpick'],
        title: 'How many weeks',
        body: 'One, four or eight weeks of columns, newest first. The current week is marked.',
      },
      {
        find: ['.bulk-table'],
        title: 'One cell per stat per week',
        body: 'A blank cell means not reported; type 0 for a real zero. Each cell saves through the same checks as the member’s own report.',
      },
      {
        find: ['.bulk-sub'],
        title: 'What this grid will not do',
        body: 'Closed weeks still save, but as a recorded override. Hours, Active Members and Target Dones are edited on their own cards, so their note is never skipped.',
      },
    ],
  },

  // ── Meeting ───────────────────────────────────────────────────────────────
  {
    href: '/meeting',
    slug: 'meeting',
    title: 'Meeting',
    section: 'Meeting',
    audience: 'everyone',
    // /meeting redirects to the current week, so the tour has to run there too.
    pagePattern: '^/meeting/\\d{4}-\\d{2}-\\d{2}$',
    summary: 'One week’s meeting: the wins area by area, and the minutes.',
    tour: [
      {
        find: ['.rpt-weeknav'],
        title: 'Which meeting',
        body: 'This page is one meeting week. Prev and Next walk back through past meetings; Jump to this week comes back.',
      },
      {
        find: ['.mt-section'],
        title: 'The wins, area by area',
        body: 'Every win logged for this week, grouped by division — this is what the meeting goes through out loud.',
      },
      {
        find: ['.mn-card'],
        title: 'The minutes',
        body: 'What was decided, who said they would do what. Everyone reads them here; an admin writes them on Enter.',
      },
    ],
  },
  {
    href: '/wins',
    slug: 'wins',
    title: 'Wins & Results',
    section: 'Meeting',
    audience: 'everyone',
    summary: 'The committee’s good news — every win, dated and tagged to an area.',
    tour: [
      {
        find: ['.wins-viewswitch'],
        title: 'Three ways to read it',
        body: 'Together is one stream. By Division is the meeting’s running order. By Member starts with your own.',
      },
      {
        find: ['.wf-bar'],
        title: 'Narrow it down',
        body: 'Set a date range, an area or a person. The filters are in the address, so a filtered view can be pasted to someone.',
      },
      {
        find: ['.win-list', '.wins-empty'],
        title: 'Each win',
        body: 'The win in plain words, who it belongs to and which area it was tagged to. You can delete your own; an admin can delete any.',
      },
    ],
  },
  {
    href: '/minutes',
    slug: 'past-meetings',
    title: 'Past meetings',
    section: 'Meeting',
    audience: 'everyone',
    summary: 'Every week that has minutes or wins, newest first.',
    tour: [
      {
        find: ['.mt-head'],
        title: 'Which weeks are here',
        body: 'A week appears as soon as it has minutes or at least one win. A week with neither is not listed, because there would be nothing to read.',
      },
      // The second stop is the list, and on a quiet committee that is the empty
      // line instead — a tour must never point at a row that is not there.
      {
        find: ['.ml-list', '.mt-empty'],
        title: 'The archive',
        body: 'One row per meeting week, newest first, saying whether the minutes were written, how many wins were logged and who last touched them. Open one to read that week.',
      },
    ],
  },
  {
    href: '/meeting/enter',
    slug: 'meeting-entry',
    title: 'Meeting entry',
    section: 'Meeting',
    audience: 'everyone',
    summary: 'Meeting-time entry for admins: good news with no member behind it, and the minutes.',
    tour: [
      {
        find: ['.mt-head'],
        title: 'What belongs here',
        body: 'Only the two things typed at the meeting itself. Your own wins are part of your weekly report, with your stats.',
      },
      {
        find: ['.wins-add'],
        title: 'Unattributed wins and the minutes',
        body: 'An admin adds good news with nobody to credit, and writes the week’s minutes underneath. A member sees a note pointing back to their report.',
      },
    ],
  },

  // ── Hatting ───────────────────────────────────────────────────────────────
  {
    href: '/hatting',
    slug: 'post-hats',
    title: 'Post Hats',
    section: 'Hatting',
    audience: 'everyone',
    summary: 'Every post’s own write-up — its Purpose, Duties, Stats and VFP — and the posts still missing one.',
    tour: [
      {
        find: ['.ph-search'],
        title: 'Search inside the hats',
        body: 'The search matches the post name and the words inside the write-up, so you can find a duty without knowing whose post it is.',
      },
      {
        find: ['Hatted posts'],
        title: 'The hats that are written',
        body: 'Each row is a post with a write-up: who holds it, who last updated it, and a line of the text. Open one to read or edit it.',
      },
      {
        find: ['No hat yet'],
        title: 'The gaps, on purpose',
        body: 'Posts with nothing written yet are counted and listed here rather than hidden. Open one to write its hat.',
      },
    ],
  },
  {
    href: '/hatting/general',
    slug: 'general-hats',
    title: 'General Hats',
    section: 'Hatting',
    audience: 'everyone',
    summary: 'What every member needs to know, whatever post they hold.',
    tour: [
      {
        find: ['.gh-head'],
        title: 'Not about one post',
        body: 'General hats are committee-level material everybody reads. For the duties of a single post, use Post Hats.',
      },
      {
        find: ['.gh-group'],
        title: 'Grouped, and in order',
        body: 'Required Reading comes first, then Reference. The numbering is the order an admin set, so read them down the list.',
      },
    ],
  },

  // ── Events ────────────────────────────────────────────────────────────────
  {
    href: '/events',
    slug: 'events',
    title: 'Events',
    section: 'Events',
    audience: 'everyone',
    summary: 'What the committee is putting on, when — and who has which piece of it.',
    tour: [
      {
        find: ['.ev-viewswitch'],
        title: 'Calendar or list',
        body: 'The calendar is for planning and for spotting a clash before it happens. The list scans everything at once, upcoming first.',
      },
      {
        find: ['.ec', '.evl-list'],
        title: 'The month',
        body: 'Each day shows its events. A day with more than one is flagged as a clash. Open an event for its facts, its turnout and its checklist.',
      },
      {
        find: ['.ma-card', '.ev-sub'],
        title: 'Assigned to you',
        body: 'Anything on an event checklist with your name on it shows up here, overdue first. It is empty when you owe nothing.',
      },
    ],
  },

  // ── Settings (admins) ─────────────────────────────────────────────────────
  {
    href: '/settings',
    slug: 'settings',
    title: 'Settings',
    section: 'Settings',
    audience: 'admins',
    summary: 'Admins only: the three places the committee’s set-up is changed.',
    tour: [
      {
        find: ['.set-grid'],
        title: 'Three places',
        body: 'Members is who can sign in. Manage Stats is what gets reported. Collection is who still owes a report this week.',
      },
      {
        find: ['Manage Stats'],
        title: 'Stats live on posts',
        body: 'A stat is attached to a post, not to a person, so it moves with the post when it changes hands.',
      },
      {
        find: ['Collection'],
        title: 'Chasing the week',
        body: 'Collection is the list of members who have not reported yet, with a reminder message ready to copy.',
      },
    ],
  },
  {
    href: '/settings/members',
    slug: 'members',
    title: 'Members',
    section: 'Settings',
    audience: 'admins',
    summary: 'Admins only: who can sign in, what they are called, and who is an admin.',
    tour: [
      {
        find: ['.invite-box'],
        title: 'Invite by email',
        body: 'Only an invited address can ask for a login link. Paste a whole list at once if you are setting the committee up.',
      },
      {
        find: ['.members-table'],
        title: 'Everyone on the allowlist',
        body: 'Admins first, then everyone else. Name is what shows on bylines and chase lists; Status says whether they have signed in yet.',
      },
      {
        find: ['Change role'],
        title: 'Admins',
        body: 'An admin gets Settings and the bulk grid. The last admin cannot be demoted, so the committee can never lock itself out.',
      },
    ],
  },
  {
    href: '/settings/stats',
    slug: 'manage-stats',
    title: 'Manage Stats',
    section: 'Settings',
    audience: 'admins',
    summary: 'Admins only: create the named stats the committee reports, and attach each to a post.',
    tour: [
      {
        find: ['.stx-form'],
        title: 'Name it and attach it',
        body: 'Pick the post the stat belongs to and give it the name the committee says out loud. Whoever holds that post then reports it weekly.',
      },
      {
        find: ['Existing stats'],
        title: 'What already exists',
        body: 'Every stat, under the post it sits on. Open one to see and correct its history.',
      },
    ],
  },
  {
    href: '/settings/collection',
    slug: 'collection',
    title: 'Collection',
    section: 'Settings',
    audience: 'admins',
    summary: 'Admins only: who has reported for a week, who has not, and the reminder to send them.',
    tour: [
      {
        find: ['.rpt-weeknav'],
        title: 'Pick the week',
        body: 'The chase list is for one week, and says whether that week is still open or has closed.',
      },
      {
        find: ['.col-panel'],
        title: 'Who to chase',
        body: 'Signed-in members with no hours for the week, and what each of them owes. Copy all missing emails puts the addresses on your clipboard.',
      },
      {
        find: ['Preview (what gets copied)'],
        title: 'The reminder',
        body: 'Edit the subject and message — {week} and {link} fill themselves in — then copy it into your own email. Nothing is sent from here.',
      },
    ],
  },

  // ── You ───────────────────────────────────────────────────────────────────
  {
    href: '/feedback',
    slug: 'my-feedback',
    title: 'My feedback',
    section: 'You',
    audience: 'everyone',
    summary: 'What you have sent with the Feedback button, and where each one has got to.',
    tour: [
      {
        find: ['.fk-page-head'],
        title: 'Your own notes',
        body: 'Everything you have sent, newest first. You see yours; whoever runs the app sees everybody’s.',
      },
      {
        find: ['.fk-card'],
        title: 'What happened to it',
        body: 'Each note carries the screen you were on and a status, so a bug you reported does not vanish without an answer.',
      },
    ],
  },
  {
    href: '/help',
    slug: 'help',
    title: 'Help',
    section: 'You',
    audience: 'everyone',
    summary: 'Every help article in one place, and the short tour that goes with each page.',
    tour: [
      {
        find: ['@help-sections'],
        title: 'One article per page',
        body: 'Each says what the page shows, where its numbers come from, what you can do there, and what to do when it looks wrong.',
      },
      {
        find: ['@help-onpage'],
        title: 'Help where you are',
        body: 'The Help link in the top bar opens the article for the page you are on, with “Take the tour of this page” at the top of it.',
      },
    ],
  },
];

/**
 * Pages that are deliberately NOT in the manual, and why. Nothing is hidden by
 * leaving it out of MANUAL — it has to be named here, and the check script
 * fails if one of these turns up in the nav after all.
 *
 *   The three owner screens of the feedback kit. They are the kit's own
 *   screens, byte-identical in every app that installs it
 *   (fig-standards kit/feedback), reached from inside the kit rather than from
 *   this app's nav. Their help belongs with the kit, not written again here —
 *   raised with Fig 2026-12-10. The /help index says so out loud.
 */
export const NOT_IN_MANUAL = new Set([
  '/settings/feedback',
  '/settings/feedback/items',
  '/settings/feedback/talk-through',
]);

/** What /help says about the pages above, rather than pretending they are covered. */
export const NOT_COVERED_NOTE =
  'The three owner screens of the feedback kit (Settings — Feedback, Feedback & action items, Feedback to talk through) have no article here yet. They are the shared kit’s own screens, and their help belongs with the kit.';

const clean = (path: string) => path.split(/[?#]/)[0].replace(/\/+$/, '') || '/';

export function manualBySlug(slug: string): ManualEntry | null {
  return MANUAL.find((m) => m.slug === slug) ?? null;
}

/** Is this exactly the page the entry is about (rather than one under it)? */
export function isOwnPage(entry: ManualEntry, pathname: string | null | undefined): boolean {
  if (!pathname) return false;
  const p = clean(pathname);
  if (entry.href === p) return true;
  return entry.pagePattern ? new RegExp(entry.pagePattern).test(p) : false;
}

/**
 * The article for a path: the page itself, then the page it hangs off. So a
 * division, a post, one event or one stat's history all answer with the article
 * for the list they came from, and Help is never empty.
 */
export function manualFor(pathname: string | null | undefined): ManualEntry | null {
  if (!pathname) return null;
  const p = clean(pathname);

  const own = MANUAL.find((m) => isOwnPage(m, p));
  if (own) return own;

  // A page declared uncovered answers with NOTHING, never with the article of
  // the page above it. The kit's owner screens sit under /settings, and
  // handing their reader the Settings article would be worse than saying
  // plainly that this one has no article yet.
  if (NOT_IN_MANUAL.has(p)) return null;

  // A post's hat write-up has no list page of its own; it is Hatting material.
  if (p.startsWith('/post/')) return manualBySlug('post-hats');
  if (p.startsWith('/hatting/hat/')) return manualBySlug('post-hats');
  if (p.startsWith('/help/')) return manualBySlug('help');
  if (p.startsWith('/stats/history/')) return manualBySlug('my-stats');

  let best: ManualEntry | null = null;
  for (const m of MANUAL) {
    if (p.startsWith(m.href + '/') && (!best || m.href.length > best.href.length)) best = m;
  }
  return best;
}

/** Can this person open the page? Mirrors the nav and the server-side gates. */
export function canRead(entry: ManualEntry, isAdmin: boolean): boolean {
  return entry.audience === 'everyone' || isAdmin;
}

/** The articles to list on /help, in nav order, for this person. */
export function manualFor_index(isAdmin: boolean): { section: ManualSection; entries: ManualEntry[] }[] {
  const out: { section: ManualSection; entries: ManualEntry[] }[] = [];
  for (const m of MANUAL) {
    if (!canRead(m, isAdmin)) continue;
    let g = out.find((s) => s.section === m.section);
    if (!g) out.push((g = { section: m.section, entries: [] }));
    g.entries.push(m);
  }
  return out;
}

/** Where a page's tour keeps "this person has been offered it" in the browser. */
export const tourKeyFor = (slug: string) => `page:${slug}`;
