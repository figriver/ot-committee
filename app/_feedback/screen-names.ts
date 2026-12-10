// The name of a screen, in the words on the menu.
//
// A feedback note carries where somebody was, and a path is not where they
// think they were. These are the AccountBar's own labels
// (components/account-bar.tsx) plus the three sub-navs, so a note says the same
// word the person clicked to get there.
//
// WHY THE MATCHER IS LONGEST-PREFIX AND NOT THE EXAMPLE'S. The kit's
// screen-names.example.ts resolves an unlisted path by its FIRST segment only.
// That is fine in an app two levels deep; this one is three in places, and it
// gets them wrong: /stats/history/<subject>/<id> would come back as
// "Stats — Enter" (the name of /stats, a different screen), and every
// /hatting/... detail page as plain "Hatting". This file is one of the two the
// kit hands over to the app, so the matcher is written for the app's real shape
// instead of its paths being bent to fit. The exported name and signature are
// the kit's, so nothing else changes.

// Exact screens. A path listed here always wins.
const NAMES: Record<string, string> = {
  '/': 'Org Board', // app/page.tsx redirects here

  // The six top-level nav items, in the order the account bar shows them.
  '/board': 'Org Board',
  '/dashboard': 'Stats — My Stats', // "Stats" in the nav lands here
  '/meeting': 'Meeting',
  '/hatting': 'Hatting — Post Hats', // "Hatting" lands here
  '/events': 'Events',
  '/settings': 'Settings', // admin only

  // The stats sub-nav (components/stats-subnav.tsx): three surfaces under one
  // nav item, so each gets its own name — "Stats" on all three would make a
  // note about the wrong one impossible to place.
  '/stats': 'Stats — Enter',
  '/stats/bulk': 'Stats — Enter in bulk',
  '/committee': 'Stats — Committee',

  // The hatting sub-nav (components/hatting-subnav.tsx).
  '/hatting/general': 'Hatting — General Hats',

  // The meeting sub-nav (components/meeting-subnav.tsx) and what hangs off it.
  '/meeting/enter': 'Meeting — Enter stats',
  '/minutes': 'Meeting — Minutes',
  '/wins': 'Meeting — Wins',

  // Settings, each with its own screen.
  '/settings/members': 'Settings — Members',
  '/settings/stats': 'Settings — Manage Stats',
  '/settings/collection': 'Settings — Collection',

  // The kit's own four.
  '/feedback': 'My feedback',
  '/settings/feedback': 'Settings — Feedback',
  '/settings/feedback/items': 'Settings — Feedback & action items',
  '/settings/feedback/talk-through': 'Settings — Feedback to talk through',
}

// Screens with something on the end of them — a division, a post, an event, a
// week. Keyed by the prefix that owns them and said as the list it belongs to
// plus what kind of thing it is, because "Org Board — one division" is more use
// on a bug report than a uuid.
//
// Longest prefix wins, so /hatting/general/<id> is a General Hat and
// /hatting/hat/<id> is a post hat, even though both start /hatting.
const ONE_OF: Record<string, string> = {
  '/board': 'one division', // /board/[division]
  '/post': "one post's hat", // /post/[postId] — no listing screen of its own
  '/events': 'one event', // /events/[eventId]
  '/meeting': 'one week', // /meeting/[week]
  '/stats/history': 'one stat history', // /stats/history/[subject]/[id]
  '/hatting/general': 'one general hat', // /hatting/general/[hatId]
  '/hatting/hat': 'one post hat', // /hatting/hat/[hatId]
}

// The parent screen a /thing/<id> page belongs to, for the names above. Falls
// back to the prefix's own entry in NAMES.
const ONE_OF_PARENT: Record<string, string> = {
  '/post': 'Hatting', // a post's hat write-up is Hatting material
  '/stats/history': 'Stats',
  '/hatting/hat': 'Hatting',
  // Without this the name doubles up: the prefix's own NAMES entry is already
  // "Hatting — General Hats", so the detail page would read
  // "Hatting — General Hats — one general hat".
  '/hatting/general': 'Hatting',
}

function longestPrefix(clean: string, keys: string[]): string | null {
  let best: string | null = null
  for (const key of keys) {
    if (clean === key || clean.startsWith(key + '/')) {
      if (best === null || key.length > best.length) best = key
    }
  }
  return best
}

export function screenNameFor(path: string): string {
  const clean = path.split('?')[0].replace(/\/+$/, '') || '/'

  // An exact screen always wins over any prefix rule.
  if (NAMES[clean]) return NAMES[clean]

  // A /thing/<id> page: name its list, then what kind of thing it is.
  const oneOf = longestPrefix(clean, Object.keys(ONE_OF))
  if (oneOf) {
    const parent = ONE_OF_PARENT[oneOf] ?? NAMES[oneOf] ?? oneOf
    return `${parent} — ${ONE_OF[oneOf]}`
  }

  // Anything else nested under a named screen takes that screen's name.
  const named = longestPrefix(clean, Object.keys(NAMES).filter((k) => k !== '/'))
  if (named) return NAMES[named]

  // Nothing matched. The raw path is a worse answer than a name, but it is an
  // honest one, and a note carrying it is how an unlisted screen gets noticed.
  return clean
}
