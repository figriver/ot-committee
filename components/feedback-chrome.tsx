import { requireMember } from '@/lib/auth';
import { AccountBar } from '@/components/account-bar';

/**
 * The app's chrome around one of the feedback kit's four screens.
 *
 * WHY IT IS NEEDED. The kit's screens are byte-identical in every app, so they
 * render their own content and nothing else — no nav, no account bar, no way
 * back. Every other screen in this app draws <AccountBar /> itself (there is no
 * signed-in layout; app/layout.tsx is the root and wraps /login too). Without
 * this wrapper, /feedback was a bare list on a white page: no nav, no theme
 * toggle, no sign-out, no bubble, and nothing saying which app it belonged to.
 * Caught by the done-check screenshot on 2026-12-10.
 *
 * It goes in the GENERATED ROUTE FILES, which install.sh writes per app and
 * which are already app-specific, rather than in the kit's components — those
 * stay byte-identical so the next version of the kit drops straight in.
 *
 * It also puts the gate back where this app keeps it. requireMember() redirects
 * a signed-out visitor to /login, exactly as every other page does; the kit's
 * own owner check still decides, inside, whether an admin screen shows its list
 * or its "this one is for whoever runs the place" sentence. Member vs admin is
 * the kit's to answer — signed in at all is this app's.
 *
 * AND THE PAGE SHELL. The kit's `.fk-page` has no max-width and no padding —
 * it cannot, not knowing what a page looks like here — so without `.fb-wrap`
 * its screens sat flush against the left edge of the window while every other
 * page in the app was inset. `.fb-wrap` is defined in app/globals.css beside
 * .set-wrap / .wins-wrap / .ev-wrap, and the note there says why it is 1080.
 */
export async function FeedbackChrome({
  children,
  intro,
}: {
  children: React.ReactNode;
  /**
   * The "About this page" strip, for the one kit screen that has an article
   * (/feedback). It is passed in rather than rendered here because the three
   * OWNER screens have no article and must not get one by accident. It goes
   * INSIDE `.fb-wrap`, so it lines up with the screen's own content.
   */
  intro?: React.ReactNode;
}) {
  const member = await requireMember();
  return (
    <>
      <AccountBar email={member.email} isAdmin={member.role === 'admin'} />
      <div className="fb-wrap">
        {intro}
        {children}
      </div>
    </>
  );
}
