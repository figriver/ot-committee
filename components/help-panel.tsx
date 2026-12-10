'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { HelpMarkdown } from '@/components/help-markdown';
import { startTour } from '@/components/guided-tour';
import { canRead, isOwnPage, manualFor, tourKeyFor } from '@/lib/manual';

/** Open the help panel from anywhere (the Help link in the top bar does this). */
export const openHelp = () => window.dispatchEvent(new CustomEvent('help-panel-open'));

/**
 * "Help for this page" — the article for the page you are on, without leaving
 * it, with its tour one click away.
 *
 * The article text is fetched from /api/help/<slug> rather than bundled: there
 * are eighteen of them, nobody reads more than one at a time, and keeping them
 * out of the JS means the pages they describe do not get heavier.
 *
 * Mounted once, from the account bar, which every signed-in page draws.
 */
export function HelpPanel({ isAdmin }: { isAdmin: boolean }) {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const [body, setBody] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);

  const entry = manualFor(pathname);
  const article = entry && canRead(entry, isAdmin) ? entry : null;
  const onItsOwnPage = !!article && isOwnPage(article, pathname);

  useEffect(() => {
    const on = () => setOpen(true);
    window.addEventListener('help-panel-open', on);
    return () => window.removeEventListener('help-panel-open', on);
  }, []);

  // Esc closes, like every other panel in the app.
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open]);

  // Navigating away closes it: the article is about the page you were on.
  useEffect(() => setOpen(false), [pathname]);

  const slug = article?.slug;
  useEffect(() => {
    setBody(null);
    setFailed(false);
    if (!open || !slug) return;
    let live = true;
    fetch(`/api/help/${slug}`)
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error(String(r.status)))))
      .then((d) => {
        if (live) setBody(d.body as string);
      })
      .catch(() => {
        if (live) setFailed(true);
      });
    return () => {
      live = false;
    };
  }, [open, slug]);

  if (!open) return null;

  return (
    <div className="help-shade" onClick={() => setOpen(false)}>
      <aside
        className="help-panel"
        role="dialog"
        aria-label="Help for this page"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="help-head">
          <span className="help-headtitle">{article ? article.title : 'Help'}</span>
          <button
            type="button"
            className="help-close"
            onClick={() => setOpen(false)}
            aria-label="Close help"
          >
            ✕
          </button>
        </div>

        <div className="help-scroll">
          {!article && (
            <p className="help-dim">
              This page has no article of its own. Every article is listed on the Help page.
            </p>
          )}

          {article && onItsOwnPage && article.tour.length > 0 && (
            <button
              type="button"
              className="help-tourbtn"
              onClick={() => {
                setOpen(false);
                startTour(tourKeyFor(article.slug));
              }}
            >
              ▸ Take the tour of this page
            </button>
          )}
          {article && !onItsOwnPage && (
            <p className="help-dim">
              This is the article for <strong>{article.title}</strong>, the page you came from.
              Its tour runs on that page.
            </p>
          )}

          {article && !body && !failed && <p className="help-dim">Loading…</p>}
          {failed && (
            <p className="help-err">That article would not load. Try again in a moment.</p>
          )}
          {body && <HelpMarkdown source={body} skipTitle />}
        </div>

        <div className="help-foot">
          <Link href="/help" className="help-footlink" onClick={() => setOpen(false)}>
            All help articles →
          </Link>
          <span className="help-footnote">
            Out of date? Send it with the Feedback button — wrong help is a bug.
          </span>
        </div>
      </aside>
    </div>
  );
}
