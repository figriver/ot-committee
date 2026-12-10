'use client';

import { usePathname } from 'next/navigation';
import { GuidedTour } from '@/components/guided-tour';
import { canRead, isOwnPage, manualFor, tourKeyFor } from '@/lib/manual';

/**
 * The short tour for the page you are on. The stops live in lib/manual.ts,
 * beside that page's help article, so the two can never drift apart.
 *
 * Only on the page the entry is ABOUT — a division, a post or one event gets
 * the parent page's article in Help, but not its tour, because the stops point
 * at the list and not at the thing you opened.
 *
 * Mounted once, from the account bar, which every signed-in page draws.
 */
export function PageTour({ isAdmin }: { isAdmin: boolean }) {
  const pathname = usePathname();
  const entry = manualFor(pathname);
  if (!entry || !isOwnPage(entry, pathname) || !canRead(entry, isAdmin)) return null;

  const key = tourKeyFor(entry.slug);
  return (
    <GuidedTour
      // Remount per page, so stop 1 of the new page's tour is never stop 3 of
      // the last one's.
      key={key}
      tourKey={key}
      steps={entry.tour}
      welcome={{
        title: `First time on ${entry.title}?`,
        body: `${entry.summary} A ${entry.tour.length}-stop tour shows you around.`,
      }}
    />
  );
}
