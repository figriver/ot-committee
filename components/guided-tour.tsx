'use client';

import { useEffect, useRef, useState } from 'react';
import type { TourStop } from '@/lib/manual';

/**
 * The guided tour (fig-standards/standards/guided-tours.md; the shape is
 * consulting-dashboardv2 components/shell/GuidedTour.tsx, restyled with this
 * app's tokens in app/globals.css and with no icon dependency).
 *
 * What it deliberately does NOT do:
 *  - It never covers the page. A slim bar sits in the corner, there is no dark
 *    overlay, and everything behind it stays clickable.
 *  - It never opens over the screen by itself. The FIRST visit to a page offers
 *    a choice — tour or explore — and after that it only starts from Help.
 *  - Close and Esc always work, and are remembered.
 *
 * A pulsing dot marks the one thing to look at and the page scrolls to it.
 * Targets are found by what is on screen (exact visible text, a `.class`, or
 * `@name` for data-tour="name"), so pages need no changes to be toured; see
 * TourStop in lib/manual.ts. Progress is per tour, in this browser.
 *
 * Start one from anywhere with startTour(tourKey).
 */

export const startTour = (tourKey: string) =>
  window.dispatchEvent(new CustomEvent('guided-tour-start', { detail: tourKey }));

/** Every candidate for a text target. Kept narrow so the scan stays cheap. */
const TEXT_NODES = 'h1, h2, h3, h4, button, a, span, div, p, label, th, td, dt, summary';

/** Is it actually on screen? A phone/desktop pair is CSS-hidden, not removed. */
const visible = (el: HTMLElement | null): boolean =>
  !!el && el.offsetParent !== null && el.getClientRects().length > 0;

function locate(find: string[]): HTMLElement | null {
  for (const want of find) {
    // "@name" → data-tour="name"; ".class" → that class. Both take the first
    // VISIBLE match, so a stop can name the desktop target and its phone twin.
    if (want.startsWith('@') || want.startsWith('.')) {
      const sel = want.startsWith('@') ? `[data-tour="${want.slice(1)}"]` : want;
      let found: HTMLElement | null = null;
      try {
        for (const el of Array.from(document.querySelectorAll<HTMLElement>(sel))) {
          if (visible(el) && !el.closest('[data-guided-tour]')) {
            found = el;
            break;
          }
        }
      } catch {
        /* a bad selector should not take the page down */
      }
      if (found) return found;
      continue;
    }
    const hits = Array.from(document.querySelectorAll<HTMLElement>(TEXT_NODES)).filter(
      (e) =>
        e.childElementCount <= 2 &&
        e.textContent?.trim() === want &&
        visible(e) &&
        !inChrome(e),
    );
    if (hits[0]) return hits[0];
  }
  return null;
}

/** The nav and the tour's own bar carry the same words as the page. Skip them. */
const inChrome = (e: HTMLElement) =>
  !!e.closest('[data-guided-tour]') ||
  !!e.closest('.acct-bar') ||
  !!e.closest('.subnav') ||
  !!e.closest('.help-panel');

export function GuidedTour({
  tourKey,
  steps,
  welcome,
}: {
  tourKey: string;
  steps: TourStop[];
  welcome: { title: string; body: string };
}) {
  const SEEN = `tour:${tourKey}:seen`;

  /** welcome = the first-visit offer · tour = a stop is showing · null = gone. */
  const [mode, setMode] = useState<'welcome' | 'tour' | null>(null);
  const [i, setI] = useState(0);
  const [box, setBox] = useState<DOMRect | null>(null);
  /** The target never appeared: say so rather than point the dot at nothing. */
  const [missing, setMissing] = useState(false);
  const started = useRef(false);

  // First visit offers the tour once. After that, only Help starts it.
  useEffect(() => {
    let seen = true;
    try {
      seen = !!localStorage.getItem(SEEN);
    } catch {
      seen = true; // no storage: never pester
    }
    if (!seen && !started.current) setMode('welcome');

    const onStart = (e: Event) => {
      const key = (e as CustomEvent<string>).detail;
      if (key && key !== tourKey) return;
      started.current = true;
      setI(0);
      setMode('tour');
    };
    window.addEventListener('guided-tour-start', onStart);
    return () => window.removeEventListener('guided-tour-start', onStart);
  }, [SEEN, tourKey]);

  const markSeen = () => {
    try {
      localStorage.setItem(SEEN, '1');
    } catch {
      /* no storage */
    }
  };
  const close = () => {
    markSeen();
    setMode(null);
  };

  // Esc always closes, from the offer or from a stop.
  useEffect(() => {
    if (!mode) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') close();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [mode]); // eslint-disable-line react-hooks/exhaustive-deps

  const step = mode === 'tour' ? steps[i] : null;

  // Find the stop's target, scroll it into view, and keep the ring on it.
  useEffect(() => {
    setBox(null);
    setMissing(false);
    if (!step) return;
    let el: HTMLElement | null = null;
    let tries = 0;
    let follow: ReturnType<typeof setInterval> | null = null;
    const hunt = setInterval(() => {
      el = locate(step.find);
      if (el || ++tries > 20) {
        clearInterval(hunt);
        if (!el) {
          setMissing(true);
          return;
        }
        const r = el.getBoundingClientRect();
        // Into the upper third: the tour bar sits at the bottom on a phone.
        window.scrollBy({ top: r.top - window.innerHeight * 0.3, behavior: 'smooth' });
        setBox(el.getBoundingClientRect());
        follow = setInterval(() => {
          if (el && visible(el)) setBox(el.getBoundingClientRect());
        }, 300);
      }
    }, 150);
    const onMove = () => {
      if (el && visible(el)) setBox(el.getBoundingClientRect());
    };
    window.addEventListener('resize', onMove);
    window.addEventListener('scroll', onMove, true);
    return () => {
      clearInterval(hunt);
      if (follow) clearInterval(follow);
      window.removeEventListener('resize', onMove);
      window.removeEventListener('scroll', onMove, true);
    };
  }, [step]);

  // On a phone the bar is docked to the bottom, so keep the page scrollable
  // clear of it — nothing a stop points at may end up stuck underneath.
  useEffect(() => {
    const on = mode !== null;
    const apply = () => {
      document.body.style.paddingBottom = on && window.innerWidth < 640 ? '230px' : '';
    };
    apply();
    window.addEventListener('resize', apply);
    return () => {
      window.removeEventListener('resize', apply);
      document.body.style.paddingBottom = '';
    };
  }, [mode]);

  if (!mode) return null;
  const pad = 6;

  return (
    <div data-guided-tour>
      {/* The thing to look at: a ring and a pulsing dot. No overlay. */}
      {step && box && (
        <>
          <span
            className="gt-ring"
            aria-hidden="true"
            style={{
              top: box.top - pad,
              left: box.left - pad,
              width: box.width + pad * 2,
              height: box.height + pad * 2,
            }}
          />
          <span
            className="gt-dot"
            aria-hidden="true"
            style={{ top: box.top - pad - 7, left: box.right + pad - 7 }}
          >
            <span className="gt-dot-ping" />
            <span className="gt-dot-core" />
          </span>
        </>
      )}

      {mode === 'welcome' && (
        <div className="gt-bar" role="region" aria-label="Take a tour of this page">
          <p className="gt-title">{welcome.title}</p>
          <p className="gt-body">{welcome.body}</p>
          <div className="gt-actions">
            <button
              type="button"
              className="gt-btn gt-btn-primary"
              onClick={() => {
                markSeen();
                started.current = true;
                setI(0);
                setMode('tour');
              }}
            >
              Show me around
            </button>
            <button type="button" className="gt-btn" onClick={close}>
              I’ll explore
            </button>
          </div>
        </div>
      )}

      {step && (
        <div className="gt-bar" role="region" aria-label="Guided tour">
          <div className="gt-top">
            <span className="gt-pips" aria-label={`Stop ${i + 1} of ${steps.length}`}>
              {steps.map((_, n) => (
                <span key={n} className={n <= i ? 'gt-pip gt-pip-on' : 'gt-pip'} />
              ))}
            </span>
            <span className="gt-count">
              {i + 1} of {steps.length}
            </span>
            <button
              type="button"
              className="gt-close"
              onClick={close}
              title="Close (Esc). Start it again from Help."
            >
              ✕ Close
            </button>
          </div>
          <p className="gt-title">{step.title}</p>
          <p className="gt-body">{step.body}</p>
          {missing && (
            <p className="gt-missing">
              I can’t see this part on screen right now — it may need data, or a wider screen.
              Next carries on.
            </p>
          )}
          <div className="gt-actions">
            {i > 0 && (
              <button type="button" className="gt-btn" onClick={() => setI(i - 1)}>
                Back
              </button>
            )}
            <span className="gt-spacer" />
            {i < steps.length - 1 ? (
              <button
                type="button"
                className="gt-btn gt-btn-primary"
                onClick={() => setI(i + 1)}
              >
                Next
              </button>
            ) : (
              <button type="button" className="gt-btn gt-btn-primary" onClick={close}>
                Done
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
