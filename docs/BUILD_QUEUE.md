DRAFT - Fig to confirm

# Build queue: ot-committee

The OT Committee coordination app (Next.js + Supabase + Vercel, live at https://ot-committee.vercel.app): org board, posts and hats, weekly stats with graphs, wins, meeting minutes, events with checklists, and member invites. The newest work is a weekly "upline stat report" that rebuilds the committee's 13-line paper stat form from what members already report, with a .docx download. It sits unfinished on branch `wip/upline-report`, and its migration `0023_upline_report.sql` has not been run on either schema.

| # | Step | Status | Notes |
|---|------|--------|-------|
| 0 | Invite a whole committee in one paste | Done | Commit bbcaa53 on main, deployed to production (dpl_EahQeiVDgaSy338xSfZcBAWT86i5). Still needs a live check: read-only on production, full paste test on dev. |
| 1 | Finish and review the upline report | Next | Branch `wip/upline-report` (40d3883). Migration 0023 not applied anywhere. Adds the `docx` dependency. |
| 1b | Sign in with Google | Done | Fig's two live sign-ins both behaved correctly. His Google identity linked to his SAME auth user; nothing was created for the uninvited account. Baseline comparison in `docs/run-report-2026-12-04.md` (Run 05:48). |
| 1c | Name the signups-disabled refusal | Done | **Live**: merged as fe1c62a, deployed `dpl_GTSZCLjJQVq12XioQdzdf8Edm5M7`. Fig confirmed the both-cases wording stays. |
| 1d | Create the auth user when a member is invited | Done | Backfill applied to production (13 accounts, nobody emailed), merged as d31cc40, deployed `dpl_8itREykmDnhSKDGKv9fy8sM4G72y`. Members with no account: 14 → 1. |
| 1e | The one unusable member address | Waiting on Fig | Member `351be482-6d80-4701-af71-c93558752b11` has an address with no dot in the domain, so it was skipped. Fig is sending the real one; correct it in Settings > Members, then re-run the backfill dry run for that one row. |
| 1f | **The shared feedback bubble (UX standards, step 1)** | **Done — LIVE** | fig-standards `kit/feedback` v2, `--no-pictures`. Merged `51483c5`, deployed `dpl_7vNLLfGg8aySf2WfLD9rdbtGdmSv`, then re-deployed **`dpl_3aEbZTL4ipcYTcCQ1bQG3AM4tU9q`** (`11ca23c`) with the theme toggle's real fix. 0024/0025/0026 applied to **both** schemas (one file per schema); `dev` and `public` verified identical. Fig's three fixes in `1942f02`. Found and fixed a kit v2 defect that made the bubble unable to send under RLS (0026). Production check read-only, `public.members` fingerprint unchanged, no test notes on production. `docs/run-report-2026-12-10.md`. |
| 1g | Tighten RLS on the app's own tables | **Done — LIVE** | **Found 2026-12-10, pre-existing and not the kit's.** Every table since 0001 carries `<table>_authenticated_all for all to authenticated using (true)`, so any signed-in member can read and write any table — including their own `members.role` — straight from a browser with the public anon key. Proved on `dev` and put back. The app would not notice a fix (it reads through the service role), but this is a live change to every table in both schemas and needs Fig's decision. Built and proved on **`dev` only** as 0027 (+ a rehearsed rollback): 23 `using(true)` policies → 0, self-promotion refused, every page fine as member and admin, the feedback kit still working. **Stopped before `public`** because the check Fig asked for found that the feedback kit reads `members` through the cookie client, so `members` needs a narrow SELECT-only policy rather than none. Fig said yes (2026-12-10 17:19). **0027 applied to both schemas.** 23 `using(true)` policies → 0; `members` read-only (own row, or all if admin) and writable by nobody over the API; the self-promotion probed on production answers 0 rows changed with `public.members` unchanged. All 10 signed-in pages still render real content (counted, not just 200s). `supabase-live-rls.sh`: ot-committee **PASS**, was 23 WARN. |
| 1i | **In-app help + a guided tour for every page (UX standards, step 2)** | **Done — LIVE** | Fig said yes 2026-12-10 22:18. Merged `53323ef`, deployed **`dpl_5wDucn7zBVKZtjmm3fTb9Zppjxb4`**. One list `lib/manual.ts` (18 pages, 48 tour stops), 18 written articles, Help in the top bar beside Sign out, `/help` index (13 articles as a member, 18 as an admin). `scripts/check-manual.mjs` runs from `prebuild` and as `npm test` and fails the build on a page with no article, an article with no page, a stub, an orphan file, a tour outside 2–4 stops or a stop pointing at words the app no longer has — each proved by breaking it. **No migration.** Production check read-only: `public.members` fingerprint unchanged, all four pages answer with the right article. `docs/run-report-2026-12-10.md` (Runs 22:10 and 22:45 UTC). |
| 1j | **"About this page" strip (UX standards, step 2b)** | **Done — LIVE** | Fig said yes with two tweaks 2026-12-11 15:52, both in. Merged `c49b783`, deployed **`dpl_J1DjuXznUD6HezpzJPpnTmk21Mtc`**. A phone starts on the one-line form (a person's choice still wins and still sticks per page); the strip sits inside each page's own wrapper so it lines up with the heading below it — measured 0px apart on five pages whose widths run 720 to 1400, with `.ob-introwrap` for the full-bleed board. 26 assertions pass on dev, light, dark and phone. **No migration.** Production check read-only, `public.members` unchanged. `docs/run-report-2026-12-11.md`. |
| 1h | Make `npm run lint` able to pass | Queued | **Pre-existing**, found at pre-flight 2026-12-10. No ESLint config and no ESLint dependency, so `next lint` opens an interactive setup prompt and never returns. `build` and `typecheck` both pass. Adds a dependency, so it needs Fig's go-ahead. |
| 2 | Paste in the 8 missing report definitions | Blocked | Needs the official form text from OTC Int (lines 2, 4, 5, 6, 7, 10, 11, 12). Only Fig has it. Comes after step 1. |
| 3 | Check that dev and public schemas match | Queued | Migrations are run by hand, so drift is possible. Read-only. |
| 4 | Projects as a second checklist parent (Slice 4 start) | Queued | CHECKLIST.md describes how. CONFIRM this is the next Slice 4 piece Fig wants. |
| 5 | Custom stat groups: creation screen | Queued | Storage exists since 0012; `lib/groups.ts` says the creation screen is "a later slice". CONFIRM it is still wanted. |

## 1. Finish and review the upline report

```
Repo figriver/ot-committee. Work only on branch wip/upline-report (do not touch main).
Read README.md first, especially the DB_SCHEMA, migration and deploy sections.

Goal: finish the weekly upline stat report at /stats/report (paper-like preview,
previous/next week navigation, .docx download at /stats/report/docx) and the
definition editor in Settings > Manage Stats.

1. Read the branch diff: git diff main...wip/upline-report. Key files:
   lib/upline-report.ts, lib/report-docx.ts, app/stats/report/, supabase/migrations/0023_upline_report.sql.
2. Rehearse migration 0023 on a copy first: run it against the `dev` schema only
   (search_path = dev). Check its closing SELECT: 13 stats on the report, 5 with definitions.
   Run it a second time to prove it is safe to re-run. Do NOT run it on `public`.
3. With DB_SCHEMA=dev, finish whatever is unfinished, then npm run typecheck and npm run build.
4. Push the branch and get its Vercel preview URL. CONFIRM the preview uses DB_SCHEMA=dev;
   if it would use public, stop and ask Fig.
5. Screenshot the report on the preview URL and attach a downloaded .docx.
6. Do not merge and do not apply 0023 to public. Fig looks first.

Done when: a screenshot on the preview URL shows /stats/report for one week with the
header (committee name, week ending), all 13 numbered lines with values, the definitions
for lines 1, 3, 8, 9 and 13, a visible "definition missing" marker on the other 8, and
the week arrows and Download .docx button. The .docx opens in Word and matches.
```

## 1b. Sign in with Google

```
Repo figriver/ot-committee, branch google-signin (off main at ce2c28b). Built 2026-12-04.

Google sign-in sits beside the magic link on /login and ends at the SAME allowlist
(a members row, matched case-insensitively) — enforced server-side in
app/auth/callback/route.ts, with lib/oauth-allowlist.ts holding the lookup and the
guarded delete of an orphan auth user.

Merged as 2b83bd8 and LIVE in production (dpl_G6ubakkVBLWdmtebTp85dLnzVQkL,
2026-12-04). Verified on the live site: magic link still works end to end, the
Google button reaches accounts.google.com, the callback refuses a bogus code.

Remaining, and only Fig can do it (needs a real Google consent screen), on
https://ot-committee.vercel.app/login:
1. Click "Continue with Google" as michael@figriverconsulting.com.
   Expect: the board, SAME auth user id 40f5106e-1e75-4678-9a08-a71ed2c87f62,
   identities ["email","google"], auth.users still 18, public.members still 29.
2. Click it again as a Google account on NEITHER allowlist. Expect:
   "This email hasn't been invited", no new auth.users row, no new members row.
3. Say done, and the run compares both against the baseline in the run report.

Rollback if either goes wrong: dpl_EahQeiVDgaSy338xSfZcBAWT86i5 (bbcaa53).
```

**Done 2026-12-04.** Both sign-ins behaved correctly underneath. Fig's Google
identity attached to his existing auth user (`40f5106e-…`, identities now
`["email","google"]`); `auth.users` still 18, `public.members` 29,
`dev.members` 5, nothing created for the uninvited account. The only fault was
the message that account saw — picked up as step 1c.

## 1c. Name the signups-disabled refusal

Live as `fe1c62a` / `dpl_GTSZCLjJQVq12XioQdzdf8Edm5M7`. Rollback:
`dpl_G6ubakkVBLWdmtebTp85dLnzVQkL`.

GoTrue logged `422: Signups not allowed for this instance` at 05:44:34 UTC and
bounced back with `?error=server_error&error_code=signup_disabled&…` — query
params, not a fragment — which hit the catch-all `google_failed` branch.
`/auth/callback` now keys on `error_code=signup_disabled` and sends that case to
its own notice; `google_failed` keeps cancelled / stale state / bad code /
network.

**Fig decides the wording.** The prompt asked for "This email hasn't been
invited". That shipped as a both-cases message instead, because the callback
never learns the email and **14 of the 29 members have no auth user yet** — they
would be told, falsely, that they are not invited. What is live:

> There's no account for that Google email yet. If you've been invited, request
> a magic link below — that finishes setting up your account, and Google
> sign-in will work from then on. If you haven't been invited, ask an admin to
> add your email.

**Fig chose to keep this wording (2026-12-04).** Settled.

Worth a re-test: the same uninvited Google account now gets the new message.

## 1d. Create the auth user when a member is invited

**Done 2026-12-04.** Fig approved; the backfill ran on production, the branch
merged as `d31cc40` and deployed `dpl_8itREykmDnhSKDGKv9fy8sM4G72y`. Full
detail in `docs/run-report-2026-12-04.md` (Run 06:22).

What shipped: `ensureAuthUser()` split out of `sendMagicLink`, called up front
by the invite so an address gets its account even when the mailer fails, plus
`scripts/backfill-auth-users.mjs`. Sends nothing (admin `createUser`, not
`inviteUserByEmail`). Sets `auth_uid` only — **not** `status`, because these
people have not signed in.

Result on production: **13 accounts created, nobody emailed.** `auth.users`
18 → 31, `public.members` still 29 rows with no role or status touched on any
row, all 13 linked. **Members with no account: 14 → 1.**

- Ledger / data rollback:
  `~/backups/ot-committee/backfill-ledger-public-20261204T0623Z.json`
  → `node scripts/backfill-auth-users.mjs --rollback <that> --apply`
- Pre-apply dump: `~/backups/ot-committee/pre-apply-2026-12-04T0622Z.json`
- Snapshot: `2026-12-04T05:29:34.893Z` · Deploy rollback:
  `dpl_GTSZCLjJQVq12XioQdzdf8Edm5M7`

Separate, needs nothing: **4 members have an auth user but a null `auth_uid`.**
They have an account and have never completed a sign-in; `auth_uid` fills in by
itself when they do. Google already works for them.

## 1e. The one unusable member address

Member `351be482-6d80-4701-af71-c93558752b11` was skipped by the backfill: its
address is 13 characters, one `@`, and **no dot in the domain** — no TLD, so it
is not a usable email. It dates from the original import (2026-07-20).

**That member has no way in at all today** — not Google, not the magic link.

Fig is sending the correct address. Then: correct it in Settings > Members, and
re-run the dry run — it will show that one row, and applies the same way.

A one-time reminder is scheduled for **2026-12-05 13:47 UTC** (routine
`trig_01KnWSSnJzknBHaLJH1ohXyD`, at https://claude.ai/code/routines). It reads
this file and stays quiet if 1e is marked done by then.

```bash
node scripts/backfill-auth-users.mjs --schema public          # expect 1 to create
node scripts/backfill-auth-users.mjs --schema public --apply \
     --ledger ~/backups/ot-committee/backfill-ledger-public-$(date -u +%Y%m%dT%H%MZ).json
```

## 1f. The shared feedback bubble (UX standards, step 1)

Branch `feat/feedback-kit` off `main` at `43f99eb`. Full detail in
`docs/run-report-2026-12-10.md`.

**What is live: nothing.** `public` has not been touched, nothing is merged,
nothing is deployed.

The two things this app needed that the kit does not assume:

- **Two schemas.** The kit's SQL is hard-qualified `public.` and its functions
  carry `set search_path = ''` on purpose, so this repo's usual schema-agnostic
  trick cannot work. One file per schema instead, **generated** by
  `scripts/split-kit-migration.mjs` from an allowlist, which refuses anything it
  does not recognise. Numbered 0024/0025/0026, leaving 0023 for
  `wip/upline-report`.
- **Data access.** New `lib/supabase/rls.ts` — a cookie-bound anon client pinned
  to `DB_SCHEMA`, used by the kit and nothing else. RLS enforces; identity comes
  from the session server-side and never from the client. The rest of the app
  keeps its service-role client.

**LIVE as of 2026-12-10.** Fig said yes after three fixes (the page shell on the
kit's screens, the theme-toggle legibility, and "anyone's phone number or email"
instead of "client"). Merged `51483c5`, deployed
`dpl_7vNLLfGg8aySf2WfLD9rdbtGdmSv`. 0024/0025/0026 are applied to **both**
schemas and verified identical. The production check was read-only:
`public.members` fingerprint unchanged, and **no test note exists on
production**.

Rollback, if it is ever needed:

```
deploy : dpl_7vNLLfGg8aySf2WfLD9rdbtGdmSv (51483c5), then
         dpl_8itREykmDnhSKDGKv9fy8sM4G72y (d31cc40)
schema : 0025_feedback_action_items_rollback_public.sql
         (rehearsed on dev inside an aborted transaction: it refuses, naming the
          rows, when a note sits on doing / handled_another_way / cant_reproduce,
          and puts v_feedback_notes and the 2-arg set_feedback_status back)
backup : ~/backups/ot-committee/pre-feedback-kit-public-2026-12-10T0756Z.md
```

Still open, and deliberately not done here:

- **Pictures are off.** A Storage bucket is not schema-split the way the tables
  are, so `dev` and `public` would share one. Turning them on means fencing the
  bucket per schema first, not flipping a flag.
- **No help article**, because this repo has no in-app help system at all.
- The three kit findings are fig-standards' `docs/BUILD_QUEUE.md` item 20
  (Fig, 2026-12-10). Nothing to send.

## 1g. Close the `using (true)` policies

**Done and LIVE, 2026-12-10.** Migration 0027 is applied to **both** schemas.
Detail in `docs/run-report-2026-12-10.md` (Run 17:19 UTC).

**What the hole was.** Every table since 0001 carried
`<table>_authenticated_all for all to authenticated using (true) with check
(true)` — 23 of them. RLS on, deciding nothing, with both schemas exposed
through PostgREST and a public anon key. Any signed-in member could read and
write every table from a browser, including setting their own `members.role` to
`admin`.

**What shipped.** 22 tables lost their policy outright — `authenticated` gets
nothing, and the app does not notice because it reads through the service role.
`members` is the exception Fig approved: a **SELECT-only** policy (own row, or
all of them if admin) and **no write policy at all**. It has to stay readable
because the feedback kit resolves who is signed in through it; it is now
unwritable, which is what closes the self-promotion. Two `security definer`
helpers (`app_current_member_id`, `app_current_member_is_admin`) exist so the
policy can ask "who is this?" without recursing into itself (42P17).

**Proved on production**, as a real signed-in member with the public anon key:
org-board tables hand back 0 rows, a write to `divisions` changes 0 rows, a
write to `members` changes 0 rows, and `public.members` is unchanged row for
row. All 10 signed-in pages still render real content — counted, not just
status-checked (`/board` 28 cards, `/settings/members` 31 rows).

`fig-standards/scripts/supabase-live-rls.sh`: **ot-committee PASS** (was 23
WARN).

Rollback: `0027_close_the_using_true_policies_rollback_public.sql` — rehearsed
on `dev`, and rehearsed again as apply-then-rollback against **production's own
catalogue** inside an aborted transaction (23 → 0 → 23). Backup of the 23
original policy definitions:
`~/backups/ot-committee/pre-0027-public-policies-2026-12-10T1719Z.json`.

## 1i. In-app help + a guided tour for every page (UX standards, step 2)

Branch `feat/help-and-tours` off `main` at `305f707`, commit `0804c71`. Full
detail in `docs/run-report-2026-12-10.md` (Run 22:10 UTC).

**LIVE as of 2026-12-10.** Fig said yes at 22:18 UTC; merged as `53323ef` and
deployed **`dpl_5wDucn7zBVKZtjmm3fTb9Zppjxb4`**. No schema change of any kind
was needed. The production check was read-only and `public.members` is
unchanged, row for row.

What it is: one list (`lib/manual.ts`) holding every nav page's href, slug,
title, one-sentence summary, audience and 2–4 stop tour; 18 written articles as
files in `content/manual/`; **Help in the top bar beside Sign out** opening the
article for the page you are on, with its tour; and `/help` listing every
article (admin pages only for admins). Mounted from `components/account-bar.tsx`
— the only thing every signed-in page draws — so a new page that draws the bar
gets its help with it.

The rule is now in this repo's CLAUDE.md and the build enforces the half a
machine can: `npm test` / `prebuild` → `scripts/check-manual.mjs`.

**Both open questions are answered (Fig, 2026-12-10 22:18):**

1. The feedback kit's three owner screens (`/settings/feedback`, `…/items`,
   `…/talk-through`) **stay uncovered here**, declared in `NOT_IN_MANUAL` and
   named out loud at the foot of `/help`. Their help belongs with the kit and is
   queued as **fig-standards build-queue item 24**.
2. The **"About this page" strip** is a yes, and is built — item **1j** below.

## 1j. "About this page", the strip at the head of each page

**Done and LIVE, 2026-12-11.** Merged `c49b783`, deployed
`dpl_J1DjuXznUD6HezpzJPpnTmk21Mtc`. Detail in `docs/run-report-2026-12-11.md`,
and the build of it in `docs/run-report-2026-12-10.md` (Run 23:05 UTC).

Fig, 2026-12-09: *"The tour should really be like a heading document on each
page. Like, this is what you do here. This is how you use it. Here's the
article that goes with it, and here's the tour that walks you through."*

Every page opens with the summary, the tour's stops as numbered steps, **Read
the guide**, **▸ Take the tour** and **▴ Hide**. Nothing is typed twice — it is
the same `lib/manual.ts` entry the Help panel and the tour read, asserted
character for character.

Fig's two tweaks (2026-12-11), both live:

1. **A phone starts on the one line.** A choice still wins and still sticks per
   page; only an untouched strip lets the screen decide.
2. **It lines up with the page content**, not the screen edge — the strip sits
   inside each page's own wrapper and inherits its centred inset (720px on a
   form, 1400 on the committee board). The org board has no content wrapper, so
   it gets `.ob-introwrap`, the same inset as its own heading.

`scripts/check-manual.mjs` fails the build when a page does not render the
strip, proved by taking it off Wins.

## 2. Paste in the 8 missing report definitions

```
Blocked until Fig provides the official OTC Int wording for report lines
2, 4, 5, 6, 7, 10, 11 and 12. Do not write or guess this text.

Once Fig has sent it, and only after step 1 is merged and 0023 is applied to public:
1. On dev, paste each definition in Settings > Manage Stats and check /stats/report.
2. Fig (or Fig's go-ahead) enters the same text on production through the app. No SQL on public.

Done when: a screenshot of /stats/report on the preview URL (dev data) shows all 13
lines with definitions and no "definition missing" markers.
```

## 3. Check that dev and public schemas match

```
Repo figriver/ot-committee, Supabase project ref aduhjzhvppkzjslzovwk. READ-ONLY on both schemas.

Migrations 0001-0022 are run by hand, so `dev` and `public` can drift. Using
information_schema / pg_catalog queries only (no writes), compare the tables,
columns, indexes and RLS policies of `dev` vs `public`. Check specifically that the
0018-0022 tables and columns exist in both (checklist_items, events, general_hats,
general_hat_groups, stat detail lines). Also confirm `dev` is still listed in the API's
exposed schemas.

Write the differences into the run report. Do not fix anything; list the exact
migration file(s) Fig would need to run for each gap.

Done when: the run report has a dev-vs-public table with a match/missing line per
migration 0001-0022, and a screenshot on the production URL (read-only) shows
/events and /stats loading without errors.
```

## 4. Projects as a second checklist parent (Slice 4 start)

```
Repo figriver/ot-committee. New branch slice4-projects off main. CONFIRM scope with Fig first.

Read CHECKLIST.md ("Adding a parent type"). Add `project` as a checklist parent:
a projects table with an owner member, a delete trigger that drops its items,
a registry entry in lib/checklist-parents.ts, and a /projects list + /projects/[id]
screen that reuses components/checklist-panel.tsx. Do not create a second checklist table.
New migration 0024 (or next free number): run on `dev` only. DB_SCHEMA=dev for all testing.
npm run typecheck and npm run build must pass. Push the branch; don't merge.

Done when: a screenshot on the branch preview URL shows a project page with a checklist
of at least 3 items (one assigned, one done with who/when, one unassigned), and the
project's open items show under "my actions" for its assignee.
```

## 5. Custom stat groups: creation screen

```
Repo figriver/ot-committee. New branch stat-groups-ui off main. CONFIRM Fig still wants this.

lib/groups.ts already resolves custom stat groups (storage from migration 0012) but there
is no screen to create them. Add an admin-only screen under Settings to create, rename,
reorder and delete a custom group and choose its stats, using the design tokens in
DESIGN.md. No schema change expected; if one is needed, stop and ask.
DB_SCHEMA=dev for all testing; npm run typecheck and npm run build must pass. Push; don't merge.

Done when: a screenshot on the branch preview URL shows a new custom group created in
Settings and that group appearing on the committee stats dashboard with its stats.
```

## Waiting on others

(nothing)
