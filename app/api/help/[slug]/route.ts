import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { NextResponse } from 'next/server';
import { requireMember } from '@/lib/auth';
import { canRead, manualBySlug } from '@/lib/manual';

/**
 * One manual article, as text, for the help panel.
 *
 * The slug is only ever looked up IN THE MANUAL — never joined onto a path — so
 * there is no way to ask this route for a file that is not an article.
 */
export async function GET(_req: Request, ctx: { params: Promise<{ slug: string }> }) {
  const member = await requireMember();
  const { slug } = await ctx.params;

  const entry = manualBySlug(slug);
  if (!entry) return NextResponse.json({ error: 'No such article' }, { status: 404 });
  if (!canRead(entry, member.role === 'admin'))
    return NextResponse.json({ error: 'Not for you' }, { status: 403 });

  try {
    const body = await readFile(
      join(process.cwd(), 'content', 'manual', `${entry.slug}.md`),
      'utf8',
    );
    return NextResponse.json({ slug: entry.slug, title: entry.title, body });
  } catch {
    // The build refuses a missing article (scripts/check-manual.mjs), so this is
    // only reachable if the file went missing after it.
    return NextResponse.json({ error: 'That article is missing' }, { status: 500 });
  }
}
