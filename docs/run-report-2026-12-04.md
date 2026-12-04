# Run report — 2026-12-04

## Run 05:00 UTC — Sign in with Google (magic link kept as-is)

Branch `google-signin` off `main` (`ce2c28b`). **Not merged, not deployed** — Fig
chose "branch first" when asked. Nothing was run against `public`; every write in
this run was to `dev` or to a throwaway auth user the run then removed.

### What shipped (on the branch)

| File | What |
|---|---|
| `app/login/google-button.tsx` | new — "Continue with Google", above the magic-link form |
| `app/auth/callback/route.ts` | new — PKCE code exchange, then the allowlist check |
| `lib/oauth-allowlist.ts` | new — allowlist lookup + the guarded orphan delete |
| `lib/supabase/browser.ts` | new — browser auth client (cookie-stored PKCE verifier) |
| `app/login/login-form.tsx` | button + "or" divider above the existing form |
| `app/login/page.tsx` | notices for `not_invited` and `google_failed` |
| `app/globals.css` | `.auth-oauth`, `.auth-divider` (outline button; accent stays on the primary action) |

Magic link is untouched: it still lands on `/auth/confirm` and verifies at
`POST /auth/verify`. `/auth/callback` is new and is OAuth-only.

### How the allowlist is enforced (the read-only answer that started the run)

The allowlist is the **`members` table**, keyed on `lower(email)`
(`members_email_unique`, `0004_auth_members.sql`), always read with the
service-role client because `members` has RLS. Three enforcement points:
`app/login/actions.ts:27-45` (who gets a link), `lib/auth.ts:15-37`
(`getCurrentMember` / `requireMember` — the real gate on every page and action),
`app/auth/verify/route.ts:45-54` (links `auth_uid`, sets `status='active'`).
Google now joins at the same gate: the callback refuses anyone with no `members`
row, and `requireMember()` would refuse them again even if a session leaked.

### The deviation, and why

The prompt said: if the email is not invited, delete the auth user that was just
created. Implemented **guarded** instead, on Fig's decision, because `auth.users`
is **shared by `dev` and `public`** while the app only reads the one schema
`DB_SCHEMA` names:

- `public.members` 29 rows · `dev.members` 5 rows
- **27 production members have no `dev.members` row**
- **14 live auth users** belong to emails on the public list only

An unguarded delete during a `DB_SCHEMA=dev` test would have destroyed a real
member's shared auth account and stranded `public.members.auth_uid`. The guard in
`lib/oauth-allowlist.ts` deletes only when **all** hold: exactly one identity and
it is `google`; created in the last 60s; the email is on **neither** schema's
allowlist. No path creates a `members` row.

### Tests

Run with `DB_SCHEMA=dev` against Supabase `aduhjzhvppkzjslzovwk`.

**6(c) magic link still works — PASS, end to end.** Token minted with
`admin.generate_link` (returns the token, **sends no email**) for a dev-only
`@example.com` seed member:

```
generate_link http=200 | token minted: true | email sent: no
POST /auth/verify -> 303 http://localhost:3000/board
session cookie set: sb-aduhjzhvppkzjslzovwk-auth-token
GET /board (with cookie)  -> 200, org board rendered, 108,878 bytes
GET /board (no cookie)    -> 307 /login?redirect=%2Fboard
```

**Guard behaviour — PASS, running the real compiled `lib/oauth-allowlist.ts`
against live data:**

```
active allowlist schema: dev
[1] a public-only member, as a DB_SCHEMA=dev run sees them
    findAllowlistedMember -> null        (a dev run calls them uninvited)
    emailOnAnyAllowlist   -> true        (public.members protects them)
    27 production members are in this position
[2] a genuine stranger (hal-oauth-probe@example.invalid)
    emailOnAnyAllowlist   -> false
[3] an invited member (michael@figriverconsulting.com)
    findAllowlistedMember -> row, role=admin
[4] deleteOrphanAuthUser on a REAL account (40f5106e-1e75-4678-9a08-a71ed2c87f62)
    outcome -> kept_existing_account ; the auth user still exists afterwards
[5] deleteOrphanAuthUser on a throwaway stranger with an email identity
    outcome -> kept_existing_account ; test removed its own user, auth.users 18 -> 18
members rows unchanged: dev=5, public=29
```

**Callback error branches — PASS.** No params, `?error=access_denied`, and a bogus
code all 307 to `/login?error=google_failed`, with no cookie set.

**The button reaches Google — PASS.** Clicking it in Chromium lands on
`accounts.google.com` ("Sign in - Google Accounts") with `response_type=code`,
`scope=email profile`, `redirect_uri=https://aduhjzhvppkzjslzovwk.supabase.co/auth/v1/callback`,
and the PKCE verifier stored as the cookie
`sb-aduhjzhvppkzjslzovwk-auth-token-code-verifier` — which is what lets the server
route finish the exchange. No console errors on either login page.

### Not tested — needs a human at Google's consent screen

**6(a) invited email via Google, 6(b) uninvited Google account, and step 4 (same
user id, same posts/stats) are NOT verified.** They require completing Google's
sign-in with a real account; this run had no Google credentials and did not fake
one. The `'deleted'` outcome is therefore also unexercised — it needs a real
`google` identity.

Fig clicks on `http://localhost:3000` (decision 2). Baseline captured for the
comparison, `dev` schema, `michael@figriverconsulting.com`:

| | before |
|---|---|
| auth user id | `40f5106e-1e75-4678-9a08-a71ed2c87f62` |
| identities | `["email"]` |
| `auth.users` total | 18 |
| `dev.members` total | 5 (his row: admin, active, `auth_uid` set) |
| post_holders / stat_entries / stat_detail_lines | 3 / 23 / 3 |
| member_hours / checklist_items / events owned / wins | 11 / 2 / 1 / 0 |

Pass for 6(a) = same user id, identities becomes `["email","google"]`,
`auth.users` still 18, `dev.members` still 5, every count above unchanged.
Pass for 6(b) = `/login?error=not_invited`, no new `auth.users` row, no new
`members` row — and the Google account used must be on **neither** list.

### Redirect allowlist (step 5) — nothing to add for prod or localhost

Live Supabase Auth config, non-secret fields:

```
site_url       : https://ot-committee.vercel.app
uri_allow_list : https://ot-committee.vercel.app/**, http://localhost:3000/**
google enabled : true (client id and secret both set)
disable_signup : true
```

Production and localhost `/auth/callback` are both covered. **Vercel preview URLs
are not** — a preview's `redirectTo` would be rejected and bounced to `site_url`,
so Google sign-in cannot be exercised on a preview deploy until a preview wildcard
is added. Fig declined adding one for now (decision 3); testing is on localhost.

`disable_signup: true` means GoTrue most likely refuses to create a user for an
unknown Google email at all, so there is usually no orphan to delete. **Unproven**
— it needs a real Google sign-in. The guard is written to be correct either way.

### Proof

- ![Login page](screens/2026-12-04-login-google.png) — `docs/screens/2026-12-04-login-google.png`
- ![Not invited](screens/2026-12-04-login-not-invited.png) — `docs/screens/2026-12-04-login-not-invited.png`

Both from the **production build** (`next build` + `next start`) on localhost, not
the dev server. Not from the live site: this branch is not deployed.

### Needs Fig

1. Two Google clicks on `http://localhost:3000` — one as
   `michael@figriverconsulting.com` (expect: straight in, same account), one as a
   Google account on neither allowlist (expect: refused). Then this run can
   finish 6(a), 6(b) and step 4 with real numbers.
2. Review the branch, then deploy. Step 7 (production deploy + live screenshot) is
   **not done** — "branch first" was the answer, and this repo's rules say no
   merge to main until Fig looks.

### Housekeeping

- `npm install` had never been run here; baseline `typecheck` + `build` on the
  clean tree passed **before** any edit, and both pass on the branch.
- `/login` first-load JS goes 1.4 kB → 67.7 kB (170 kB total): supabase-js is now
  in the client bundle for `signInWithOAuth`. Expected; flagged in case it matters.
- This repo has **no in-app help system** (no `lib/manual.ts`, no `content/manual/`),
  so the login page has no article to update. Standing rule says to report it
  rather than invent one mid-run.
- `.env.local` was created locally (gitignored) from the project's API keys with
  `DB_SCHEMA=dev`, so these checks could run. No secret value was printed.
- `npx playwright` pulls a version whose Chromium (build 1255) is not installed
  here; the installed browsers are 1148/1208. Pin it: `npx playwright@1.49.1`.
- A broad `pkill -f next-server` in this run could have hit an unrelated
  `next-server (v16.3.6)` belonging to another project on this box. It survived,
  but the lesson stands: target the pid, not the name.

---

## Run 05:24 UTC — merged and deployed to production

Fig skipped the localhost Google clicks (he can't reach Hal's localhost from his
Mac) and approved putting `google-signin` live. Done: merged, deployed, live
checks green. **The two Google sign-ins themselves are still unverified** — they
are now waiting on Fig against the live site.

### 1. Backup

- **Supabase daily snapshot: `2026-12-03T05:29:42.529Z`, status COMPLETED** —
  about 24 h old at merge time. 7 daily snapshots retained
  (2026-11-27 … 2026-12-03). PITR is **off**; WAL-G physical backups are on.
- **No logical dump taken, and none needed:** `git diff --stat main...google-signin`
  is code and docs only — no `supabase/migrations/` change, no data write, no
  schema change.
- **Rollback target recorded before merging:** `dpl_EahQeiVDgaSy338xSfZcBAWT86i5`
  (bbcaa53), still `isRollbackCandidate: true`.

### 2. One code change before merging

`9db3a24` — the refusal cleanup can no longer decide the refusal. If
`emailOnAnyAllowlist` or the delete throws, the callback still signs the person
out and still shows "This email hasn't been invited", instead of 500ing and
leaving them holding a session. Made because this path ships to production
without a rehearsal. Typecheck and build green after it.

### 3. Merge and deploy — and the premise that turned out to be wrong

Merged `google-signin` into `main` as **`2b83bd8`** (`--no-ff`) and pushed.

**A push to `main` deploys nothing.** The Vercel project has **no Git link**
(`project.link` is `null`); nothing watches the repo. Waited 300 s after the push
and no deployment was created — not even QUEUED. Past production deploys carry a
`githubCommitSha` only because `vercel deploy` records the commit it was run
from. This answers the standing CONFIRM in `CLAUDE.md`, which is now corrected.

So the deploy was made by hand, following the README's own procedure, after
confirming the working tree was byte-identical to `origin/main`:

```
git status --porcelain   -> (empty)
git diff --quiet origin/main -> identical
HEAD = origin/main = 2b83bd8
vercel link --yes --project ot-committee   (creates .vercel, gitignored)
vercel deploy --prod --yes                 -> 46s
```

**Newest READY production deployment is the merge commit:**

| | |
|---|---|
| deployment | `dpl_G6ubakkVBLWdmtebTp85dLnzVQkL` |
| state / target | `READY` / `production` |
| commit | `2b83bd8` "Merge google-signin: Sign in with Google alongside the magic link" |
| aliases | `ot-committee.vercel.app`, `ot-committee-michael-figueroas-projects-4b19bf3f.vercel.app` |
| source | `cli` (not git) |

No rollback was needed; steps 2-4 all passed.

### 4. Live checks on https://ot-committee.vercel.app

**Magic link still works, end to end, on production.** Token minted with the
admin API (no email sent to anyone), using Fig's own address — whose
`public.members` row already held exactly the values `/auth/verify` writes, so
the write was a no-op, confirmed by reading the row either side:

```
public.members before: {"role":"admin","status":"active","auth_uid":"40f5106e-…"}
generate_link http=200 | token minted: true | email sent: no
POST /auth/verify     -> 303 https://ot-committee.vercel.app/board
session cookie        : sb-aduhjzhvppkzjslzovwk-auth-token
GET /board (cookie)   -> 200, board rendered, 87,197 bytes
GET /board (no cookie)-> 307 /login?redirect=%2Fboard
public.members after : {"role":"admin","status":"active","auth_uid":"40f5106e-…"}
row unchanged by the test: true
```

**The Google button reaches Google from the live site.** Clicking it in Chromium
against production lands on `accounts.google.com` ("Sign in - Google Accounts"),
`response_type=code`, `scope=email profile`,
`redirect_uri=https://aduhjzhvppkzjslzovwk.supabase.co/auth/v1/callback`, with the
PKCE verifier stored on the production origin as
`sb-aduhjzhvppkzjslzovwk-auth-token-code-verifier`. No console errors on
`/login` or `/login?error=not_invited`.

**The live callback still refuses junk:** `?code=bogus` and no-code both 307 to
`/login?error=google_failed`.

Screenshots, both from production:

- ![Live login](screens/2026-12-04-prod-login-google.png) — `docs/screens/2026-12-04-prod-login-google.png`
- ![Live not-invited](screens/2026-12-04-prod-login-not-invited.png) — `docs/screens/2026-12-04-prod-login-not-invited.png`

### 5. Baseline, taken 2026-12-04 05:33 UTC

```json
{
  "auth_users_total": 18,
  "fig_auth_user_id": "40f5106e-1e75-4678-9a08-a71ed2c87f62",
  "fig_identities": ["email"],
  "fig_app_metadata_providers": ["email"],
  "fig_last_sign_in_at": "2026-12-04T05:31:44.131573Z",
  "public_members_total": 29,
  "dev_members_total": 5,
  "newest_auth_user_created_at": "2026-09-09T14:52:05.402295Z"
}
```

(`fig_last_sign_in_at` is 05:31 because of the magic-link check above, not a
Google sign-in.)

### 6. Waiting on Fig — the two live sign-ins

Still **not verified**: an invited member landing in their existing account via
Google, and an uninvited Google account being refused with nothing left behind.
Both need a human at Google's consent screen.

On https://ot-committee.vercel.app/login:

1. **Continue with Google as `michael@figriverconsulting.com`** → expect the board.
2. **Continue with Google as an account on neither list** → expect
   "This email hasn't been invited".

Pass conditions, against the baseline above:

| Check | Pass |
|---|---|
| Fig's auth user id | still `40f5106e-1e75-4678-9a08-a71ed2c87f62` |
| Fig's identities | `["email","google"]` — a second identity on the SAME user |
| `auth.users` total | 18 (no duplicate for Fig, nothing left over for the stranger) |
| `public.members` | 29 |
| `dev.members` | 5 |

If instead `disable_signup: true` makes GoTrue refuse to link the Google identity
to Fig's existing account, test 1 will fail at Google's side with a sign-up error
rather than land on the board — that is the one behaviour this run could not
rehearse, and it is why Fig's click is the test.

### Housekeeping

- `CLAUDE.md` corrected: the deploy line no longer says production comes from a
  push to `main`, and the latest-deploy line now names `2b83bd8` /
  `dpl_G6ubakkVBLWdmtebTp85dLnzVQkL` with bbcaa53 as the rollback target.
- `.vercel/` was created by `vercel link`; it is gitignored and not committed.
- Production env vars were listed but **not decrypted**; `DB_SCHEMA` is set on the
  production target, value unread. Its effect was confirmed behaviourally instead:
  the live board renders the real committee record.

---

## Run 05:48 UTC — why the stranger saw "Google sign-in didn't complete"

Fig's two live Google sign-ins both behaved correctly underneath; only the
**message** on the second one was wrong. This run found the exact error,
split it out of the catch-all branch, and deployed the fix to production.

Live now: **`dpl_GTSZCLjJQVq12XioQdzdf8Edm5M7`** (`fe1c62a`).
Rollback target: `dpl_G6ubakkVBLWdmtebTp85dLnzVQkL` (`2b83bd8`).

### 1. The exact error the callback received (read-only)

Found in the Supabase logs. Two notes on getting there, for next time: the
`auth.audit_log_entries` table is **empty** (0 rows, all time — nothing is
retained there), and the Management API's `logs.all` endpoint is **gone** (410).
The working query is the unified `logs` table:

```
GET /v1/projects/{ref}/analytics/endpoints/logs
    ?sql=select timestamp, event_message, log_attributes from logs ...
    &iso_timestamp_start=...&iso_timestamp_end=...
```

The stranger's attempt, **2026-12-04 05:44:34 UTC**, GoTrue's own log line:

```json
{"component":"api","error":"422: Signups not allowed for this instance",
 "level":"info","method":"GET","msg":"422: Signups not allowed for this instance",
 "path":"/callback","referer":"https://ot-committee.vercel.app",
 "request_id":"01a23f95-3be4-7ecc-af48-e7d084d5ee45","time":"2026-12-04T05:44:34Z"}
```

Sequence: `/authorize` → Google consent (completed, `prompt=consent`) →
`/auth/v1/callback` with a real Google code → **422** → 302 back to
`/auth/callback`. Fig's own successful sign-in was earlier, at 05:35:08.

**Fig's diagnosis was right.** `disable_signup: true` (re-confirmed live this
run) makes GoTrue refuse to create the user, and it bounces back with an error
instead of a code — which landed on `google_failed`.

Two things the logs did **not** record, so they were established separately:

- **Query string or hash fragment?** This decides whether the server can see the
  error at all. The Supabase edge log stores the request but not the `Location`
  header, so it was measured directly against the live auth endpoint:

  ```
  GET /auth/v1/callback?code=bogus&state=bogus
  -> location: https://ot-committee.vercel.app?error=invalid_request
       &error_code=bad_oauth_state&error_description=OAuth+state+parameter+is+invalid
  ```

  **Query params, not a fragment** — so `/auth/callback` can read them
  server-side, and the fix belongs where the rest of the gate already is.

- **The exact `error_code`.** Taken from the same refusal on a non-OAuth
  endpoint (signups are disabled, so this created nothing — `auth.users` 18
  before and after, 0 rows matching the probe address):

  ```
  POST /auth/v1/signup  ->  HTTP 422
  {"code":422,"error_code":"signup_disabled","msg":"Signups not allowed for this instance"}
  ```

So the real redirect is:

```
/auth/callback?error=server_error
              &error_code=signup_disabled
              &error_description=Signups+not+allowed+for+this+instance
```

### 2. The fix, and one deliberate deviation on the wording

`app/auth/callback/route.ts` now splits the signups-disabled refusal out of
`google_failed`, keyed on **`error_code=signup_disabled`** (the stable
machine-readable value) with the message text as a fallback if a GoTrue release
ever stops sending the code. `google_failed` keeps every real failure:
cancelled at the consent screen, stale state, bad code, network.

**The notice does not say "This email hasn't been invited", and it should not.**

The prompt asked for that wording. It would be false for a large part of the
committee, so a message true for both cases shipped instead:

- The callback **never learns the email**. GoTrue refuses before any identity
  exists, so the redirect carries only error params. There is no way to tell a
  stranger from a member at this point.
- An auth user is created when a **magic link is sent** (`lib/magic-link.ts`),
  not when a member is invited. Measured on production:

  | | |
  |---|---|
  | `public.members` | 29 |
  | …with `auth_uid` set | 11 |
  | …with **no `auth.users` row at all** | **14** |

  So **14 of 29 real, invited members** would hit this exact error on their
  first Google click and be told they are not invited — and sent to an admin for
  an invite they already have.

What ships instead, true for both and naming the way out for each:

> There's no account for that Google email yet. If you've been invited, request
> a magic link below — that finishes setting up your account, and Google
> sign-in will work from then on. If you haven't been invited, ask an admin to
> add your email.

That second clause is verified behaviour, not a guess: the magic link creates
the auth user, and Google then links onto it. Fig's own sign-in is the proof —
one user id since July, `google` identity added today at 05:35:08.

`not_invited` is untouched and still fires for its own case: a session that
reached us but has no `members` row.

**Fig's call if he wants it:** the literal "This email hasn't been invited" is a
one-line swap in `app/login/page.tsx`. The better fix is to stop the case
existing — create the auth user when a member is invited, and backfill the 14.
That is a live data change, so it is queued as a step, not done here.

### 3. Tests — every branch, locally and on production

Production build + `next start`, then the same six against the live site.
No `set-cookie` on any of them:

| Callback query | Lands on |
|---|---|
| `error=server_error&error_code=signup_disabled&error_description=Signups+not+allowed…` | `/login?error=no_account` |
| same, `error_code` stripped (text fallback) | `/login?error=no_account` |
| `error=access_denied&error_code=user_denied` (cancelled) | `/login?error=google_failed` |
| `error=invalid_request&error_code=bad_oauth_state` | `/login?error=google_failed` |
| `?code=bogus` | `/login?error=google_failed` |
| no params | `/login?error=google_failed` |

All three notices render on production: `no_account`, `google_failed`,
`not_invited`.

`npm run typecheck` and `npm run build` pass (clean before the edit and after).
`npm run lint` is **not usable** here: `next lint` is deprecated and prompts
interactively to configure ESLint, so it cannot run non-interactively. Flagged,
not worked around.

### 4. Database check against the 05:33 baseline — read-only, all PASS

```json
{"auth_users": 18, "identities": 19, "public_members": 29, "dev_members": 5,
 "new_auth_users_today": 0, "newest_auth_user_created_at": "2026-09-09T14:52:05Z",
 "fig_identities": ["email", "google"], "checked_at": "2026-12-04T05:56:50Z"}
```

| Check | Baseline | Now | |
|---|---|---|---|
| Fig's auth user id | `40f5106e-1e75-4678-9a08-a71ed2c87f62` | same | PASS |
| Fig's identities | `["email"]` | `["email","google"]` on the **same id** | PASS |
| `auth.users` | 18 | 18 | PASS |
| `public.members` | 29 | 29 | PASS |
| `dev.members` | 5 | 5 | PASS |

- **Google linked to the existing account, it did not make a new one.** Exactly
  one identity was created today (`google`, 05:35:08.843 UTC) and it hangs off
  Fig's July user. `auth.users` newest row is still 2026-09-09 — nothing created
  today at all.
- **Nothing left over for the stranger.** `new_auth_users_today` is 0, which is
  expected and stronger than the guard: GoTrue refused to create the user, so
  `deleteOrphanAuthUser` had nothing to clean up. The `'deleted'` outcome
  remains unexercised, and on this instance it probably never will be — while
  `disable_signup` is on, an orphan cannot be created in the first place.

### 5. Can we refuse before Google's consent screen?

**No.** The flow leaves our site at the Google button and the email first exists
on the return leg, so there is nothing to check against the allowlist until
Google has already asked the person to consent — the only ways to move the
refusal earlier would be to ask for an email on `/login` first (which would leak
who is on the invite list) or Google's `hd=` domain hint (one hosted domain, and
the committee's members are on mixed consumer domains).

### Proof

- ![Live, signups-disabled notice](screens/2026-12-04-prod-login-no-account.png) — `docs/screens/2026-12-04-prod-login-no-account.png`, from https://ot-committee.vercel.app
- ![Local build](screens/2026-12-04-login-no-account-local.png) — `docs/screens/2026-12-04-login-no-account-local.png`

### Needs Fig

1. **Wording** — keep the accurate both-cases notice (shipped), or swap to the
   literal "This email hasn't been invited" he asked for. Recommend keeping it.
2. **The real fix** — create the auth user at invite time and backfill the 14
   members who have none, so Google works on their first click. Queued as step
   1c; it touches live data, so it needs his OK and the SQL in the ask.

### Housekeeping

- A **re-test is worth doing**: the same uninvited Google account now gets the
  new message. Nothing was created last time, so the account is in the same
  state as before.
- No schema change, no migration, no write to `public` or `dev` in this run.
  Every database call was a `SELECT` through a guarded read-only runner.
- Backup: covered by the Supabase daily snapshot (`2026-12-03T05:29:42Z`,
  COMPLETED); this run changed no data, only two source files.
- Still **no in-app help system** in this repo, so the login page has no article
  to update alongside this behaviour change. Reported, not invented mid-run.
- The stranger's Google authorization code appears in the Supabase logs; it is
  single-use, was consumed at 05:44:34, and is deliberately not reproduced here.

---

## Run 06:04 UTC — the backfill, planned and rehearsed, NOT run on production

Fig's answers: keep the both-cases wording (so nothing changed there), and yes
to creating auth users for the members who have none.

**Nothing was written to `public`.** The code is on branch
`invite-creates-auth-user` (`3952fb3`), **not merged and not deployed**. The
backfill has been rehearsed on `dev` and rolled back. It waits on Fig.

### 1. Who it touches — 13, not 14

Still 14 members with no auth user, but one of them **cannot be backfilled**:

```
SKIP  351be482-6d80-4701-af71-c93558752b11   not a well-formed email address
```

Its address is 13 characters shaped `xxxxxx@xxxxxx` — one `@`, and **no dot in
the domain**, so there is no TLD. It dates from the original import
(2026-07-20) and its `status` is `active` though `auth_uid` is null. The admin
API will reject it. **Only Fig can fix that address**, and no guess should be
made at it. Everything else proceeds without it.

So the script creates **13** accounts. The 13 target member ids, all
`role=member`, all `status=invited` (fingerprint = first 12 hex of the
sha256 of the lowercased address, so rows can be matched without naming
anyone):

| # | member id | fp |
|---|---|---|
| 1 | `03b12abd-0068-4ac6-b90e-c583d72d0891` | `8f762df8c740` |
| 2 | `1da4bca8-c1ed-4a8c-9e1e-91201ecda75a` | `f4bc58d595d0` |
| 3 | `460ff2ac-71e7-475b-954d-2828d468483e` | `9e089cd432cf` |
| 4 | `5ec175f8-0237-4bb2-8b61-6adab7f4e83d` | `d2b8218e6fdc` |
| 5 | `6ea53b2b-34e1-4301-ad9a-c39e76d7a843` | `2aec83a8cb55` |
| 6 | `8a110526-a2c9-4612-813a-dc5a438c0868` | `b27f4f7849cf` |
| 7 | `ac0edcc1-3ac5-4680-bde2-a384b70c4e19` | `f32f4c1127b7` |
| 8 | `b4eea097-1b66-4a41-9236-281848e0dbaa` | `84fe1bda4160` |
| 9 | `cdbfa64f-d25a-4fb1-925d-306b3c9d23ce` | `8bd8355b6a34` |
| 10 | `dd828b23-42de-4569-bb07-9bad455f51b7` | `a2419edfa670` |
| 11 | `dfce8019-2878-4dac-8151-a8a50fe302bc` | `c3cf1d063314` |
| 12 | `e622d476-afa8-444d-8b67-e0bd5b7df988` | `f8b45019f2fd` |
| 13 | `f01cc135-3098-465d-a554-1d1ad8624584` | `4a2b3c103e73` |

A second, **separate** finding, not part of this backfill and needing nothing:
**4 members already have an auth user but a null `auth_uid`**. They have an
account and have simply never completed a sign-in; `auth_uid` fills itself in
when they do. Google already works for them today.

### 2. The change

| File | What |
|---|---|
| `lib/magic-link.ts` | `ensureAuthUser(email)` split out of `sendMagicLink`, returns the user id, idempotent |
| `app/settings/members/actions.ts` | invite now calls it up front for every address and links `auth_uid`; a failure is per-address and reported |
| `scripts/backfill-auth-users.mjs` | new — the same thing for members who already have none, plus its own rollback |

`admin.createUser({ email, email_confirm: true })` **sends nothing**. It is not
`inviteUserByEmail`. No member is contacted by any of this.

The invite still sends its magic link as before. What changed is that account
creation no longer *depends* on that send succeeding — which is the whole bug,
since the mailer rate-limits and the code already expects it to.

**`status` is deliberately left alone.** The sign-in paths set
`status='active'` because someone just signed in. These 13 have not, and
flipping them would wrongly report 13 members as active on the members screen.
The backfill sets `auth_uid` and nothing else. This is a conscious deviation
from "the same way the magic-link flow does today" — the *linking* is copied,
the status change is not.

Worth knowing for the risk assessment: **this grants nobody anything.**
`lib/auth.ts` gates on the members row matched by **email**, not on `auth_uid`.
These 13 were already fully entitled; they just had no account to sign in with.

### 3. Safety built into the script

- Dry run unless `--apply`.
- Rejects a malformed address itself rather than letting the admin API decide.
- Never creates, deletes or edits a members row; never touches a member who
  already has an auth user.
- Prints **no email addresses** — member ids and fingerprints only.
- Writes a ledger of exactly what it created, which `--rollback` consumes.

### 4. Backups, taken before any write

- **Supabase snapshot `2026-12-04T05:29:34.893Z`, COMPLETED, physical.** Taken
  before any of today's work. 8 retained; PITR is off.
- **Logical dump:** `/home/claude-hal/backups/ot-committee/pre-backfill-2026-12-04T0604Z.json`
  — all 18 `auth.users` ids, all 19 `auth.identities` (id, user_id, provider),
  and `public.members` + `dev.members` as (id, auth_uid, role, status).
  **Ids and links only — no emails, names or phones.**

### 5. Dev rehearsal — done, and rolled back

Seeded one throwaway dev member (`@example.invalid`) with no auth user, ran the
backfill, proved it, rolled it back, removed the seed.

```
seed      dev member 176c37d6-…  auth_uid=null   auth_users 18, dev_members 6
dry run   WOULD CREATE member 176c37d6-…  (+ SKIP the malformed dev row)
apply     CREATED member 176c37d6-…  auth_user 27c7856a-8bd8-4987-8351-15b505a00201
inspect   linked ok: true            auth_users 19
signin    user id before == after    -> SAME user id, auth_users still 19
rollback  deleted + unlinked         auth_users 18, auth_uid back to null
cleanup   seed member removed        auth_users 18, dev_members 5
```

**The backfilled account is structurally identical to the one Google linked onto
this morning** — which is the evidence that Google will work on these members'
first click, rather than an assumption:

```
backfilled user: provider=email, identities=["email"], confirmed=true
Fig's user before his Google sign-in: identities=["email"]
Fig's user after:                     identities=["email","google"], SAME id
```

(The skip path was exercised on real data without being contrived: `dev` has its
own malformed-address row, `ed7dd09a-…`.)

**Live state is back to the baseline, verified field by field against the dump:**

```
auth_user_ids    baseline= 18  now= 18  identical=True
identities       baseline= 19  now= 19  identical=True
public_members   baseline= 29  now= 29  identical=True
dev_members      baseline=  5  now=  5  identical=True
```

### 6. The exact production run, when Fig says go

```bash
cd ~/ot-committee && git checkout invite-creates-auth-user

# 1. dry run — prints the 13, changes nothing
node scripts/backfill-auth-users.mjs --schema public

# 2. apply
node scripts/backfill-auth-users.mjs --schema public --apply \
     --ledger ~/backups/ot-committee/backfill-ledger-public-$(date -u +%Y%m%dT%H%MZ).json
```

Expected after: `auth.users` 18 → **31**, each new user linked to its member row,
`public.members` still **29** rows, no row created or deleted, `status`
untouched, nothing emailed.

**Rollback:**

```bash
node scripts/backfill-auth-users.mjs --rollback <that ledger> --apply
```

It deletes exactly the auth user ids in the ledger and nulls `auth_uid` only
where it still points at the user it made (`.eq('auth_uid', …)`), so a member who
signed in meanwhile is left alone. Behind that: the snapshot and the logical dump.

### 7. Still needs Fig — three things

1. **Go/no-go on the backfill** against `public` (the command above).
2. **The malformed address** on member `351be482-…` — only he can supply it.
   Until then that member cannot use Google (the magic link can't reach them
   either, so this is a pre-existing gap the backfill merely surfaced).
3. **Merging/deploying the branch.** Held per his instruction: the invite-flow
   change does not ship until the backfill is approved too.

### Housekeeping

- Every production database call this run was a `SELECT` through the guarded
  read-only runner, or the dry run, which writes nothing.
- No schema change, no migration.
- Still no in-app help system in this repo. The members/invite screen's
  behaviour changes on this branch and there is no article to update alongside
  it — reported, not invented mid-run.
- `npm run typecheck` and `npm run build` pass on the branch. `npm run lint`
  remains unusable (deprecated `next lint` prompts interactively).

---

## Run 06:22 UTC — backfill applied to production, branch merged and deployed

Fig approved all three. The backfill ran on `public`, the branch merged, and
production is deployed. **13 auth users created, nobody emailed, no member row
created, deleted or re-statused.**

Live: **`dpl_8itREykmDnhSKDGKv9fy8sM4G72y`** (`d31cc40`).
Rollback (deploy): `dpl_GTSZCLjJQVq12XioQdzdf8Edm5M7` (`fe1c62a`).
Rollback (data): the ledger, below.

### 1. Before the write

- No drift since the 06:04 dump — all four tables byte-identical, so the
  approved plan still described reality.
- **Fresh pre-apply dump:**
  `/home/claude-hal/backups/ot-committee/pre-apply-2026-12-04T0622Z.json`
  (auth user ids, identities, member links; **ids only, no emails or names**).
- Behind it: Supabase snapshot `2026-12-04T05:29:34.893Z`, COMPLETED, physical.
- **Dry run first.** Same 13 member ids, same fingerprints, same single skip as
  the list Fig approved — nothing had changed underneath.

### 2. The apply

```
Schema: public   Mode: APPLY   Members: 29   Already have one: 15
To create: 13    Skipped: 1

SKIP     member 351be482-…   not a well-formed email address
CREATED  member 03b12abd-…   auth_user 135f7e71-17ea-4157-b400-7ed59fe19667
CREATED  member 1da4bca8-…   auth_user 14f04e42-8b93-428f-8092-9587543987c4
CREATED  member 460ff2ac-…   auth_user 0955bb34-0854-4d7b-8fa3-6be781360374
CREATED  member 5ec175f8-…   auth_user f305eb3d-4815-4118-8174-fc10fc482391
CREATED  member 6ea53b2b-…   auth_user 0cfd5327-69fc-4fa0-ac4d-c20bfc982dcb
CREATED  member 8a110526-…   auth_user a0901c2b-4606-4c99-8ee7-babdba630a64
CREATED  member ac0edcc1-…   auth_user 72216995-d560-4d76-9bbc-75cc89f0af57
CREATED  member b4eea097-…   auth_user 4e340a7c-a06b-481b-b79a-dd6c0519de49
CREATED  member cdbfa64f-…   auth_user e12c3858-4a69-417d-942d-b18ed17f254c
CREATED  member dd828b23-…   auth_user 70f7d9a4-aa7d-4f74-97bd-6705479b90c1
CREATED  member dfce8019-…   auth_user d4a606c3-2354-4e28-b6c5-b6c195e72a3a
CREATED  member e622d476-…   auth_user fd962d31-52c1-4b1c-ad49-2b42697bef95
CREATED  member f01cc135-…   auth_user 8e222b46-0f61-458d-a38a-76c05ea5cc69
```

No failures. **Ledger (the rollback input):**
`/home/claude-hal/backups/ot-committee/backfill-ledger-public-20261204T0623Z.json`

### 3. Verified against the pre-apply dump — exactly 13 changed, nothing else

```
auth.users  18 -> 31
  added                            : 13   exactly the ledger's 13: True
  removed                          : 0
public.members 29 -> 29            same id set: True
  rows changed                     : 13   exactly the ledger's 13: True
  role/status touched on ANY row   : 0
  all 13 linked to their new user  : True
identities  19 -> 32
  added                            : 13   all provider=email: True
                                          all on the 13 new users: True
dev.members untouched              : True
```

**Nobody was emailed.** GoTrue stamps a column whenever it sends mail, and on
all 13 new users every one of them is null:

```json
{"n": 13, "confirmed": 13, "confirmation_mail_sent": 0, "recovery_mail_sent": 0,
 "invite_mail_sent": 0, "email_change_mail_sent": 0, "has_signed_in": 0,
 "provider_email": 13}
```

(The Supabase analytics pipeline had not yet ingested the 06:20–06:35 window
when checked, so the log query came back empty. An empty window proves nothing
either way, and is **not** what the claim above rests on — the row state is.)

Members with no account: **14 → 1**, and that one is the malformed address.
`auth_uid` still null on 5 rows: that same member, plus the 4 who have an
account and have simply never signed in.

### 4. Merged and deployed

```
git merge --no-ff invite-creates-auth-user   -> d31cc40
git status --porcelain                       -> (empty)
git diff --quiet origin/main                 -> identical
vercel deploy --prod --yes                   -> dpl_8itREykmDnhSKDGKv9fy8sM4G72y READY
```

Deploy made by hand from a verified-clean checkout, as this project requires
(a push to `main` deploys nothing — there is no Git link).

### 5. Live checks on https://ot-committee.vercel.app

| Check | Result |
|---|---|
| `/login` | 200 |
| `/board` with no session | 307 → `/login?redirect=%2Fboard` |
| `/settings/members` with no session | 307 → `/login?redirect=…` |
| callback `error_code=signup_disabled` | → `/login?error=no_account` |
| callback cancelled / bogus code | → `/login?error=google_failed` |

**Magic link still works end to end on production** (token minted with the
admin API — no email sent to anyone):

```
token minted: true | email sent: no
POST /auth/verify     -> 303 https://ot-committee.vercel.app/board
session cookie        : set
GET /board (cookie)   -> 200, board rendered, 87,197 bytes
GET /board (no cookie)-> 307 /login?redirect=%2Fboard
```

**The one path the backfill could not exercise, tested separately.**
`ensureAuthUser` has a second branch for an address that already has an
account, and it depends on matching GoTrue's error text. If that regex missed,
every invite of an existing member would throw. Checked against live, creating
nothing:

```
createUser on an EXISTING address
  error message : "A user with this email address has already been registered"
  matches /already.*(registered|exists)/i : true
  lookup fallback found id : 40f5106e-…   (correct)
  auth.users total          : 31          (unchanged — nothing created)
```

### Proof

- ![Live login after the backfill](screens/2026-12-04-prod-login-after-backfill.png) — `docs/screens/2026-12-04-prod-login-after-backfill.png`

**The members screen is deliberately not screenshotted.** It lists all 29
members' real email addresses, and this repo's rules keep members' contact
details out of the repo. The verification in section 3 is the proof instead,
and it is stronger than a picture of a list would be.

### Rollback, if it is ever needed

```bash
node scripts/backfill-auth-users.mjs \
  --rollback ~/backups/ot-committee/backfill-ledger-public-20261204T0623Z.json --apply
```

Deletes exactly those 13 auth user ids and nulls `auth_uid` only where it still
points at the user the script made, so a member who signs in meanwhile is left
alone. Behind that: the pre-apply dump and the Supabase snapshot. The deploy
rolls back separately to `dpl_GTSZCLjJQVq12XioQdzdf8Edm5M7`.

### Still open

1. **The malformed address on member `351be482-…`** — Fig is sending it. Once
   it is corrected in Settings > Members, re-run the dry run; it will show that
   one member and can be applied the same way. Until then that member has no
   way in at all: not Google, not the magic link.
2. **Nothing else.** The 13 can now use either sign-in method. Their first
   Google click lands on the board, because their account is in exactly the
   state Fig's was when Google linked onto it this morning.

### Housekeeping

- The invite flow now creates the account up front, so this backfill should be
  a one-off; a future invite cannot land in the same state unless the admin API
  itself fails, which the per-address report now names.
- `status` was not touched: those 13 remain `invited` until they actually sign
  in, so the members screen still distinguishes who has come on board.
- Still no in-app help system in this repo; the members/invite screen changed
  behaviour and has no article to update. Reported, not invented mid-run.
- `npm run lint` remains unusable (deprecated `next lint` prompts
  interactively). `typecheck` and `build` pass.
