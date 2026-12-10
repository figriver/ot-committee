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
 */
export async function FeedbackChrome({ children }: { children: React.ReactNode }) {
  const member = await requireMember();
  return (
    <>
      <AccountBar email={member.email} isAdmin={member.role === 'admin'} />
      {children}
    </>
  );
}
