import Link from 'next/link';
import { ThemeToggle } from '@/components/theme-toggle';
import { FeedbackMount } from '@/app/_feedback/feedback-mount';
import { HelpLauncher } from '@/components/help-launcher';
import { HelpPanel } from '@/components/help-panel';
import { PageTour } from '@/components/page-tour';
// The kit's stylesheet is imported in app/layout.tsx, not here — the kit's own
// four screens do not draw this bar, and importing it here left them unstyled.
// The reason is written out in full at the top of that file.

/**
 * Slim top nav shown above every signed-in page.
 *
 * Two audiences:
 *  - Members: Org Board + Stats (their own weekly reporting).
 *  - Admins: additionally Settings (Members + Manage Stats live under it).
 *
 * Settings is admin-only here AND server-enforced on the routes (requireAdmin),
 * so hiding it in nav is just cosmetic. Pure server component (sign-out is a form
 * POST to the /auth/signout route handler) — the only client JS it pulls in is
 * the theme toggle and the feedback bubble, both of which have to be.
 *
 * THIS IS WHERE THE FEEDBACK BUBBLE IS MOUNTED, and it is here rather than in a
 * layout because this app has no signed-in layout to put it in: app/layout.tsx
 * is the root and wraps /login and /auth too. What every signed-in page DOES
 * have is this bar — each one renders it after its own requireMember() or
 * requireAdmin() gate (and /board and /hatting render it from their layouts).
 * So "the account bar is on screen" is this app's way of saying "somebody is
 * signed in", which is exactly what the kit asks the mount to sit behind.
 *
 * Adding a signed-in page means rendering this bar, and the bubble arrives with
 * it. A new page that forgets it has no bubble AND no nav, which is the kind of
 * mistake that shows up immediately.
 */
export function AccountBar({
  email,
  isAdmin,
}: {
  email: string;
  isAdmin: boolean;
}) {
  return (
    <div className="acct-bar">
      <span className="acct-brand">OT Committee</span>
      <nav className="acct-nav">
        {/* "Org" is dropped on a phone: six items fit one 375px row as "Board",
            but not as "Org Board" — and a nav that wraps to a second row for a
            single item reads like a mistake. */}
        <Link href="/board" className="acct-link">
          <span className="acct-wide">Org </span>Board
        </Link>
        {/* One Stats top-level → My Stats (the personal dashboard). The three
            stats surfaces (My Stats / Enter / Committee) switch from the
            sub-nav on each screen, not from here. */}
        <Link href="/dashboard" className="acct-link">
          Stats
        </Link>
        <Link href="/meeting" className="acct-link">
          Meeting
        </Link>
        {/* Hatting: the post-hat index + the general (committee-level) hats.
            Lands on Post Hats; the sub-nav switches between the two. */}
        <Link href="/hatting" className="acct-link">
          Hatting
        </Link>
        {/* Events: the calendar + each event's checklist (the reusable
            assignable-action primitive — CHECKLIST.md). */}
        <Link href="/events" className="acct-link">
          Events
        </Link>
        {isAdmin && (
          <Link href="/settings" className="acct-link">
            Settings
          </Link>
        )}
        {/* "My feedback" is for EVERYBODY, not just admins: a note that goes in
            and cannot be read back is the dead end the kit exists to stop. The
            admins' list is not here — it lives under Settings, beside the other
            admin screens. "Org" is dropped on a phone the same way Org Board
            does it, so the row still fits 375px. */}
        <Link href="/feedback" className="acct-link">
          <span className="acct-wide">My </span>Feedback
        </Link>
      </nav>
      <span className="acct-spacer" />
      <span className="acct-email" title={email}>
        {email}
      </span>
      {isAdmin && (
        <span className="acct-role" title="Administrator">
          admin
        </span>
      )}
      <ThemeToggle />
      {/* Help sits beside Sign out, in the same place on every signed-in page
          (fig-standards in-app-help.md). It opens the article for the page you
          are on, with that page's tour at the top of it. */}
      <HelpLauncher />
      <form action="/auth/signout" method="post">
        <button type="submit" className="acct-btn">
          Sign out
        </button>
      </form>
      <FeedbackMount />
      {/* THE HELP SYSTEM IS MOUNTED HERE, for the same reason the feedback
          bubble is: this bar is the only thing every signed-in page has, so it
          is this app's way of saying "somebody is signed in". A new page that
          draws the bar gets its article, its Help link and its tour with it. */}
      <HelpPanel isAdmin={isAdmin} />
      <PageTour isAdmin={isAdmin} />
    </div>
  );
}
