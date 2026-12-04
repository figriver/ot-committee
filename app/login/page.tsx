import { LoginForm } from './login-form';
import { ThemeToggle } from '@/components/theme-toggle';

export const dynamic = 'force-dynamic';

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string; redirect?: string }>;
}) {
  const sp = await searchParams;
  const notice =
    sp.error === 'not_allowed'
      ? 'That account isn’t approved for access yet. Ask an admin to invite your email.'
      : sp.error === 'link_invalid'
        ? 'That login link was invalid or has expired. Request a new one below.'
        : // Google said who they are and they are not on the allowlist. Unlike
          // the magic-link reply, this is specific on purpose: they proved they
          // own the account, so a vague answer would only strand them.
          sp.error === 'not_invited'
          ? 'This email hasn’t been invited. Access is invite-only — ask an admin to add your email, then sign in again.'
          : sp.error === 'google_failed'
            ? 'Google sign-in didn’t complete. Please try again, or use a magic link below.'
            : null;

  return (
    <div className="auth-wrap">
      <div className="auth-toggle">
        <ThemeToggle />
      </div>
      <LoginForm notice={notice} />
    </div>
  );
}
