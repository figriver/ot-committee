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
