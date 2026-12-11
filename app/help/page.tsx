import Link from 'next/link';
import { requireMember } from '@/lib/auth';
import { AccountBar } from '@/components/account-bar';
import { manualFor_index, NOT_COVERED_NOTE } from '@/lib/manual';
import { PageIntro } from '@/components/page-intro';

export const dynamic = 'force-dynamic';

export const metadata = { title: 'Help — OT Committee' };

/**
 * The help index: every article, in the nav's own order.
 *
 * An admin's pages are only listed for an admin — the same rule the nav and the
 * server-side gates use (canRead in lib/manual.ts). What is NOT covered is
 * named at the foot rather than left out silently: help with a hidden gap is
 * what makes a manual untrustworthy.
 */
export default async function HelpIndexPage() {
  const member = await requireMember();
  const isAdmin = member.role === 'admin';
  const sections = manualFor_index(isAdmin);
  const total = sections.reduce((n, s) => n + s.entries.length, 0);

  return (
    <>
      <AccountBar email={member.email} isAdmin={isAdmin} />
      <div className="hlp-wrap">
        <PageIntro />
        <div className="hlp-head">
          <div>
            <h1>Help</h1>
            <p className="hlp-sub">
              {total} articles — one for every page. Each says what the page shows, where its
              numbers come from, what you can do there, and what to do when it looks wrong.
            </p>
          </div>
          <Link href="/board" className="hlp-back">
            ← Board
          </Link>
        </div>

        <p className="hlp-onpage" data-tour="help-onpage">
          On any page, <strong>Help</strong> in the top bar opens that page’s article without
          taking you off it — and offers the short tour of what is on screen.
        </p>

        <div data-tour="help-sections">
          {sections.map((s) => (
            <section key={s.section} className="hlp-group">
              <h2 className="hlp-grouptitle">{s.section}</h2>
              <ul className="hlp-list">
                {s.entries.map((e) => (
                  <li key={e.slug}>
                    <Link href={`/help/${e.slug}`} className="hlp-row">
                      <span className="hlp-main">
                        <span className="hlp-title">
                          {e.title}
                          {e.audience === 'admins' && <span className="hlp-admin">admins</span>}
                        </span>
                        <span className="hlp-summary">{e.summary}</span>
                      </span>
                      <span className="hlp-meta">
                        <span className="hlp-tour">
                          {e.tour.length}-stop tour
                        </span>
                        <span className="hlp-go" aria-hidden="true">
                          Read →
                        </span>
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </div>

        {isAdmin && <p className="hlp-gap">{NOT_COVERED_NOTE}</p>}
      </div>
    </>
  );
}
