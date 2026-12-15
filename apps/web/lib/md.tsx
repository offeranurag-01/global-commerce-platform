import Link from 'next/link';
import type { ReactNode } from 'react';

/** Minimal Markdown for AI-written guides: ##/### headings, paragraphs, - lists, **bold**, *italic*, links to our own /p/ pages only. No HTML passes through. */
function inline(text: string, key: string): ReactNode[] {
  const out: ReactNode[] = [];
  const re = /\[([^\]]+)\]\((\/p\/[a-z0-9-]+)\)|\*\*([^*]+)\*\*|\*([^*]+)\*/g;
  let last = 0, m: RegExpExecArray | null, i = 0;
  while ((m = re.exec(text))) {
    if (m.index > last) out.push(text.slice(last, m.index));
    if (m[1]) out.push(<Link key={`${key}-${i++}`} href={m[2]!} className="text-teal-700 underline">{m[1]}</Link>);
    else if (m[3]) out.push(<strong key={`${key}-${i++}`}>{m[3]}</strong>);
    else out.push(<em key={`${key}-${i++}`}>{m[4]}</em>);
    last = re.lastIndex;
  }
  if (last < text.length) out.push(text.slice(last).replace(/\[([^\]]+)\]\([^)]*\)/g, '$1'));
  return out;
}

export function Markdown({ source }: { source: string }) {
  const blocks = source.replace(/\r/g, '').split(/\n{2,}/);
  return (
    <>
      {blocks.map((b, n) => {
        const t = b.trim();
        if (!t) return null;
        if (t.startsWith('### ')) return <h3 key={n} className="mt-6 text-lg">{inline(t.slice(4), `h${n}`)}</h3>;
        if (t.startsWith('## ') || t.startsWith('# ')) return <h2 key={n} className="mt-8 text-xl">{inline(t.replace(/^#+\s/, ''), `h${n}`)}</h2>;
        const lines = t.split('\n');
        if (lines.every((l) => /^\s*([-*]|\d+\.)\s/.test(l))) return <ul key={n} className="mt-3 list-disc space-y-1 pl-6">{lines.map((l, j) => <li key={j}>{inline(l.replace(/^\s*([-*]|\d+\.)\s/, ''), `l${n}-${j}`)}</li>)}</ul>;
        return <p key={n} className="mt-4 leading-relaxed">{inline(lines.join(' '), `p${n}`)}</p>;
      })}
    </>
  );
}
