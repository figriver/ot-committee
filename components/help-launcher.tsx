'use client';

import { openHelp } from '@/components/help-panel';

/**
 * The Help link in the top bar, beside Sign out — the same place on every
 * signed-in page (fig-standards in-app-help.md, checklist item 9).
 *
 * A button rather than a link to /help on purpose: it opens the article for the
 * page you are on without taking you off it, which is the whole point. "All
 * help articles" at the foot of the panel goes to the index.
 */
export function HelpLauncher() {
  return (
    <button type="button" className="acct-btn acct-help" onClick={() => openHelp()}>
      <span className="acct-wide">? </span>Help
    </button>
  );
}
