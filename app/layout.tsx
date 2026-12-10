import type { Metadata, Viewport } from 'next';
import { Inter } from 'next/font/google';
import './globals.css';
// The feedback kit's own stylesheet, loaded globally and ON PURPOSE.
//
// It was imported from components/account-bar.tsx first, next to where the
// bubble is mounted, which is what the kit's install instructions say. That is
// wrong HERE: the kit's own four screens (/feedback and the three under
// /settings/feedback) are rendered by route files that did not draw the account
// bar, so on exactly the screens the kit ships, none of its CSS was loaded.
// They came out as unstyled lists with the kind, status and screen name run
// together into one word — "IdeaIt would help…NewHatting — General Hats".
// Caught by the done-check screenshot on 2026-12-10.
//
// Safe to load everywhere: every rule in it is scoped to a class starting
// `.fk-`, so nothing outside the kit can move (CHECKS.md item 16, screenshotted).
import '@/app/_feedback/feedback.css';

const inter = Inter({
  subsets: ['latin'],
  display: 'swap',
  variable: '--font-inter',
});

export const metadata: Metadata = {
  title: 'OT Committee Org Board',
  description: 'OT Committee Coordination System — editable org board',
};

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
};

// Set the saved theme on <html> BEFORE first paint so there is no light→dark
// flash. Runs inline, ahead of hydration. Defaults to the OS preference.
const themeScript = `(function(){try{var t=localStorage.getItem('theme');if(!t){t=matchMedia('(prefers-color-scheme: dark)').matches?'dark':'light';}document.documentElement.setAttribute('data-theme',t);}catch(e){}})();`;

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en" className={inter.variable} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
      </head>
      <body>{children}</body>
    </html>
  );
}
