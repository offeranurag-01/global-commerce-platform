import Link from 'next/link';
import { TOOLS, toolHref } from '@/lib/tools';
export const metadata = { title: 'Free shopping tools', description: 'Free calculators and comparison tools to help you buy smarter: AC size, TV size, running costs, hosting, PC builds and more.', alternates: { canonical: '/tools' } };

export default function Tools() {
  const live = TOOLS.filter((t) => toolHref(t));
  return (
    <div className="mx-auto max-w-7xl px-4 py-10">
      <h1 className="text-3xl">Free shopping tools</h1>
      <p className="mt-2 text-ink-600">{live.length} of {TOOLS.length} tools are available now. Results never depend on what we earn.</p>
      <ul className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {TOOLS.map((t) => {
          const href = toolHref(t);
          const body = (<><h2 className="text-base">{t.name}</h2><p className="mt-1 text-sm text-ink-600">{t.blurb}</p>{!href && <p className="mt-2 text-xs font-medium text-ink-500">{t.status === 'awaiting' ? `Waiting for ${t.awaiting}` : 'In development'}</p>}</>);
          return <li key={t.n} className={`card ${href ? 'hover:border-teal-500' : 'opacity-70'}`}>{href ? <Link href={href} className="block">{body}</Link> : body}</li>;
        })}
      </ul>
    </div>
  );
}
