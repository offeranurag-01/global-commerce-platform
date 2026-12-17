import Link from 'next/link';
import { GUIDES } from '@/lib/guides';
import { api } from '@/lib/api';
import { breadcrumbLd, ldJson } from '@/lib/seo';

export const metadata = {
  title: 'Buying guides',
  description: 'Plain-English buying guides with the formulas behind them: AC size, TV size, laptops, running costs, hosting and spotting real deals.',
  alternates: { canonical: '/guides' },
};

export const dynamic = 'force-dynamic'; // data pages render per request (api() caches the data); build-time renders had no API and stayed empty

export default async function Guides() {
  const latest = (await api<{ articles: { slug: string; title: string }[] }>('/catalog/articles', { revalidate: 900 }))?.articles ?? [];
  return (
    <div className="mx-auto max-w-5xl px-4 py-10">
      <h1 className="text-3xl">Buying guides</h1>
      <p className="mt-2 text-ink-600">Short, practical guides that show the working. Each links to a free calculator so you can check the numbers for your own situation.</p>
      <ul className="mt-8 grid gap-4 sm:grid-cols-2">
        {GUIDES.map((g) => (
          <li key={g.slug} className="card hover:border-teal-500">
            <Link href={`/guides/${g.slug}`} className="block"><h2 className="text-base">{g.title}</h2><p className="mt-1 text-sm text-ink-600">{g.description}</p></Link>
          </li>
        ))}
      </ul>
      {latest.length > 0 && (<>
        <h2 className="mt-10 text-xl">Latest product guides</h2>
        <ul className="mt-4 grid gap-3 sm:grid-cols-2">{latest.map((a) => <li key={a.slug} className="card hover:border-teal-500"><Link href={`/articles/${a.slug}`} className="block text-base">{a.title}</Link></li>)}</ul>
      </>)}
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: ldJson(breadcrumbLd([{ name: 'Home', path: '/' }, { name: 'Buying guides', path: '/guides' }])) }} />
    </div>
  );
}
