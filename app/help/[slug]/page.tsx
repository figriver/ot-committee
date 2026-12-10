import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { requireMember } from '@/lib/auth';
import { AccountBar } from '@/components/account-bar';
import { HelpMarkdown } from '@/components/help-markdown';
import { canRead, manualBySlug } from '@/lib/manual';

export const dynamic = 'force-dynamic';

/** One article, full width, with a link to the page it is about. */
export default async function HelpArticlePage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const member = await requireMember();
  const isAdmin = member.role === 'admin';
  const { slug } = await params;

  const entry = manualBySlug(slug);
  // An admin-only article is a 404 for a member, the same answer the page
  // itself gives — not a "you may not read this", which only invites a guess.
  if (!entry || !canRead(entry, isAdmin)) notFound();

  // The build refuses a missing article (scripts/check-manual.mjs), so this
  // only fires if the file went missing after it.
  const body = await readFile(
    join(process.cwd(), 'content', 'manual', `${entry.slug}.md`),
    'utf8',
  ).catch(() => null);
  if (body === null) notFound();

  return (
    <>
      <AccountBar email={member.email} isAdmin={isAdmin} />
      <div className="hlp-wrap">
        <div className="hlp-head">
          <div>
            <p className="hlp-crumbs">
              <Link href="/help" className="hlp-crumb">
                Help
              </Link>
              <span aria-hidden="true"> › </span>
              {entry.section}
            </p>
          </div>
          <Link href={entry.href} className="hlp-back">
            Open {entry.title} →
          </Link>
        </div>

        <HelpMarkdown source={body} />

        <p className="hlp-foot">
          The tour of this page has {entry.tour.length} stops. Open{' '}
          <Link href={entry.href} className="hlp-crumb">
            {entry.title}
          </Link>{' '}
          and press <strong>Help</strong> in the top bar to take it.
        </p>
      </div>
    </>
  );
}
