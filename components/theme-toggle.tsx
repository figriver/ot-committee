'use client';

import { useEffect, useState } from 'react';

// Light/dark toggle. The initial theme is set pre-paint by the inline script in
// layout.tsx (no flash); this reads it on mount, flips data-theme on <html>, and
// persists the choice. Icon-only, sits in the account bar.

type Theme = 'light' | 'dark';

export function ThemeToggle() {
  const [theme, setTheme] = useState<Theme | null>(null);

  useEffect(() => {
    const current = (document.documentElement.getAttribute('data-theme') as Theme) || 'light';
    setTheme(current);
  }, []);

  const flip = () => {
    const next: Theme = theme === 'dark' ? 'light' : 'dark';
    document.documentElement.setAttribute('data-theme', next);
    try {
      localStorage.setItem('theme', next);
    } catch {
      /* private mode */
    }
    setTheme(next);
  };

  // BOTH ICONS ARE ALWAYS RENDERED, and CSS picks one. This is the fix for the
  // "empty box" Fig reported on 2026-12-10, and the cause is worth writing down
  // because the first diagnosis was wrong.
  //
  // This used to render `{theme === null ? <span className="theme-ico" /> : …}`
  // — an EMPTY SPAN until the effect above ran. `theme` is null for the whole
  // of the server render and until hydration, so the button really was an empty
  // 30px box for the first ~50ms of every page load. Measured:
  //
  //     screenshot at   0ms after networkidle -> empty placeholder, no svg
  //     screenshot at  50ms                   -> svg present
  //
  // Which is why it showed on some screenshots and not others: the ones taken
  // straight after `networkidle` caught the placeholder, and the ones that
  // happened to click something first did not. It had nothing to do with the
  // Feedback page, and nothing to do with the colour either — though that was
  // worth raising and the icon is now --text at 18px rather than --muted at 16.
  //
  // The placeholder existed to stop an SSR/client mismatch. It is not needed:
  // the inline script in app/layout.tsx sets data-theme on <html> BEFORE first
  // paint, so the stylesheet already knows which theme is on and can show the
  // right glyph with no JavaScript at all. Both are in the markup, `.theme-ico`
  // hides one — see app/globals.css. There is no state in the render path now,
  // so there is nothing to hydrate and no window in which it is blank.
  //
  // The label is deliberately static for the same reason: a label that depended
  // on `theme` would read wrongly until hydration, and this wording is true in
  // both states.
  return (
    <button
      type="button"
      className="theme-toggle"
      onClick={flip}
      aria-label="Switch between light and dark"
      title="Switch between light and dark"
    >
      {/* moon — shown in LIGHT, because it is what you switch TO */}
      <svg className="theme-ico theme-ico-moon" viewBox="0 0 24 24" fill="none" aria-hidden="true">
        <path
          d="M20 14.2A8 8 0 1 1 9.8 4a6.4 6.4 0 0 0 10.2 10.2Z"
          stroke="currentColor"
          strokeWidth="1.8"
          strokeLinejoin="round"
        />
      </svg>
      {/* sun — shown in DARK */}
      <svg className="theme-ico theme-ico-sun" viewBox="0 0 24 24" fill="none" aria-hidden="true">
        <circle cx="12" cy="12" r="4.2" stroke="currentColor" strokeWidth="1.8" />
        <path
          d="M12 2.5v2.4M12 19.1v2.4M4.6 4.6l1.7 1.7M17.7 17.7l1.7 1.7M2.5 12h2.4M19.1 12h2.4M4.6 19.4l1.7-1.7M17.7 6.3l1.7-1.7"
          stroke="currentColor"
          strokeWidth="1.8"
          strokeLinecap="round"
        />
      </svg>
    </button>
  );
}
