# Run report — 2026-12-10 — ot-committee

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

**2. The theme toggle "empty box" — it was never empty.** Diagnosed rather than
guessed: on both `/board` and `/settings/feedback`, in both themes, the SVG is
present, 16×16 in the DOM, with a computed colour and **no console errors**.
Captured at 8× it is a perfectly clean moon.

It was a **legibility** problem. The glyph is a thin outline — stroke 1.8 on a
24 viewBox is about **1.2px** once drawn — in `--muted` grey inside a bordered
box. At normal size that reads as an empty box, which is exactly how Fig saw it.
Now `--text` instead of `--muted`, and 18px instead of 16.

It is **app-wide**, in the account bar, not anything to do with Feedback — Fig
simply happened to be looking at that screenshot. And a 1440px full-page
screenshot cannot evidence an 18px icon either way, so the proof is the account
bar captured at 4×.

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
| Deploy | **`dpl_7vNLLfGg8aySf2WfLD9rdbtGdmSv`** (commit `51483c5`) |
| Rollback | `dpl_8itREykmDnhSKDGKv9fy8sM4G72y` (`d31cc40`), then `dpl_GTSZCLjJQVq12XioQdzdf8Edm5M7` (`fe1c62a`) |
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
  · [dark](screens/2026-12-10-PRODUCTION-feedback-dark.png)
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
