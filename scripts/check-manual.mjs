// THE HELP CANNOT QUIETLY FALL BEHIND THE APP.
//
// fig-standards/standards/in-app-help.md asks for a test that fails the build
// when a page has no article or an article has no page; standards/guided-tours.md
// asks the same of tours. This repo has no test runner and adding one adds a
// dependency, so the check is a plain Node script wired to `prebuild` — it runs
// on every `npm run build`, locally and on Vercel, and `npm test` runs it alone.
//
// It reads lib/manual.ts DIRECTLY: Node strips the types (22.18+ and 24.x, which
// is what this project builds on), so there is no build step and no second copy
// of the list. That is why lib/manual.ts must stay erasable TypeScript.
//
// What fails the build:
//   1. a page in the nav with no entry in the manual
//   2. an entry pointing at a page the nav no longer offers
//   3. a page left out of the manual that has turned up in the nav after all
//   4. an entry whose audience disagrees with the page's own server-side gate
//   5. a missing article, a stub, a wrong title, or a missing required section
//   6. a file in content/manual with no entry
//   7. a tour outside two to four stops, or a stop with nothing to say
//   8. a tour stop pointing at words, a class or a marker the app no longer has
//
// Nothing here can prove an article is still TRUE. That is rule 2 of the
// standard and it is kept in review: a diff that changes what a page does and
// touches no article is incomplete.

import { readdirSync, readFileSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');

if (!process.features.typescript) {
  fail([
    'This Node cannot read lib/manual.ts (no type stripping).',
    'Use Node 22.18+ or 24.x, or run: node --experimental-strip-types scripts/check-manual.mjs',
  ]);
}

const {
  MANUAL,
  NOT_IN_MANUAL,
  REQUIRED_HEADINGS,
  manualBySlug,
  manualFor,
  isOwnPage,
  canRead,
} = await import('../lib/manual.ts');

// Where the nav is DECLARED. The check reads the real nav rather than a second
// list of it, so adding a nav link without an article fails here.
const NAV_FILES = [
  'components/account-bar.tsx',
  'components/stats-subnav.tsx',
  'components/meeting-subnav.tsx',
  'components/hatting-subnav.tsx',
  'app/settings/page.tsx', // the admin hub's three cards
];

/** Pages everybody reaches without a nav link of their own. */
const OFF_NAV_PAGES = ['/help'];

/** hrefs in the nav files that are not pages of their own. */
const NOT_PAGES = ['/auth/signout'];

const problems = [];
const note = (what, lines) => {
  if (lines.length) problems.push(`${what}\n  - ${lines.join('\n  - ')}`);
};

// ---------------------------------------------------------------------------
// The app's own code, as text: the nav's hrefs, every className it writes, and
// everything a tour could point at.
// ---------------------------------------------------------------------------
const navHrefs = new Set();
for (const f of NAV_FILES) {
  const src = readFileSync(join(ROOT, f), 'utf8');
  for (const m of src.matchAll(/href(?:=|:)\s*['"](\/[^'"#?]*)['"]/g)) {
    const href = m[1].replace(/\/+$/, '') || '/';
    if (!NOT_PAGES.includes(href)) navHrefs.add(href);
  }
}

const code = [];
const walk = (dir) => {
  for (const e of readdirSync(dir, { withFileTypes: true })) {
    const p = join(dir, e.name);
    if (e.isDirectory()) {
      if (e.name !== 'node_modules' && e.name !== '.next') walk(p);
    } else if (/\.tsx?$/.test(e.name) && p !== join(ROOT, 'lib', 'manual.ts')) {
      code.push(readFileSync(p, 'utf8'));
    }
  }
};
walk(join(ROOT, 'app'));
walk(join(ROOT, 'components'));
const SRC = code.join('\n');

/** Every class name the app actually writes, from its className attributes. */
const classNames = new Set();
for (const m of SRC.matchAll(/className=(?:"([^"]*)"|\{`([^`]*)`\})/g)) {
  const raw = (m[1] ?? m[2] ?? '').replace(/\$\{[^}]*\}/g, ' ');
  for (const c of raw.split(/\s+/)) if (c) classNames.add(c);
}
const markers = new Set(
  [...SRC.matchAll(/data-tour="([^"]+)"/g)].map((m) => m[1]),
);

// ---------------------------------------------------------------------------
// 1-3. Every page has an article, and every article has a page.
// ---------------------------------------------------------------------------
const covered = new Set(MANUAL.map((m) => m.href));
note(
  'Pages in the nav with no entry in lib/manual.ts (add one, with a written article and a tour):',
  [...navHrefs].filter((h) => !covered.has(h) && !NOT_IN_MANUAL.has(h)),
);

const offered = new Set([...navHrefs, ...OFF_NAV_PAGES]);
note(
  'Entries in lib/manual.ts for pages the nav no longer offers (remove them, or add the nav link back):',
  MANUAL.filter((m) => !offered.has(m.href)).map((m) => `${m.slug} → ${m.href}`),
);

note(
  'Pages listed in NOT_IN_MANUAL that ARE in the nav now (they need a real article):',
  [...NOT_IN_MANUAL].filter((h) => navHrefs.has(h)),
);

// ---------------------------------------------------------------------------
// 4. Who a page is for, against the page's own gate.
// ---------------------------------------------------------------------------
const gateWrong = [];
for (const m of MANUAL) {
  const file = join(ROOT, 'app', m.href.replace(/^\//, ''), 'page.tsx');
  if (!existsSync(file)) continue; // a wrapper/layout gates it instead
  const adminGated = /requireAdmin\(/.test(readFileSync(file, 'utf8'));
  if (adminGated && m.audience !== 'admins')
    gateWrong.push(`${m.slug}: the page calls requireAdmin(), so audience must be 'admins'`);
  if (!adminGated && m.audience === 'admins')
    gateWrong.push(`${m.slug}: audience is 'admins' but the page does not call requireAdmin()`);
}
note('Audience disagrees with the page:', gateWrong);

// ---------------------------------------------------------------------------
// 4b. Every page draws its "About this page" strip.
//
// The strip is rendered by the page (not by the account bar) so it sits under
// that page's own sub-nav, which means a new page can forget it. It cannot
// forget it quietly.
// ---------------------------------------------------------------------------
/** Where a page really lives, when it is not app/<href>/page.tsx. */
const PAGE_FILE = {
  // /meeting redirects to the current week; the page you land on is the week's.
  '/meeting': 'app/meeting/[week]/page.tsx',
};
const introMissing = [];
for (const m of MANUAL) {
  const file = join(ROOT, PAGE_FILE[m.href] ?? join('app', m.href.replace(/^\//, ''), 'page.tsx'));
  if (!existsSync(file)) {
    introMissing.push(`${m.slug}: no page file at ${file.replace(ROOT + '/', '')}`);
    continue;
  }
  if (!readFileSync(file, 'utf8').includes('<PageIntro'))
    introMissing.push(`${m.slug}: ${file.replace(ROOT + '/', '')} does not render <PageIntro />`);
}
note('Pages with no "About this page" strip:', introMissing);

// ---------------------------------------------------------------------------
// 5-6. Every article is written, and no orphan files.
// ---------------------------------------------------------------------------
const CONTENT = join(ROOT, 'content', 'manual');
const MIN_LENGTH = 700; // a real article; a stub never reaches this
const articleProblems = [];

const slugs = new Set();
const hrefs = new Set();
for (const m of MANUAL) {
  if (slugs.has(m.slug)) articleProblems.push(`${m.slug}: two entries share this slug`);
  if (hrefs.has(m.href)) articleProblems.push(`${m.href}: two entries share this page`);
  slugs.add(m.slug);
  hrefs.add(m.href);
  if (!/^[a-z0-9-]+$/.test(m.slug)) articleProblems.push(`${m.slug}: not a URL-safe slug`);
  if (!m.summary.endsWith('.')) articleProblems.push(`${m.slug}: the summary is not a sentence`);
  if (m.pagePattern) {
    try {
      new RegExp(m.pagePattern);
    } catch {
      articleProblems.push(`${m.slug}: pagePattern is not a valid regular expression`);
    }
  }

  const file = join(CONTENT, `${m.slug}.md`);
  if (!existsSync(file)) {
    articleProblems.push(`${m.slug}.md is missing — write it, in the same commit as the page`);
    continue;
  }
  const body = readFileSync(file, 'utf8');
  if (body.length < MIN_LENGTH)
    articleProblems.push(`${m.slug}.md is a stub (${body.length} characters, needs ${MIN_LENGTH}+)`);
  if (!body.startsWith(`# ${m.title}\n`))
    articleProblems.push(`${m.slug}.md should open with "# ${m.title}"`);
  for (const h of REQUIRED_HEADINGS)
    if (!body.includes(`\n${h}\n`)) articleProblems.push(`${m.slug}.md needs the "${h}" section`);
  for (const stub of ['TODO', 'TBC', 'coming soon', 'not written yet'])
    if (body.includes(stub)) articleProblems.push(`${m.slug}.md still says "${stub}"`);
}
note('Articles:', articleProblems);

note(
  'Files in content/manual with no entry in lib/manual.ts:',
  existsSync(CONTENT)
    ? readdirSync(CONTENT)
        .filter((f) => f.endsWith('.md'))
        .filter((f) => !manualBySlug(f.replace(/\.md$/, '')))
    : ['content/manual is missing entirely'],
);

// ---------------------------------------------------------------------------
// 7-8. Every page has a tour, and every stop still points at something.
// ---------------------------------------------------------------------------
const tourProblems = [];
for (const m of MANUAL) {
  if (m.tour.length < 2 || m.tour.length > 4)
    tourProblems.push(`${m.slug}: ${m.tour.length} stops — a tour is two to four`);
  for (const [n, s] of m.tour.entries()) {
    const at = `${m.slug} stop ${n + 1}`;
    if (!s.find.length) tourProblems.push(`${at}: nothing to point at`);
    if (!s.title) tourProblems.push(`${at}: no title`);
    if (!s.body || s.body.length < 25) tourProblems.push(`${at}: the body says too little`);
    for (const want of s.find) {
      const found = want.startsWith('@')
        ? markers.has(want.slice(1))
        : want.startsWith('.')
          ? classNames.has(want.slice(1))
          : SRC.includes(want);
      if (!found)
        tourProblems.push(
          `${at}: "${want}" is not in the app any more — update the tour in lib/manual.ts`,
        );
    }
  }
}
note('Tours:', tourProblems);

// ---------------------------------------------------------------------------
// The lookups the panel and the tour depend on.
// ---------------------------------------------------------------------------
const lookups = [];
const expect = (what, got, want) => {
  if (got !== want) lookups.push(`${what}: expected ${want}, got ${got}`);
};
expect('/board?x=1 → ', manualFor('/board?x=1')?.slug, 'org-board');
expect('/board/4 (a division) → ', manualFor('/board/4')?.slug, 'org-board');
expect('/post/abc (a post hat) → ', manualFor('/post/abc')?.slug, 'post-hats');
expect('/events/abc (one event) → ', manualFor('/events/abc')?.slug, 'events');
expect('/meeting/2026-12-09 → ', manualFor('/meeting/2026-12-09')?.slug, 'meeting');
expect('/help/org-board → ', manualFor('/help/org-board')?.slug, 'help');
expect('/login (not a signed-in page) → ', manualFor('/login'), null);
// /meeting redirects to the week, so the tour has to count that as its own page
expect(
  'the Meeting tour runs on /meeting/<week>: ',
  isOwnPage(manualBySlug('meeting'), '/meeting/2026-12-09'),
  true,
);
expect(
  'the Board tour does NOT run on /board/4: ',
  isOwnPage(manualBySlug('org-board'), '/board/4'),
  false,
);
expect('a member may not read Collection: ', canRead(manualBySlug('collection'), false), false);
expect('an admin may: ', canRead(manualBySlug('collection'), true), true);
expect('everybody reads the board article: ', canRead(manualBySlug('org-board'), false), true);
note('Lookups:', lookups);

// ---------------------------------------------------------------------------
if (problems.length) fail(problems);
console.log(
  `manual: ${MANUAL.length} pages, ${MANUAL.length} written articles, ` +
    `${MANUAL.reduce((n, m) => n + m.tour.length, 0)} tour stops — all present.`,
);

function fail(lines) {
  console.error('\n✗ in-app help check failed:\n');
  for (const l of lines) console.error(`${l}\n`);
  console.error(
    'See fig-standards/standards/in-app-help.md and standards/guided-tours.md.\n' +
      'A new page ships with its help article AND its tour, in the same commit.\n',
  );
  process.exit(1);
}
