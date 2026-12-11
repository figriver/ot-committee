# Run report — 2026-12-11 — ot-committee

## Run 16:20 UTC — "About this page" is LIVE, with Fig's two tweaks

Fig, 15:52 UTC: *"Yes, with 2 tweaks."* Both are in, proved on `dev`, merged
and deployed.

| | |
|---|---|
| Merged | `feat/about-this-page` → `main` as **`c49b783`** |
| Deployed | **`dpl_J1DjuXznUD6HezpzJPpnTmk21Mtc`**, target production, READY |
| Rollback | `dpl_5wDucn7zBVKZtjmm3fTb9Zppjxb4` (`53323ef`) — the help system without the strip |
| Migration | **none** — no schema change of any kind |

### Tweak 1 — a phone starts on the one line

The open strip was filling most of the first screen at 375px before the page
got a word in. It now starts folded there.

**A person's choice still wins, and still sticks per page.** The rule is: if
this person has ever opened or hidden *this page's* strip, that is what they
get; only when they have never touched it does the screen decide — open on a
computer, one line on a phone. So nothing anybody chose is overridden by the
width of their screen.

Proved, rather than described:

```
PASS  phone: starts folded, with no choice made
PASS  phone, folded: no horizontal overflow        (0px)
PASS  phone, open: no horizontal overflow          (0px)
PASS  phone: a chosen open strip stays open        (across a fresh visit)
PASS  phone: a different page still starts folded  (the choice is per page)
```

### Tweak 2 — it lines up with the page, not the screen edge

The strip was a full-bleed band with its own background; it is now **inside
each page's own wrapper**, so it inherits that page's centred inset and sits
flush with the heading underneath it. No background of its own, a hairline
underneath to part it from the page.

The inset is **inherited rather than written down**, because every page has its
own width — 720px on the weekly report, 760 on Members, 900 on Meeting, 1080 on
My feedback, 1200 on My Stats, 1400 on Committee Stats. Writing a number into
the strip's CSS would have been right on one page and wrong on five.

The **org board** is the exception and gets `.ob-introwrap`: it is a full-bleed
tree with no content wrapper, so the strip borrows the same centred 1280 inset
as `.ob-topbar`, the board's own heading.

Measured on five pages whose widths are deliberately different — the strip's
left edge against the heading's, in pixels:

```
PASS  /dashboard: the strip lines up with the heading below it   (0px apart)
PASS  /stats:     …                                              (0px)
PASS  /committee: …                                              (0px)
PASS  /board:     …                                              (0px)
PASS  /help:      …                                              (0px)
PASS  …and none of them is full-bleed
```

Nothing else about the strip changed: same words from the same `lib/manual.ts`
entry, same buttons, and the fold still remembers itself per page per browser.

### Proved on dev

`DB_SCHEMA=dev`, fabricated members only, light and dark plus a phone pass.
**26 assertions, all pass** — the 15 above, plus the ones from yesterday that
had to keep holding: Read the guide opens that page's article, Take the tour
starts the stops with nothing covering the page, the strip prints the manual
summary character for character with one step per tour stop in the stop's own
words, a division has no strip of its own, and all 18 pages draw one.

`npm test` clean · `npm run typecheck` clean · `npm run build` **exit 0**.

| | Light | Dark |
|---|---|---|
| My Stats, open — aligned with the heading | [light](screens/2026-12-11-about-strip-mystats-open-light.png) | [dark](screens/2026-12-11-about-strip-mystats-open-dark.png) |
| My Stats, folded to one line | [light](screens/2026-12-11-about-strip-mystats-folded-light.png) | [dark](screens/2026-12-11-about-strip-mystats-folded-dark.png) |
| Events, open (its own steps) | [light](screens/2026-12-11-about-strip-events-open-light.png) | [dark](screens/2026-12-11-about-strip-events-open-dark.png) |
| The tour, started from the strip | [light](screens/2026-12-11-about-strip-board-tour-light.png) | |

Phone (375px): [as it arrives — one line](screens/2026-12-11-about-strip-phone-folded-light.png) ·
[opened by hand](screens/2026-12-11-about-strip-phone-open-light.png).

### Pre-deploy checklist (README)

- `git status --porcelain` — **empty**. Nothing uncommitted, nothing untracked.
- `git diff --quiet origin/main` — the working tree **is** `origin/main`.
- What the deploy changes against what was live: 25 files — the strip component,
  the CSS, the 18 pages that render it, `feedback-chrome.tsx`, `lib/manual.ts`,
  the check script, the Help article, and `CLAUDE.md`. Nothing else.
- Ignored-but-present: `.vercel/` (excluded in `.vercelignore`), `next-env.d.ts`
  (needed), `supabase/.temp/cli-latest` (6 bytes, a CLI version string).

### Production check — READ ONLY

Signed out, over plain HTTP:

```
/help                307 /login?error=not_allowed
/help/org-board      307 /login?error=not_allowed
/api/help/org-board  307 /login?error=not_allowed
/board               307 /login?redirect=%2Fboard
```

Signed in, with the session minted straight off GoTrue and the cookie assembled
by hand, so the app's `/auth/verify` — which writes `members` — was never
called:

```
/feedback  strip x=118 w=1044 · content x=118   (lines up: true)
/help lists 18 articles in: ORG BOARD · STATS · MEETING · HATTING · EVENTS · SETTINGS · YOU
/board       help panel says "Org Board" ✓, tour offered: yes
/events      help panel says "Events"    ✓, tour offered: yes
/hatting     help panel says "Post Hats" ✓, tour offered: yes
/dashboard   help panel says "My Stats"  ✓, tour offered: yes
```

**Nothing was written to `public`.** Fingerprinted either side of the whole run:

```
before : public.members 29 rows, md5 bac8a9b954f1af06042505c126224a4a
after  : public.members 29 rows, md5 bac8a9b954f1af06042505c126224a4a
         feedback_notes 0 · stat_entries 1701 · member_hours 1 · wins 0 · meeting_minutes 0  (both)
```

Production screenshot, with **no committee data** in it — the strip and the
Help panel together on My feedback:
[2026-12-11-PRODUCTION-about-strip-feedback-light.png](screens/2026-12-11-PRODUCTION-about-strip-feedback-light.png).
And the index: [2026-12-11-PRODUCTION-about-strip-help-light.png](screens/2026-12-11-PRODUCTION-about-strip-help-light.png).

### Where the UX-standards work stands

| | |
|---|---|
| Feedback bubble (step 1) | live since 2026-12-10 |
| In-app help + guided tours (step 2) | live since 2026-12-10 |
| "About this page" strip (step 2b) | **live now** |
| The kit's three owner screens | deliberately uncovered here; fig-standards build-queue item 24 |

Nothing in this app is waiting on a decision. The next ot-committee item that
needs Fig is **1h** — `npm run lint` cannot pass (no ESLint config and no ESLint
dependency), which needs a go-ahead because it adds a dependency.
