# Run report — 2026-12-10 — ot-committee

## Run 23:05 UTC — "About this page", the strip at the head of each page

Fig's third yes. Branch **`feat/about-this-page`** off `main` at `dc20c2b`,
commit **`4bde916`**. **Not merged, not deployed.** No migration.

Fig, 2026-12-09: *"The tour should really be like a heading document on each
page. Like, this is what you do here. This is how you use it. Here's the
article that goes with it, and here's the tour that walks you through."*

### What it is

A strip at the head of every page, under that page's own sub-nav:

1. **About this page** — the page's one-sentence summary.
2. **How to use it** — the tour's stops, as numbered steps.
3. **Read the guide** — opens that page's article in the Help panel.
4. **▸ Take the tour** — starts that page's tour.
5. **▴ Hide** — folds it to one line, for that page, in that browser. The one
   line still carries the summary and both buttons.

**Nothing is typed twice.** Every word comes from the same `lib/manual.ts`
entry the Help panel and the tour already read — asserted, not asserted-by-eye:
the strip's summary is compared against `MANUAL`, and its steps are counted
against the tour's stops and checked to open with the stop's own title.

### Two decisions inside it

**It is rendered by each page, not by the account bar.** The account bar would
have been one line of code, but it would have put the strip *between* the nav
and that page's sub-nav tabs, which reads as a wedge in the middle of the
navigation. Rendered by the page, it lands under the tabs and above the page's
own heading, which is where a heading document belongs. The cost is 18 page
edits, so the build check now **fails when a page does not render it** — proved
by taking it off Wins:

```
Pages with no "About this page" strip:
  - wins: app/wins/page.tsx does not render <PageIntro />
```

**No audience check in the component, deliberately.** The strip is drawn by the
page, and the page has already run its own `requireMember()` / `requireAdmin()`.
A member cannot see the Settings strip because a member cannot see Settings.

One related fix went in with it: `manualFor()` now answers **null**, not the
Settings article, for a page declared in `NOT_IN_MANUAL`. The kit's owner
screens sit under `/settings`, and handing their reader the Settings article
would have been worse than the panel's honest "this page has no article of its
own yet".

### Proved on dev

`DB_SCHEMA=dev`, fabricated members only, light and dark, plus a phone pass.

```
PASS  folded stays folded on the next visit
PASS  …and only on that page: Enter is still open
PASS  Read the guide opens that page's article        (got "Org Board")
PASS  Take the tour starts the stops                  (ring drawn)
PASS  …and still nothing covers the page              (no overlay)
PASS  the strip prints the manual summary             (character for character)
PASS  …and one step per tour stop                     (3 for 3)
PASS  …in the tour's own words
PASS  a division has no strip                         (0 on /board/4)
PASS  phone: no horizontal overflow                   (0px, open)
PASS  phone, folded: no horizontal overflow           (0px)
PASS  all 18 pages draw the strip                     (none missing)
```

`npm test` clean, `npm run typecheck` clean, `npm run build` **exit 0**.

### Screenshots

| | Light | Dark |
|---|---|---|
| My Stats, open | [light](screens/2026-12-10-about-strip-mystats-open-light.png) | [dark](screens/2026-12-10-about-strip-mystats-open-dark.png) |
| My Stats, folded to one line | [light](screens/2026-12-10-about-strip-mystats-folded-light.png) | [dark](screens/2026-12-10-about-strip-mystats-folded-dark.png) |
| Events, open (its own steps) | [light](screens/2026-12-10-about-strip-events-open-light.png) | [dark](screens/2026-12-10-about-strip-events-open-dark.png) |
| Take the tour, from the strip | [light](screens/2026-12-10-about-strip-board-tour-light.png) | |

Phone (375px): [open](screens/2026-12-10-about-strip-phone-open-light.png) ·
[folded](screens/2026-12-10-about-strip-phone-folded-light.png).

### Worth your eye before it goes live

- **On a phone the open strip fills most of the first screen** (three steps is
  a lot at 375px). It is open once per page and then one line for good, which
  is what the standard asks for — but if you would rather it started folded on
  a phone, that is one media query.
- The help article for Help was updated in the same commit, because the strip
  changes how the help system works. That is the rule the repo now carries.

### Not done

Nothing is merged and nothing is deployed from this branch. Production is
`dpl_5wDucn7zBVKZtjmm3fTb9Zppjxb4` (`53323ef`), which is the help system
**without** the strip.

---

## Run 22:45 UTC — help and tours are LIVE on production

Fig: *"Yes to all three"* (22:18 UTC). Merged, deployed, checked read-only.

| | |
|---|---|
| Merged | `feat/help-and-tours` → `main` as **`53323ef`** |
| Deployed | **`dpl_5wDucn7zBVKZtjmm3fTb9Zppjxb4`**, target production, READY |
| Rollback | `dpl_3aEbZTL4ipcYTcCQ1bQG3AM4tU9q` (`11ca23c`) |
| Migration | **none** — no schema change of any kind |

### Pre-deploy checklist (README)

- `git status --porcelain` — **empty**: nothing uncommitted and nothing
  untracked, so nothing rode along uninvited.
- `git diff --quiet origin/main` — the working tree **is** `origin/main`.
- What the deploy changes against what was live: 33 files, all of them the help
  system (`lib/manual.ts`, `content/manual/*.md`, the five components, the two
  `/help` pages, the API route, the CSS block, `package.json`,
  `scripts/check-manual.mjs`) plus `CLAUDE.md`. Nothing else.
- Ignored-but-present: `.vercel/` (in `.vercelignore`), `next-env.d.ts`
  (needed), `supabase/.temp/cli-latest` (6 bytes, a CLI version string — no
  secret, and present on every previous deploy).

**One risk checked rather than assumed.** The articles are read from disk at
request time, and the path is built from a slug, which static analysis cannot
see — so they could have been left out of the deployed function and the panel
would have failed on Vercel while working locally. They were not: the trace
files list all 18.

```
.next/server/app/api/help/[slug]/route.js.nft.json → 18 content/manual entries
.next/server/app/help/[slug]/page.js.nft.json      → 18
.next/server/app/help/page.js.nft.json             → 0   (the index reads none)
```

No `outputFileTracingIncludes` was needed, so none was added.

### Production check — READ ONLY

Signed out, over plain HTTP against the live site:

```
/help                307 /login?error=not_allowed
/help/org-board      307 /login?error=not_allowed
/api/help/org-board  307 /login?error=not_allowed
/board               307 /login?redirect=%2Fboard
```

Signed in — **as Fig's own account, with the session minted straight off GoTrue
and the cookie assembled with `@supabase/ssr`'s own chunker**, exactly as on
2026-12-10 earlier: the app's `/auth/verify` runs
`update members set auth_uid = …, status = 'active'` on every sign-in, which
against `public` is a write to a real committee record, so that route was never
called.

```
/help lists 18 articles in: ORG BOARD · STATS · MEETING · HATTING · EVENTS · SETTINGS · YOU
/board       help panel says "Org Board" ✓, tour offered: yes
/events      help panel says "Events"    ✓, tour offered: yes
/hatting     help panel says "Post Hats" ✓, tour offered: yes
/dashboard   help panel says "My Stats"  ✓, tour offered: yes
```

**Nothing was written to `public`.** Fingerprinted before and after:

```
before : public.members 29 rows, md5 bac8a9b954f1af06042505c126224a4a
after  : public.members 29 rows, md5 bac8a9b954f1af06042505c126224a4a
         feedback_notes 0 · stat_entries 1701 · member_hours 1 · wins 0 · meeting_minutes 0  (both)
```

### Production screenshots

Both carry **no committee data** — the org board, members, events and minutes
all show real members' names, so neither is used (CLAUDE.md).

- [The Help panel on My feedback](screens/2026-12-10-PRODUCTION-help-panel-feedback-light.png)
- [The /help index](screens/2026-12-10-PRODUCTION-help-index-light.png)

### Next, in the same run

Fig's third yes: the **"About this page" strip**. Built on
`feat/about-this-page` and **not merged** — see the section below.

---

## Run 22:10 UTC — in-app help and a guided tour for every page (UX standards, step 2)

Branch **`feat/help-and-tours`** off `main` at `305f707`. Commit **`0804c71`**.
**Nothing merged, nothing deployed, no migration, no write to `public`.** Fig
looks first.

Every page a member can reach from the nav now has a written help article and a
2–4 stop tour, both from one list, and the build refuses to go out if that stops
being true.

### What shipped

| Piece | Where |
|---|---|
| The one list — href, slug, title, one-sentence summary, audience, tour stops | `lib/manual.ts` (18 entries, 48 stops) |
| The articles, written | `content/manual/*.md` (18 files, 45 KB) |
| The tour | `components/guided-tour.tsx` + `components/page-tour.tsx` |
| "Help for this page" | `components/help-panel.tsx`, `components/help-markdown.tsx`, `components/help-launcher.tsx` |
| The index and one article | `app/help/page.tsx`, `app/help/[slug]/page.tsx`, `app/api/help/[slug]/route.ts` |
| The build check | `scripts/check-manual.mjs`, wired to `prebuild` **and** `npm test` |
| Styling | one block at the foot of `app/globals.css`, tokens only, light and dark |

**Mounted where the feedback bubble is**, and for the same reason: this app has
no signed-in layout, so `components/account-bar.tsx` is the only thing every
signed-in page draws. Help, the panel and the page's tour hang off it, so a new
page that draws the bar gets all three with it.

**The 18 pages.** Org Board · My Stats · Enter · Committee Stats · Bulk stats
entry (admin) · Meeting · Wins & Results · Past meetings · Meeting entry · Post
Hats · General Hats · Events · Settings (admin) · Members (admin) · Manage Stats
(admin) · Collection (admin) · My feedback · Help.

### How the help is reached, and what it does

- **Help sits in the top bar beside Sign out**, on every signed-in page — the
  same place every time, which is checklist item 9 of the standard.
- It opens the article for the page you are on **without leaving the page**, with
  **"Take the tour of this page"** at the top.
- On a page *under* a page — a division, a post, one event, one stat's history —
  it opens the parent's article and says so, and offers no tour, because the
  stops point at the list and not at the thing you opened.
- **`/help`** lists every article in nav order. An admin page is listed only for
  an admin. At the foot, for admins, it **names what it does not cover** instead
  of hiding it.
- Articles are **files in the repo**, not rows, so they ship in the same commit
  as the page, are read in the same diff, and can be checked at build time.

### The tours

Two to four stops, all on the page you are on. No overlay — a slim bar in the
corner, a ring and a pulsing dot, and the page stays clickable underneath.
**First visit to a page offers it once** ("Show me around" / "I'll explore");
after that only Help starts it. **Close and Esc always work.**

A stop names what to point at as exact visible text, a `.class`, or `@marker`
(`data-tour="…"`), and can name **several in order** — which is how one stop
works at both widths: the board's "who it reports to" points at the Chairman box
on a computer and at the phone's executive strip at 375px. Only one file needed
markers at all (`components/board-client.tsx`, four of them); everything else
points at text or classes the app already had.

### The build check — and each failure, proved

`npm test` and `npm run build` both run `scripts/check-manual.mjs`. There was no
test runner and adding one adds a dependency, so this is a **plain Node script**:
it imports `lib/manual.ts` directly under Node's type stripping (local 22.23,
Vercel's project setting is **24.x**, both fine), with no build step and no
second copy of the list. It reads the nav out of the real nav files
(`account-bar.tsx`, the three sub-navs, the Settings hub), so adding a nav link
without an article fails.

Each failure mode was **deliberately broken and the output recorded**:

```
A. a nav link with no article   → Pages in the nav with no entry …: /roster
B. an entry whose file is gone  → wins.md is missing — write it, in the same commit as the page
C. a file with no entry         → Files in content/manual with no entry …: orphan.md
D. a stub article               → help.md is a stub (13 characters, needs 700+)
                                  help.md needs the "## What this page shows" section
E. a tour with one stop         → general-hats: 1 stops — a tour is two to four
F. a renamed heading            → post-hats stop 2: "Hatted posts" is not in the app any more
```

It also checks: an entry pointing at a page the nav no longer offers; a page on
the "not covered" list turning up in the nav after all; an audience that
disagrees with the page's own `requireAdmin()`; duplicate slugs; a summary that
is not a sentence; and the lookups the panel depends on.

Clean run: `manual: 18 pages, 18 written articles, 48 tour stops — all present.`

### Proved on dev

`DB_SCHEMA=dev`, `next start` on localhost, Playwright 1.49.1, signed in as the
**fabricated** dev members only (Ann Example, a member; Dee Proof, an admin —
both `@example.com`). Every holder name on the dev board is fabricated too, so
no committee data is in any screenshot. `public` was not read or written.

**Every tour walked, stop by stop, on its own page** — the gap the guided-tours
standard says nobody has closed ("the test counts stops; it cannot see the
page"). 18 tours, 48 stops, as the role that can open each page:

```
all 18: all stops found · offered once
```

One real defect was found this way and fixed before the commit: **Past
meetings** stop 2 pointed at a row's tags, and `dev` has no meetings recorded,
so there was no row. Rewritten to point at the head and then the list-or-empty
line, which is honest on a quiet committee. (The component already says "I can't
see this part on screen right now" rather than pointing at nothing — but a stop
that *always* misses on an empty page is a badly written stop, not a feature.)

**The behaviour the standard asks for, as assertions:**

```
PASS  Esc closes the help panel
PASS  Esc closes the tour
PASS  no overlay over the page while touring
PASS  Close ends the tour
PASS  a division shows the Org Board article
PASS  …with no tour button
PASS  …and says where it came from
PASS  a member asking for an admin article gets 404
PASS  …and the API refuses it (403)
PASS  …and an invented slug is not a file read
PASS  signed out, /help sends you to the login page
PASS  signed out, the article API redirects to login instead of answering
```

**Phone (375px):** the tour found its target, drew its ring, raised **no**
"can't see it" note, and `/help` measured **0px horizontal overflow**.

`npm run typecheck` clean. `npm run build` **exit 0** (the help check runs inside
it). `npm run lint` is still the pre-existing problem in build-queue item 1h and
was not touched.

### Screenshots

| | Light | Dark |
|---|---|---|
| Help panel, Org Board | [light](screens/2026-12-10-help-panel-board-light.png) | [dark](screens/2026-12-10-help-panel-board-dark.png) |
| Help panel, Stats → Enter | [light](screens/2026-12-10-help-panel-enter-light.png) | [dark](screens/2026-12-10-help-panel-enter-dark.png) |
| A tour mid-way (stop 2 of 3, Org Board) | [light](screens/2026-12-10-help-tour-board-midway-light.png) | [dark](screens/2026-12-10-help-tour-board-midway-dark.png) |
| `/help` as a member — **13 articles** | [light](screens/2026-12-10-help-index-member-light.png) | [dark](screens/2026-12-10-help-index-member-dark.png) |
| `/help` as an admin — **18 articles** | [light](screens/2026-12-10-help-index-admin-light.png) | [dark](screens/2026-12-10-help-index-admin-dark.png) |
| One article on its own page | [light](screens/2026-12-10-help-article-enter-light.png) | |

At phone width (375px): [the Help panel](screens/2026-12-10-help-panel-phone-light.png) ·
[a tour mid-way](screens/2026-12-10-help-tour-phone-light.png) ·
[`/help`](screens/2026-12-10-help-index-phone-light.png).

The member's index and the admin's are the pair that proves the audience rule:
**13 against 18**, with no Settings section and no `admins` badges on the
member's.

### Decisions I made, worth Fig's eye

1. **The three feedback-kit owner screens have no article.** `/settings/feedback`,
   `/settings/feedback/items` and `/settings/feedback/talk-through` are the
   shared kit's own screens, byte-identical in every app that installs it, and
   they are reached from inside the kit rather than from this app's nav. Writing
   their help here would be writing the kit's help in one app, and it would go
   stale the next time the kit is updated. They are named in `NOT_IN_MANUAL`
   with that reason, the check fails if one ever appears in the nav, and `/help`
   tells admins out loud that they are not covered. **The better fix is an
   article shipped with the kit** — that is fig-standards' call, not this repo's.
2. **No "About this page" header strip.** The standard added one on 2026-12-09
   (consulting-dashboardv2 `PageIntro.tsx`): a fold-away strip at the top of
   every page with the summary, the tour's stops as steps, and both buttons.
   It is not in this step's prompt and it would touch all 18 pages, so I left it
   out rather than widen the change. It is a clean next step if Fig wants it —
   the data is already there, nothing would be typed twice.
3. **`npm test` is new**, and it runs only this check. Named `test` so the next
   thing to add has an obvious home.
4. **One `prebuild` risk, closed:** the check reads `lib/manual.ts` under Node's
   type stripping. If the build ever ran on Node older than 22.18 the script
   would stop the build with a clear message rather than skip itself. Vercel's
   project setting is 24.x.

### Not done / still open

- Nothing is merged and nothing is deployed. Production is still
  `dpl_3aEbZTL4ipcYTcCQ1bQG3AM4tU9q` (`11ca23c`).
- **No migration was needed**, as the prompt expected. No schema change of any
  kind.
- Item **1h** (`npm run lint` cannot pass — no ESLint config or dependency) is
  untouched and still needs Fig's go-ahead for the dependency.
- Articles describe behaviour as it is **today**. The two things they say
  "ask Fig" about — no stat rename, no stat delete, no member removal — are real
  gaps in the app, not gaps in the writing.

---

## Run 17:19 UTC — the `using (true)` hole is CLOSED on production

Fig: *"Yes — read-only for members, closed everywhere else."*

Migration **0027** is applied to `public`. The live scanner now reports
**`ot-committee (aduhjzhvppkzjslzovwk): PASS`**, down from 23 warnings.

### Backup

No row of data changes — 0027 only drops and creates policies and adds two
read-only helper functions. So what was backed up is **the policies
themselves**, exported exactly as they stood:

```
~/backups/ot-committee/pre-0027-public-policies-2026-12-10T1719Z.json
  23 policies, with cmd, roles, USING and WITH CHECK — enough to hand-recreate any one
~/backups/ot-committee/pre-0027-public-2026-12-10T1719Z.md
  the written position, including the deploy id and the members fingerprint
```

### The rollback, run against production's own catalogue

Rehearsed twice. On `dev` earlier; and then — because a rollback that only ever
ran against `dev` has never met production's real catalogue — **0027 and its
rollback were run back to back against `public` inside one transaction that was
aborted**. Nothing was committed; the composed file was checked to contain no
surviving `commit;` before it was sent.

| | using(true) | members policy | helper fn | kit policies |
|---|---|---|---|---|
| BEFORE | 23 | `members_authenticated_all (ALL)` | — | 9 |
| AFTER 0027 | **0** | `members_read_own_or_admin (SELECT)` | present | 9 |
| AFTER ROLLBACK | 23 | `members_authenticated_all (ALL)` | — | 9 |

A clean round trip, then aborted — and `public` was re-read afterwards to
confirm it was still on 23 with no helper, i.e. that nothing stuck.

### Applied

`0027_close_the_using_true_policies_public.sql`, fence passed. `dev` and
`public` are now identical:

```
                 using(true)  members policy                      helpers  kit  rls-off
dev                        0  members_read_own_or_admin (SELECT)  both       9        0
public                     0  members_read_own_or_admin (SELECT)  both       9        0
```

### The production check — read-only, and it counted things rather than trusting a 200

Signed out, every route answers correctly and none 500s.

Signed in, **the real risk was a page going quietly blank**, which a status code
would not catch. So each page was asked how much it actually rendered:

```
ok  /board             200  division cards: 28 (need 7),   62,714 chars
ok  /board/4           200  post boxes: 54 (need 5),       22,467 chars
ok  /events            200  the calendar: 1,               38,843 chars
ok  /stats             200  the entry form: 10,            34,021 chars
ok  /committee         200  the dashboard: 33,             77,633 chars
ok  /hatting           200  the hat index: 107,            76,547 chars
ok  /minutes           200  the minutes: 1,                 9,853 chars
ok  /wins              200  the wins feed: 2,              30,789 chars
ok  /settings/members  200  the member list: 31,           54,150 chars
ok  /feedback          200  the feedback screen: 1,         8,806 chars

0 page(s) with a problem
```

**And the hole itself, probed on production** as a real signed-in member with
the public anon key — the same thing anyone with a committee login can do from a
browser console:

```
divisions / posts / stats / wins / meeting_minutes / events / settings /
post_holders      -> 0 rows each
members           -> readable (the one exception the feedback kit needs)
update divisions  -> 0 rows changed
update members    -> 0 rows changed   <- the self-promotion, closed
public.members    -> unchanged, row for row
```

The write attempts are deliberate, and they are safe: the account is Fig's own
and the value written is the one it already holds, so even a total failure of
the policy could not have altered anybody's access. The result is verified
against the rows afterwards, not inferred from the response.

One probe reported a false failure first time round — `settings` answered
`42703 undefined_column`, because that table is key/value and has no `id`. That
was the probe being wrong, not the policy; re-asked by `key`, it returns 0 rows
like the rest.

### The scanner

```
before : - ot-committee (aduhjzhvppkzjslzovwk):   23 x WARN "lets every signed-in login write"
after  : - ot-committee (aduhjzhvppkzjslzovwk): PASS
```

- [PRODUCTION after 0027](screens/2026-12-10-PRODUCTION-after-rls.png) — `/feedback`
  again, so there is **no member data on it**: the nav, the toggle, the bubble
  and the empty state.

### One more fence refinement

The `--public` fence refused the rehearsal at first, because the rollback's own
**comment** explains the splitter using `'dev.members'::regclass`. Both fences
now scan with `--` comments stripped, exactly like the splitter does, for the
same reason: these migrations document the two-schema split in their own prose,
and what matters is the SQL that runs. Re-tested afterwards — both still refuse
the wrong file outright (`_dev` on the public path: 18 hits; `_public` on the
dev path: 24).

### State

| | |
|---|---|
| Deploy | unchanged — `dpl_3aEbZTL4ipcYTcCQ1bQG3AM4tU9q` (`11ca23c`). 0027 is SQL only. |
| Rollback | `0027_close_the_using_true_policies_rollback_public.sql`, rehearsed against production's catalogue |
| `public` | 0 open policies, `members` read-only, 0 tables with RLS off |
| Scanner | **PASS** |

---

## Run 08:30 UTC — closing the `using (true)` hole: proved on dev, STOPPED before public

Fig: *"close the RLS hole right after the bubble is live, before anything else"*
— and *"first check that nothing in the app reads or writes those tables through
the anon or cookie client. If something does, stop and ask on the board."*

**Something does. So this is a stop, with the work proved on `dev` and `public`
untouched.**

### The check Fig asked for, file by file

Every `.from('…')` in `app/`, `lib/` and `components/` goes through
`getServiceClient()` — the service role, which bypasses RLS. The anon, cookie
and browser clients are used for **auth operations only**:

| Where | What it does with the anon/cookie client |
|---|---|
| `middleware.ts` | `auth.getUser()` |
| `app/auth/verify/route.ts` | `auth.verifyOtp()` — the members write is service-role |
| `app/auth/callback/route.ts` | `auth.exchangeCodeForSession()`, `auth.signOut()` — members write is service-role |
| `app/auth/signout/route.ts` | `auth.signOut()` |
| `lib/auth.ts` | `auth.getUser()` — the members read is service-role |
| `lib/oauth-allowlist.ts`, `lib/magic-link.ts` | service-role only |
| `lib/supabase/browser.ts` | `signInWithOAuth` (the Google button) |

So 22 of the 23 tables can lose their policy outright and the app will not
notice.

### The exception, and it is the thing to decide

**`members` cannot be closed the same way.** The feedback kit that went live two
hours ago reads it **as the signed-in person**, in four places — deliberately,
because that is exactly what lets RLS decide who sees whose notes:

1. `feedbackPerson()` — `app/_feedback/feedback-adapter.ts`, through
   `lib/supabase/rls.ts`, the cookie client Fig named
2. `feedback_current_person()` — `security invoker`
3. `feedback_is_owner()` — `security invoker`
4. `feedback_person_name(uuid)` — `security invoker`, and an **admin** needs it
   for *other* people's names on the owners' screen

Leave `members` with no policy and all four answer nothing: every feedback
insert refused, every list empty, every name blank on the owners' screen.

**So `members` gets a narrow READ policy instead of none** — own row, or all of
them if you are an admin — and **no write policy at all**, which is the line
that actually closes the self-promotion.

**The recursion trap.** A policy on `members` whose `USING` clause queries
`members` fails with `42P17: infinite recursion detected in policy`. The two
helpers in migration 0027 are `security definer` precisely so the policy can
call them. They are read-only, take no arguments, and answer only about the
caller.

That is the decision: **the fix is not "remove `using (true)` everywhere", it is
that plus a narrow read policy on `members`.** Fig asked to be asked.

### What is already built and proved, on `dev` only

`0027_close_the_using_true_policies_{dev,public}.sql`, generated per schema, and
a rollback beside it.

- **Applied to `dev`.** 23 `using (true)` policies → **0**. `members` left with
  one `SELECT`-only policy. The kit's 9 policies untouched.
- **The self-promotion is refused.** Same probe as before, as a real signed-in
  member with the anon key: `ROWS CHANGED: 0`, and `ann.role` is still
  `member` in the database. (Worth noting the *shape* of the refusal: under RLS
  an UPDATE that matches no row is **not an error** — PostgREST answers 200 and
  reports 0 rows changed. A check that only accepts a thrown exception would
  call this a failure. It is verified against the row itself, not the count.)
- **The org-board tables hand a signed-in member nothing**: `divisions`,
  `posts`, `stats`, `wins`, `meeting_minutes`, `events` → 0 rows each.
- **`members` behaves exactly as the kit needs**: a member reads **her own row
  only** (1); an admin reads **all 6, with names**; and **neither can write it**
  — not even the admin, because that stays behind `requireAdmin()`.
- **The feedback kit still works end to end** — Ann sees her 4, the admin sees
  all 5, words and names intact.
- **Every page, as a member and as an admin: 0 broken.** 17 routes each; every
  redirect is the expected one (`admins_only` for a member on Settings,
  `/meeting` → this week). The board renders in full.
- **The rollback was RUN, not read**, inside a transaction that was aborted: all
  23 `using (true)` policies restored, `members` writable again, both helpers
  dropped, the kit's 9 policies untouched. Then aborted, so `dev` stays closed.

Screenshots: [as a member](screens/2026-12-10-after-rls-member-board.png) ·
[as an admin](screens/2026-12-10-after-rls-admin-board.png).

### Two things found while building it

**A bug in my own splitter, caught before it ran.** The first draft of 0027 had
`format('drop policy %I on public.%I', …)`. Because `public.%I` has no
identifier after the dot, `scripts/split-kit-migration.mjs` **did not even look
at it** — so the `dev` copy of the migration carried dynamic SQL naming
**production**, and would have dropped production's policies while claiming to
run on dev. Caught by reading the generated file rather than trusting the
counter.

Both ends are fixed: the splitter now **refuses** any `public.` followed by a
non-identifier (ignoring `--` comments, so a file may still document the bad
shape), and the migration takes its schema from the catalogue row
(`r.schemaname`) so no schema name appears in its dynamic SQL at all. The
rollback derives its schema from `'public.members'::regclass`, an anchor the
splitter *does* rewrite.

**The scanner's baseline.** `fig-standards/scripts/supabase-live-rls.sh`
currently reports ot-committee with **23 WARNs** — exactly these 23 tables
("lets every signed-in login write"). No FAILs, because the policies are
`to authenticated` rather than `anon`. The feedback kit's own policies already
read clean. After 0027 reaches `public`, ot-committee should come back **PASS**.

### What is NOT done

- **`public` is untouched** — still 23 `using (true)` policies, confirmed by
  query. Nothing merged, nothing deployed, no rollback needed.
- The `dev` schema is left in the **closed** state, which is the rehearsal
  position for applying to `public`.

### Waiting on Fig

One question: **confirm the `members` exception** — a `SELECT`-only policy (own
row, or all if admin) rather than no policy, because the feedback kit reads
`members` as the signed-in person and would otherwise stop working entirely.
Everything else closes outright.

On a yes, the rest is: back up, apply `0027_..._public.sql`, read-only
production check, one screenshot, then `supabase-live-rls.sh` to confirm
ot-committee comes back clean.

---

## Run 07:56 UTC — Fig's three fixes, and the bubble is LIVE

Fig said yes to going live after three fixes. All three are done, re-shot on
`dev`, and the kit is now in production.

### The three fixes

**1. The kit's screens had no page shell.** `.fk-page` sets a flex column and a
gap and nothing else — no max-width, no padding — because the kit cannot know
what a page looks like in the app it lands in. So all four of its screens sat
flush against the left edge while every other page in the app is inset. Added
`.fb-wrap` in `app/globals.css` beside `.set-wrap` / `.wins-wrap` / `.ev-wrap`,
applied in `FeedbackChrome`.

**1080px**, matching `.ev-wrap`, rather than Settings' own `.set-wrap` at 720:
these are dense **list** screens, not forms. The owners' screen carries a row of
nine status filters and the action-items screen puts a status dropdown, a
"handled another way" box and a button on one line; at 720 both wrap into a
muddle. `.ev-wrap` (the events calendar) is this app's existing precedent for a
wide list, so it is an existing width rather than a new number.

**2. The theme toggle "empty box".** Two passes at this, and the second one
found the real cause. Both are written down, because the first answer was wrong
and acting on it alone would have left the bug in.

**First pass — incomplete.** I measured the toggle on `/board` and
`/settings/feedback`, both themes: the SVG is present, 16×16 in the DOM, with a
computed colour and no console errors, and at 8× it is a perfectly clean moon. I
concluded it was only a **legibility** problem — a ~1.2px outline in `--muted`
grey inside a bordered box — and changed it to `--text` at 18px. That change is
worth keeping. It was not the bug.

**What I missed:** I measured *after an 800 ms wait*. The component rendered
`{theme === null ? <span className="theme-ico" /> : …}` — an **empty span** —
and `theme` is null for the whole server render and until hydration:

```
screenshot at   0ms after networkidle -> empty placeholder, no svg   EMPTY BOX
screenshot at  50ms                   -> svg present                 icon
```

So the box really **was** empty, for the first ~50 ms of every page load. That
is also why it appeared on some of my screenshots and not others: the runs that
shot straight after `networkidle` caught the placeholder; the ones that happened
to click something first did not. Fig's report was literally accurate; my first
explanation was not.

**The fix** takes JavaScript out of it. `app/layout.tsx` already sets
`data-theme` on `<html>` **before first paint**, so the stylesheet knows the
answer without waiting for anything. Both the moon and the sun are now always in
the markup and three CSS rules hide one. No state in the render path, nothing to
hydrate, and no window in which it is blank. The label is static for the same
reason — one that depended on `theme` would read wrongly until hydration.

Verified at 0 ms, 50 ms and 800 ms in both themes: **exactly one icon shown,
never a placeholder** — moon in light, sun in dark.

It is **app-wide**, in the account bar, nothing to do with Feedback — Fig simply
happened to be looking at that screenshot.

**3. The wording.** "client phone numbers or emails" → **"anyone's phone number
or email"**. This app has members of the CC Nashville OT Committee, not clients,
so the kit's sentence warned about nobody — while the person it needs to stop is
the one about to type a fellow member's mobile number into the box. The kit's
README is clear that this one line is the whole of the defence, so it has to name
the people it is actually defending. The **second and last** kit line this app
changes; the first is in `feedback-mount.tsx`.

`npm run build` and `npm run typecheck` pass. Commit `1942f02`.

### Live

| | |
|---|---|
| Merge | `51483c5` on `main`, pushed |
| Deploy | `dpl_7vNLLfGg8aySf2WfLD9rdbtGdmSv` (commit `51483c5`) |
| **Re-deployed** | **`dpl_3aEbZTL4ipcYTcCQ1bQG3AM4tU9q`** (commit `11ca23c`) — the toggle's *real* fix (below) landed after the first deploy, so production had the half-fix. Code only; the 0027 SQL is committed but **not applied** and does not execute on deploy. |
| Rollback | `dpl_7vNLLfGg8aySf2WfLD9rdbtGdmSv` (`51483c5`), then `dpl_8itREykmDnhSKDGKv9fy8sM4G72y` (`d31cc40`) |
| Backup | `~/backups/ot-committee/pre-feedback-kit-public-2026-12-10T0756Z.md` |

**The backup, measured not assumed.** `public` held **0** feedback tables/views
and **0** feedback functions before this, so there were no rows to export and the
rollback is to drop what the migrations create. `public.members` — the one
existing table the kit references, read-only — was 29 rows, 3 admins, 28 with a
name.

**Migrations applied to `public`, in order, all three:**
`0024_feedback_from_inside_the_app_public.sql`,
`0025_feedback_action_items_public.sql`,
`0026_feedback_insert_policy_after_v2_public.sql`. Each carries its own fence and
each passed. **`dev` and `public` now match exactly**: `feedback_notes` 4
policies, `feedback_replies` 3, `feedback_fix_proofs` 2, RLS on all three, the
same three views in both. The insert policy on `public` pins a new note to
`open`, the three-argument `set_feedback_status` is there and the two-argument
one is gone.

**Pre-deploy checklist (README).** `git status --porcelain` was **clean** —
nothing uncommitted or untracked riding along. `git diff --quiet origin/main`
confirmed after pushing. `.vercelignore` keeps out `.env*.local` and the member
source files (`hats/`, `reference/`, spreadsheets). The dev server pointing at
`DB_SCHEMA=dev` was stopped before deploying.

### The production check — read-only, and it stayed that way

Signed out, every route answers correctly and **none 500s** — the thing that bit
`/events` once before, when code shipped ahead of its migrations:

```
/                               307 -> /board
/login                          200
/board                          307 -> /login?redirect=%2Fboard
/feedback                       307 -> /login?error=not_allowed
/settings/feedback              307 -> /login?redirect=…
/settings/feedback/items        307 -> /login?redirect=…
/settings/feedback/talk-through 307 -> /login?redirect=…
/events                         307 -> /login?error=not_allowed
/stats                          307 -> /login?redirect=%2Fstats
```

**The signed-in screenshot needed care, and did not write to `public`.** The
obvious way in — POST the magic-link token to the app's `/auth/verify` — is
**not** read-only: that route runs
`update members set auth_uid = …, status = 'active'` on every sign-in, which
against production is a write to a real committee record. So the session was
minted straight from GoTrue with `verifyOtp` and the cookie assembled by hand;
the app's route was never called. The account used is **Fig's own**, already
admin/active/linked.

Proved rather than asserted — `public.members` fingerprinted before and after:

```
before : 29 rows, md5 49e887cf9c68fe903a5b912a0ca174f7
after  : 29 rows, md5 49e887cf9c68fe903a5b912a0ca174f7
feedback_notes 0 · feedback_replies 0 · feedback_fix_proofs 0
```

**No test note exists on production**, and none ever did.

**The production screenshot is of `/feedback`, not `/board`, on purpose.** The
first one I took was the org board — and it carried every post holder's real
name. Every production screenshot this repo has ever committed (2026-12-04) is
the login page, for exactly that reason. It was deleted and retaken on "My
feedback", which proves the same three things — the bubble is there, "My
Feedback" is in the nav, the kit's screens render with the new shell — and shows
**no member data at all**, because Fig has sent nothing, so it is the empty
state.

- [**PRODUCTION — the bubble, live**](screens/2026-12-10-PRODUCTION-feedback-light.png)
  · [dark](screens/2026-12-10-PRODUCTION-feedback-dark.png) — retaken after the
  re-deploy, and the toggle is measured **at 0 ms**, the exact timing that caught
  the empty box: *in markup 2, shown 1 (moon / sun), placeholder=false*. The
  second production check left `public.members` on the same fingerprint
  `49e887cf…`, 0 feedback notes, and its 23 policies untouched.
- The account bar at 4×, showing the toggle fix:
  [light](screens/2026-12-10-theme-toggle-light.png) ·
  [dark](screens/2026-12-10-theme-toggle-dark.png)

---

## Run 06:19 UTC — the shared feedback bubble (fig-standards kit/feedback v2)

Branch `feat/feedback-kit` off `main` at `43f99eb`. **Nothing is merged, nothing
is deployed, and `public` has not been touched.** This run stops at a decision
for Fig.

Step 1 of bringing the app up to Fig's UX standards, approved 2026-12-10.

---

### Pre-flight, on `main` before anything changed

| | |
|---|---|
| `git pull` | already up to date, working tree clean |
| `npm run typecheck` | **passes** (10s) |
| `npm run build` | **passes** |
| `npm run lint` | **cannot pass, and could not before this run either** — see below |

**`npm run lint` is broken on `main` and this run did not fix it.** The repo has
no ESLint config and no ESLint dependency (`package.json` has neither
`eslintConfig` nor an `eslint*` devDependency, and there is no `.eslintrc*` /
`eslint.config.*`). On Next 15.5 `next lint` responds by opening its **interactive
setup prompt** — "How would you like to configure ESLint? ❯ Strict / Base /
Cancel" — which never returns without a human, so the script cannot pass or fail,
it just hangs.

This is pre-existing, it is not something the kit caused, and fixing it means
adding a dependency and a config and then dealing with whatever it reports across
the whole repo — a step of its own, not a thing to slip into this one. The other
two gates (`build`, `typecheck`) pass. **Suggested as the next UX-standards step;
it needs Fig's go-ahead because it adds a dependency.**

---

### The two things the kit does not assume

#### 1. Two schemas — one file per schema, generated

The kit's SQL says `public.` everywhere. This repo's rule (README.md) is that
every migration applies to **both** `dev` and `public`.

Migrations 0019–0022 solve that by being schema-**agnostic**: unqualified names,
run once with `search_path = dev` and once with `search_path = public`. **That
trick cannot work on the kit's SQL, and the reason is the kit being careful
rather than careless.** Every function it creates carries `set search_path = ''`
on purpose, so a policy cannot have a name shadowed out from under it by whoever
is calling. An empty `search_path` means every name inside those functions *must*
be schema-qualified, so there is no spelling of the kit's SQL that resolves to a
different schema depending on how it is run. Stripping `set search_path = ''`
would make it agnostic and would also throw the hardening away — the wrong trade
on a table whose policies are the only thing keeping one member's notes from
another.

So: **one file per schema**, the other option README.md allows. Generated, not
hand-edited, by `scripts/split-kit-migration.mjs`, so the two can never drift and
so the next version of the kit is re-split in one command instead of re-audited
by eye.

It rewrites exactly two things, both from an **allowlist** rather than a pattern:

* `public.<name>` where `<name>` is one of the kit's own objects or `members`;
* the schema name as a string literal in a catalogue lookup —
  `table_schema = 'public'`, `schemaname = 'public'`, `nspname = 'public'` (the
  fences at the end of both migrations assert their own work through these, so a
  fence left reading `'public'` would pass by looking at the wrong schema).

and deliberately leaves alone `revoke … from public, anon` (that `public` is the
**PUBLIC ROLE**, not a schema — rewriting it would fail), `auth.*` (not
schema-split; `auth.users` is shared), and the catalogue views. **It refuses and
names anything it does not recognise**, so a future kit version that adds a table
gets a loud failure instead of a file quietly left pointing at production.

Verified: the two files differ **only** in the schema token and those catalogue
literals. 70 references rewritten in the v1 migration, 112 in v2, 0 left on
`public.` in either `_dev` file.

**Numbering.** install.sh wrote `0023`/`0024`. They were renumbered to
**`0024`/`0025`**, leaving `0023` free, because `wip/upline-report` already holds
an unapplied `0023_upline_report.sql` and two different migrations sharing a
number is a trap for whoever merges second.

The un-split source files are **not** kept: a third file saying `public.`
everywhere, sitting in the migrations folder beside the pair, is a file somebody
eventually applies. The recipe to regenerate them is in the header of every
generated file, and the answers are committed in `feedback-kit.json`.

#### 2. Data access — RLS on, identity from the session, service role untouched

The app reads and writes with the **service-role** client and derives identity
from the auth session. The kit wants a **per-request cookie client plus RLS**,
and its `install.sh` refuses outright any answer that names an admin client.

Both can be true at once, and that is what shipped. New file
**`lib/supabase/rls.ts`**: a cookie-bound anon-key client pinned to `DB_SCHEMA`,
used by the feedback kit **and nothing else**.

* **RLS is the thing that enforces it.** The kit's policies decide; no page
  filter is load-bearing. Proved below as a real signed-in member, over the API.
* **Identity is never taken from the client.** The JWT comes out of the session
  cookie server-side, and Postgres derives the member from it —
  `auth.jwt() ->> 'email'` inside `feedback_current_person()`, matched
  case-insensitively against `members`. The browser sends no identity and is
  never asked for one.

`getDbSchema()` moved to `lib/supabase/schema.ts` (re-exported from `server.ts`,
so that file's API is unchanged) so `rls.ts` can answer "which schema" **without
importing the module that holds the service-role key**. Nothing imported
`getDbSchema` from elsewhere; checked.

**Matched by email, not `auth_uid`** — on purpose, and it matters. `lib/auth.ts`
`getCurrentMember()` matches by email; the SQL now does the same, and the kit
requires the two to agree or every insert is refused. Keying on `auth_uid`
instead would have silently refused the **4 production members who have an auth
user but a null `auth_uid`** (it fills in on their first completed sign-in — see
the 2026-12-04 report), and the refusal would have looked like a kit bug.

"Owner" in the kit means **`role = 'admin'`** here, the same word `requireAdmin()`
uses.

---

### What else had to change, and why

Three things the kit could not know, all caught by the done-checks rather than by
reading.

#### a. The kit's own screens had none of the kit's CSS

The install says to import `feedback.css` next to where the bubble is mounted,
which here is `components/account-bar.tsx`. **The kit's own four screens do not
draw the account bar** — they are route files that render the kit component and
nothing else — so on exactly the screens the kit ships, none of its stylesheet
loaded. `/feedback` came out as an unstyled list with the kind, status and screen
name run together into one word: *"IdeaIt would help…NewHatting — General Hats"*.

Fixed by importing it in `app/layout.tsx` instead. Safe globally: every rule in
it is scoped to a class starting `.fk-`.

#### b. The kit's screens had no app chrome at all

`/feedback` rendered a bare list on a bare page — no nav, no account bar, no
theme toggle, no sign-out, no bubble, nothing saying which app it was. The kit's
components are byte-identical in every app, so they cannot know. Added
`components/feedback-chrome.tsx` (`requireMember()` + `<AccountBar />`) and
wrapped the **four generated route files** — which install.sh writes per app and
which are already app-specific — leaving every kit component untouched.

It also puts this app's gate back where it belongs: `requireMember()` sends a
signed-out visitor to `/login` like every other page, while **member vs admin
stays the kit's to answer**, which is what keeps check A2 passing (see below).

#### c. One line of one kit file: `feedback-mount.tsx`

`feedback-mount.tsx` is a client component and imported `screenNameFor` and
`FEEDBACK_IMAGES` from `./feedback-adapter` — the same module that answers
`feedbackClient()`. With an RLS client that means `server-only` and `next/headers`
in the browser graph, and the build refuses:

```
You're importing a component that needs "next/headers".
Import trace: ./lib/supabase/rls.ts
              ./app/_feedback/feedback-adapter.ts
              ./app/_feedback/feedback-mount.tsx
```

A dynamic `await import()` inside `feedbackClient()` does **not** help; the edge
still exists and Next resolves it statically. The two names are now taken from
where they actually live — `./screen-names` and a new `./feedback-config` — and
the adapter re-exports them, so **no other kit file changed**.

**This is an upstream finding, not a local quirk.** NEDC OS, where v2 was built,
answers `feedbackClient()` with the **service-role** client, which needs no
cookie and so imports no `next/headers` — the kit's own
`feedback-thread-write.ts` header says so. **Any app that takes the kit's own
advice and runs as the signed-in person hits this on its first build.** The kit
could import those two from `./screen-names` and a config module in every app
with no loss.

#### The colour block

install.sh's draft named `var(--dim, …)` — **this app has no `--dim`** (its
secondary-text token is `--muted`), so every small grey word would have come from
the hard-coded fallback rather than the palette. Its dark half also hard-coded
zinc greys: `#18181b` against this app's dark `--surface-raised` of `#1c2027`, so
the panel would have read as a near-black card floating on a lighter one. All six
now name tokens this app really defines (`--surface-raised`, `--text`, `--muted`,
`--border`, `--accent`, `--shadow-lg`), light and dark, fallbacks kept.

This is precisely what the kit's own warning in that block asks to be checked,
and the Tracker's invisible-panel bug is what it is there for.

---

### Where it is mounted, and what is linked

* **The bubble** is in `components/account-bar.tsx`. This app has **no signed-in
  layout** — `app/layout.tsx` is the root and wraps `/login` and `/auth` too —
  but every signed-in page draws the account bar after its own `requireMember()`
  / `requireAdmin()` gate (`/board` and `/hatting` from their layouts). So "the
  account bar is on screen" is this app's way of saying "somebody is signed in",
  which is what the kit asks the mount to sit behind. A new page that forgets it
  has no bubble **and** no nav, which shows up immediately.
* **"My Feedback"** is in the nav for **everybody** ("My" drops on a phone, as
  "Org" already does, so the row still fits 375px).
* **The admins' three** are under Settings: `/settings/feedback`,
  `/settings/feedback/items`, `/settings/feedback/talk-through`.
* **`screen-names.ts`** is filled in from the nav and the three sub-navs. The
  example's matcher resolves an unlisted path by its **first segment only**,
  which is wrong at this app's depth — `/stats/history/<subject>/<id>` would have
  come back as "Stats — Enter", the name of a different screen. Replaced with
  longest-prefix matching; same exported name and signature.

---

### The checks (fig-standards `kit/feedback/CHECKS.md`)

Everything below ran against **`dev`** (`DB_SCHEMA=dev`), as fabricated
`@example.com` accounts, against the built app on `localhost:3000`.

**A second fabricated admin was added to `dev`** — `dee@example.com`, id
`5555…`, also added to `supabase/seeds/dev_seed.sql`. Until now the only admin in
`dev` was a **real** address, and the account bar prints the signed-in email on
every screen, so every admin screenshot would have carried it into `docs/screens/`
and this report. `public` has its own three admins and none of this touches them.

Sessions were minted with `admin.generate_link`, which returns the token and
**sends no email** — the same method as the 2026-12-04 run.

#### A. The database decides, not the screen — the four that matter most

| # | Check | Result |
|---|---|---|
| A1 | A member sees only her own on "My feedback" | **PASS** — 2 notes, both hers |
| A2 | The owners' screen refuses her | **PASS** — the sentence, not the list |
| A3 | **The database refuses her too**, over the API | **PASS** — ann sees 2 (hers), the admin sees 2 (all). Not an error, not everybody's |
| A4 | The sender cannot set her own status | **PASS** — *"That note could not be found, or it is not yours to change"* |

A2 returns HTTP 200 and that is correct: it is the kit's sentence page — *"This
one is for whoever runs the place. What you have sent is on your own Feedback
screen."* — not a redirect, which is what the check asks to see.

Three more of the same kind, beyond what CHECKS.md lists:

* a member **cannot file a note under somebody else's name** — refused by the
  insert policy;
* a member **cannot delete** a note, not even her own — the delete policy hands
  her nothing;
* a member **cannot read another member's thread or fix proofs** — she gets
  nothing, proved as that member (below).

#### B, C, D, E — it sends, in both themes, in plain words

| # | Check | Result |
|---|---|---|
| B5 | The bubble is on every signed-in screen | **PASS** — screenshotted on two |
| B6 | A Bug and an Idea both arrive with the right word | **PASS** |
| B7 | It knows where they were, by **menu name** | **PASS** — "Hatting — General Hats", not `/hatting/general` |
| B8 | Six notes in a minute: the sixth is refused in plain words | **PASS** — *"That is a lot of notes in one minute…"* |
| B9 | A picture | **n/a — installed `--no-pictures`** (below) |
| C10 | Light **and** dark, bubble and panel | **PASS** — no transparent panel, no white panel in a dark app |
| C11 | The owners' screen in both themes | **PASS** |
| C12 | Phone width | **PASS** — 0px horizontal overflow at 375px |
| D13 | Every word on screen is the plain one | **PASS** — Bug/Idea, Open/Planned/Doing/Done, no `wont_do` |
| D14 | The "please don't include client phone numbers or emails" line is visible without scrolling | **PASS** |
| E15 | `npm run build` | **PASS** |
| E16 | The app's own screens did not move | **PASS** — `/board/4` screenshotted |
| E17 | `grep -rn "service_role\|SERVICE_ROLE"` over the kit's folder | **returns nothing** |

**B9 — pictures are OFF, and it is a decision.** A Supabase Storage bucket is
**not** schema-split the way the tables are: `dev` and `public` would share one,
so a screenshot pasted into a test note on `dev` would sit in the same bucket as
the committee's real ones. Turning them on later means fencing the bucket per
schema first, not flipping a flag.

#### v2 — the loop

Applied **after** v1 and after a measured backup.

**Before applying it**

* **Backup**: `~/backups/ot-committee/dev-feedback_notes-pre-v2-20261210T0642Z.json`
  — **2 rows measured from the table, 2 rows written**, not assumed.
* **The rollback has been RUN, not read.** The kit ships none, so one was
  written: `0025_feedback_action_items_rollback_{dev,public}.sql`.
  * With a note sitting on `doing`, it **REFUSED and named the row** —
    `P0001: feedback kit v2 rollback REFUSED … 9e317d9f-… (doing, sent 2026-12-10)
    … Move each to open, planned, done or wont_do first` — rather than dying on a
    23514 that names a constraint instead of rows. It refuses on `question` for
    the same reason (v1 knows only Bug and Idea); CHECKS.md does not list that
    one, it is the same defect one column over.
  * With nothing on a v2-only word it **succeeded**, proved **inside** the
    transaction: notes kept 2, both back on v1 words, both v2 tables gone,
    `v_feedback_notes` back to its v1 shape (no `handled_note`), the
    **two-argument** `set_feedback_status` restored **and the three-argument one
    dropped** — the leftover CHECKS.md warns about, asserted both ways. Then
    **aborted**, so v2 is still in place.

**After applying it** — 17 database checks, all inside one aborted transaction,
**17 PASS / 0 FAIL**: Question is accepted; `cant_reproduce` is refused on an
Idea and on a Question and accepted on a Bug; "Handled another way" demands its
line **and** a stale line is refused when the status moves away; status and line
move together in one statement; `set_feedback_status` enforces the same rules and
**translates v1's `fixed` to `done`**; "N replies" counts people (1) and not
status lines (1); a blank reply is refused; a fix proof is waiting on a verdict,
derived not stored; a proof cannot be both Good and Needs a tweak; six replies in
a minute → the sixth refused; **status lines are not rate limited** (eight in a
row accepted, because triage moves several notes a minute).

#### 🔴 And one the checks caught HERE: after v2, the bubble could not send at all

The single most important finding of the run, and it is kit v2's, not this
app's. With v2 applied, sending anything from the bubble as a real signed-in
member was refused:

```
42501: new row violates row-level security policy for table "feedback_notes"
```

Three pieces, each correct alone:

1. **v1** wrote the insert policy with `… and status = 'new'`. Pinning a new note
   to the opening status is right — nobody should be able to post a note that is
   already Done.
2. **v2** narrowed the status words so `new` stopped being legal, and added a
   **BEFORE INSERT trigger** (`feedback_status_v1_words`, section 7b) translating
   `new` → `open`, so the byte-identical v1 bubble — which sends
   `status: 'new'` outright — keeps working.
3. **v2 never touches the insert policy.**

Postgres runs BEFORE ROW triggers **first** and evaluates the RLS `WITH CHECK`
against the row as it will be stored. The trigger rewrites `new` to `open`; the
policy, still looking for `new`, refuses it. **The shim and the policy cancel
each other out, and the feature's own front door is dead.**

**Why the kit does not see it.** NEDC OS reads and writes these tables with the
**service role**, which walks straight past RLS — the kit's own
`feedback-thread-write.ts` header says so, and section 7b's own proof ("bubble
insert WITH the shim: ACCEPTED") was measured that way, so the policy was never
evaluated. **Any app that follows the kit's own advice and runs as the signed-in
person hits this the first time somebody presses Send.** It is also exactly the
class of defect CHECKS.md B6 exists to catch, and it only appears after a
migration is applied, which is why reading the SQL would not have found it.

Fixed here by **`0026_feedback_insert_policy_after_v2_{dev,public}.sql`** — one
policy replaced so it names the status a new note actually **has** by the time it
is checked (`open`). Still pinned to the opening status, so the reason the clause
exists is kept. `new` is deliberately not accepted as an alternative: after v2 no
such word exists, and listing it would only suggest it might.

Re-tested after applying: **ACCEPTED, stored as `open`.** Then the whole member
journey was re-run through the real bubble end to end.

**This wants fixing upstream in kit v2**, in the same migration that adds the
shim.

**★ The two that caught real defects elsewhere, both PASS here:**

* **"My feedback" as an ordinary person shows WORDS** — *Open*, not
  `handled_another_way`. The view was re-worded in the same migration that
  rewrote the statuses.
* **Every status button calls `set_feedback_status`** and none answers a
  constraint error or "function is not unique" — the widened function landed and
  the two-argument version was dropped.

**The thread, proved over the API as each person — 15 PASS / 0 FAIL:** Ann reads
her own thread; **Bo gets nothing** from a thread on a note he did not raise, and
cannot see the note itself; Bo cannot reply, and cannot reply **as Ann**; Ann
replies to her own note and the admin replies to anybody's; **nobody may delete a
status line, not even the admin**; Ann can take her own reply back off; Ann
cannot record a fix proof but **can see** the one offered on her own note, and Bo
cannot.

**The one that is not about this kit at all:** when a table is missing, this app
really does get **`PGRST205`** through PostgREST, not Postgres's `42P01`.
Measured, not assumed — both schemas answered `PGRST205` for `feedback_notes`
before the migration was applied.

---

### Two things found that are NOT the kit's, and one is serious

#### ⚠️ Any signed-in member can make themselves an admin

Proved on `dev`, as a real signed-in member, with the **public anon key**:

```
update members set role='admin' where id=<her own>   ->  ROWS CHANGED: 1
```

(put straight back; `ann.role` is `member` again).

Every table in this app carries one policy from migration 0001 —
`<table>_authenticated_all for all to authenticated using (true) with check (true)`
— so RLS is **on** but decides nothing, and both schemas are exposed through
PostgREST. Any signed-in member can read and write **any** table directly from a
browser, including their own `members.role`.

**This is pre-existing and the kit did not cause it.** The kit's own tables are
the first in this app whose policies genuinely decide something, and they hold.
But it does bound what "admins read all" is worth: a member who promotes
themselves first would then be an admin everywhere, feedback included.

It is **not fixed in this run** — tightening RLS across both schemas is a live
change to every table and needs Fig's decision and its own rehearsal. The app
itself would not notice, because it reads through the service-role client, which
bypasses RLS entirely. **Recommended as the next step after this one.**

#### fig-standards has an uncommitted change

`kit/feedback/sql/feedback_action_items.sql.tmpl` is modified in that repo's
working tree, +43 lines, adding **section 7b** (the trigger that translates v1's
`new`/`fixed` on the way in, so the byte-identical v1 bubble keeps working after
v2 narrows the statuses). The install here picked it up and it is **in** the
migrations generated for this app. Nothing else in the kit differs from
`592c126`. Worth committing there.

#### Three things for fig-standards, in order of how much they matter

1. **The insert policy vs the v2 shim** (the 🔴 above). Kit v2 makes the bubble
   unable to send in any app that runs as the signed-in person. One line of the
   v1 insert policy, in v2's own migration.
2. **`feedback-mount.tsx` cannot coexist with an RLS adapter.** Importing
   `screenNameFor` / `FEEDBACK_IMAGES` from `./feedback-adapter` pulls
   `next/headers` into the browser bundle. Importing them from `./screen-names`
   and a small config module instead costs nothing and works in every app.
3. **The bubble still offers only Bug and Idea** — below.

#### A kit v2 gap worth naming

`feedback-bubble.tsx` still offers only **Bug** and **Idea**. v2 added the
**Question** kind, the CHECK accepts it and the view words it — but the panel has
no third choice, so a person cannot send one from the bubble. Verified at the
database level instead (a Question stores and lists correctly). The bubble needs
a one-line addition upstream.

---

### In-app help

**This repo has no in-app help system** — no `lib/manual.ts`, no
`content/manual/`, no article test. The standing rule is to report that rather
than invent one mid-run, as the 2026-12-04 run also did. So the four new screens
ship without articles, and they will keep shipping without them until a help
system is a planned step.

---

### Screenshots

All against `dev` on `localhost:3000`, Playwright 1.49.1 (pinned — `npx
playwright` pulls a Chromium build whose Chromium is not installed here).

**The bubble, on two different screens, both themes**

| Light | Dark |
|---|---|
| [Org Board](screens/2026-12-10-feedback-bubble-board-light.png) | [Org Board](screens/2026-12-10-feedback-bubble-board-dark.png) |
| [Events](screens/2026-12-10-feedback-bubble-events-light.png) | [Events](screens/2026-12-10-feedback-bubble-events-dark.png) |
| [the panel open](screens/2026-12-10-feedback-panel-light.png) | [the panel open](screens/2026-12-10-feedback-panel-dark.png) |

**A member — sends a Bug and an Idea, sees only her own, is refused the admin screen**

| Light | Dark |
|---|---|
| [My feedback](screens/2026-12-10-feedback-mine-member-light.png) | [My feedback](screens/2026-12-10-feedback-mine-member-dark.png) |
| [the owners' screen refuses her](screens/2026-12-10-feedback-admin-refused-member-light.png) | [refused](screens/2026-12-10-feedback-admin-refused-member-dark.png) |

**An admin — sees everyone's, and changes a status**

| Light | Dark |
|---|---|
| [the list](screens/2026-12-10-feedback-admin-list-light.png) | [the list](screens/2026-12-10-feedback-admin-list-dark.png) |
| [Feedback & action items](screens/2026-12-10-feedback-action-items-light.png) | [action items](screens/2026-12-10-feedback-action-items-dark.png) |
| [Feedback to talk through](screens/2026-12-10-feedback-talk-through-light.png) | [talk through](screens/2026-12-10-feedback-talk-through-dark.png) |
| [a status moved to Planned](screens/2026-12-10-feedback-admin-status-changed-light.png) | |

**The pair that proves "only their own" is real rather than a coincidence:**
Ann raised 4 and Bo raised 1. **Ann's screen shows 4. The admin's shows 5.**

**And two more**

* [the panel at 375px](screens/2026-12-10-feedback-panel-phone-light.png) — fits,
  **0px horizontal overflow** measured.
* [an existing busy screen, Division 4](screens/2026-12-10-existing-board-division4-light.png)
  — unmoved by the kit's CSS.

#### A non-admin replaying the admin's action

The note the admin had just moved to **Planned**. Bo, a plain member, replayed
the exact call the Save button makes:

```
set_feedback_status(<that note>, 'done')     -> REFUSED: That note could not be found, or it is not yours to change
set_feedback_status(<that note>, 'wont_do')  -> REFUSED: (same)
set_feedback_status(<that note>, 'open')     -> REFUSED: (same)
direct UPDATE status='done'                  -> no error, ROWS CHANGED: 0
```

**The row afterwards is unchanged byte for byte** — same `status`, same
`status_changed_at`, same `status_changed_by`. And the same call as the admin
still works (moved to Doing, then back to Planned), so the refusal is about who
is asking and not about the call being broken.

---

### What is NOT done, deliberately

* **`public` has not been touched.** Confirmed by catalogue query: every
  `feedback_*` object exists in `dev` only. The `--dev` path of the SQL runner
  **refuses** any file naming the `public` schema, and that fence was tested.
* Nothing merged to `main`. Nothing deployed. No production deploy ID changed.
* No test note exists anywhere but `dev`.

---

### Next, once Fig says go

1. Back up `public.feedback_notes` (it does not exist yet — the backup is the
   catalogue proof that it does not).
2. Apply, **in this order**, to `public`:
   `0024_feedback_from_inside_the_app_public.sql`,
   `0025_feedback_action_items_public.sql`,
   `0026_feedback_insert_policy_after_v2_public.sql`.
   **All three.** Stopping after 0025 leaves the bubble unable to send anything —
   that is the 42501 above.
3. Merge `feat/feedback-kit` to `main`.
4. README pre-deploy checklist — `git status --porcelain`,
   `git diff --quiet origin/main`, confirm what rides along.
5. `vercel deploy --prod`.
6. **Read-only** production check plus one production screenshot of the bubble.
   No test notes written to `public`.

Rollback if needed: deploy `dpl_8itREykmDnhSKDGKv9fy8sM4G72y` (`d31cc40`), and
`0025_feedback_action_items_rollback_public.sql` for the schema.
