'use client';

import { useEffect, useState } from 'react';
import { usePathname } from 'next/navigation';
import { openHelp } from '@/components/help-panel';
import { startTour } from '@/components/guided-tour';
import { isOwnPage, manualFor, tourKeyFor } from '@/lib/manual';

/**
 * "About this page" — the strip at the head of every page (Fig, 2026-12-09:
 * "this is what you do here, this is how you use it, here's the article, and
 * here's the tour that walks you through"; fig-standards in-app-help.md, and
 * consulting-dashboardv2 components/help/PageIntro.tsx is the reference).
 *
 * NOTHING IS TYPED TWICE. It reads the same `lib/manual.ts` entry as the Help
 * panel and the page's tour: the summary is what the page is for, the tour's
 * stops are how to use it, Read the guide opens the article, Take the tour
 * starts the stops. The three cannot drift because there is one source.
 *
 * It only ever renders on the page its entry is ABOUT — not on a division, a
 * post or one event, whose stops point at the list they came from.
 *
 * There is no audience check here and there does not need to be: the strip is
 * rendered BY the page, and the page has already run its own requireMember()
 * or requireAdmin(). A member cannot see the Settings strip because a member
 * cannot see the Settings page.
 *
 * Open on a first visit; folded it is one line, and it stays folded for that
 * person in this browser.
 */

const foldKey = (slug: string) => `intro:${slug}:folded`;

export function PageIntro() {
  const pathname = usePathname();
  const entry = manualFor(pathname);
  // The strip is rendered by the page itself, which has already been gated by
  // requireMember/requireAdmin — but canRead keeps the one rule in one place.
  const here = entry && isOwnPage(entry, pathname) ? entry : null;

  // Starts folded and opens once localStorage has been read, so the first
  // paint is never a tall strip that then collapses under somebody.
  const [folded, setFolded] = useState(true);

  useEffect(() => {
    if (!here) return;
    // A CHOICE ALWAYS WINS. Only when this person has never opened or hidden
    // this page's strip does the screen decide: open on a computer, one line
    // on a phone, where three steps would fill the screen before the page did
    // (Fig, 2026-12-11).
    try {
      const chosen = localStorage.getItem(foldKey(here.slug));
      if (chosen === '1' || chosen === '0') setFolded(chosen === '1');
      else setFolded(window.matchMedia('(max-width: 639px)').matches);
    } catch {
      setFolded(false); // no storage: open, which is the useful default
    }
  }, [here]);

  if (!here) return null;

  const fold = (v: boolean) => {
    setFolded(v);
    try {
      localStorage.setItem(foldKey(here.slug), v ? '1' : '0');
    } catch {
      /* no storage */
    }
  };

  const actions = (
    <span className="pi-actions">
      <button type="button" className="pi-action" onClick={() => openHelp()}>
        Read the guide
      </button>
      {here.tour.length > 0 && (
        <button
          type="button"
          className="pi-action"
          onClick={() => startTour(tourKeyFor(here.slug))}
        >
          ▸ Take the tour
        </button>
      )}
    </span>
  );

  if (folded) {
    return (
      <div className="pi-strip pi-folded" data-page-intro>
        <button
          type="button"
          className="pi-foldedline"
          onClick={() => fold(false)}
          title="Show how to use this page"
        >
          <span className="pi-label">About this page:</span> {here.summary}
        </button>
        {actions}
        <button
          type="button"
          className="pi-toggle"
          onClick={() => fold(false)}
          aria-label="Show how to use this page"
        >
          ▾
        </button>
      </div>
    );
  }

  return (
    <section className="pi-strip" data-page-intro aria-label="About this page">
      <div className="pi-body">
        <p className="pi-title">About this page</p>
        <p className="pi-summary">{here.summary}</p>
        {here.tour.length > 0 && (
          <>
            <p className="pi-howlabel">How to use it</p>
            <ol className="pi-steps">
              {here.tour.map((s, n) => (
                <li key={n}>
                  <span className="pi-stepname">{s.title}.</span> {s.body}
                </li>
              ))}
            </ol>
          </>
        )}
        {actions}
      </div>
      <button type="button" className="pi-toggle" onClick={() => fold(true)}>
        ▴ Hide
      </button>
    </section>
  );
}
