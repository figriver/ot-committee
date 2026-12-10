/**
 * The small markdown subset the manual articles are written in: `## headings`,
 * `- bullets`, `**bold**`, `` `code` `` and paragraphs.
 *
 * Deliberately NOT a markdown library. This app already renders hat write-ups
 * the same way (components/hat-body.tsx) — one more dependency to render six
 * constructs would be the odd choice, and the articles are ours, in the repo,
 * so there is no untrusted input to sanitise.
 */

/** `**bold**` and `` `code` ``, as React nodes rather than HTML. */
function inline(text: string, keyBase: string): React.ReactNode[] {
  const out: React.ReactNode[] = [];
  const re = /\*\*([^*]+)\*\*|`([^`]+)`/g;
  let last = 0;
  let m: RegExpExecArray | null;
  let n = 0;
  while ((m = re.exec(text)) !== null) {
    if (m.index > last) out.push(text.slice(last, m.index));
    if (m[1] !== undefined) out.push(<strong key={`${keyBase}-b${n}`}>{m[1]}</strong>);
    else out.push(<code key={`${keyBase}-c${n}`}>{m[2]}</code>);
    last = m.index + m[0].length;
    n++;
  }
  if (last < text.length) out.push(text.slice(last));
  return out;
}

export function HelpMarkdown({
  source,
  skipTitle = false,
}: {
  source: string;
  /** The panel shows the title in its own header, so drop the article's `# `. */
  skipTitle?: boolean;
}) {
  const blocks: React.ReactNode[] = [];
  const lines = source.replace(/\r\n/g, '\n').split('\n');
  let para: string[] = [];
  let list: string[] = [];
  let k = 0;

  const flushPara = () => {
    if (para.length) {
      blocks.push(<p key={`p${k++}`}>{inline(para.join(' '), `p${k}`)}</p>);
      para = [];
    }
  };
  const flushList = () => {
    if (list.length) {
      blocks.push(
        <ul key={`u${k++}`}>
          {list.map((li, n) => (
            <li key={n}>{inline(li, `u${k}-${n}`)}</li>
          ))}
        </ul>,
      );
      list = [];
    }
  };

  for (const raw of lines) {
    const line = raw.trimEnd();
    if (line.startsWith('# ')) {
      flushPara();
      flushList();
      if (!skipTitle) blocks.push(<h1 key={`h${k++}`}>{inline(line.slice(2), `h${k}`)}</h1>);
      continue;
    }
    if (line.startsWith('## ')) {
      flushPara();
      flushList();
      blocks.push(<h2 key={`h${k++}`}>{inline(line.slice(3), `h${k}`)}</h2>);
      continue;
    }
    if (line.startsWith('- ')) {
      flushPara();
      list.push(line.slice(2));
      continue;
    }
    if (line.trim() === '') {
      flushPara();
      flushList();
      continue;
    }
    flushList();
    para.push(line.trim());
  }
  flushPara();
  flushList();

  return <div className="help-article">{blocks}</div>;
}
