import Link from 'next/link';
import { CATEGORIES } from '@gacp/core';
import { categoryCounts } from '@/lib/category-counts';
export const metadata = { title: 'All categories', description: 'Browse every BuySense category, from electronics and home to software, AI tools, travel and gifts.', alternates: { canonical: '/categories' } };
export const dynamic = 'force-dynamic'; // data pages render per request (api() caches the data); build-time renders had no API and stayed empty
export default async function Categories() {
  const counts = new Map((await categoryCounts()).map((c) => [c.slug, c.total]));
  const sorted = [...CATEGORIES].sort((a, b) => (counts.get(b.slug) ?? 0) - (counts.get(a.slug) ?? 0));
  return (
    <div className="mx-auto max-w-7xl px-4 py-10">
      <h1 className="text-3xl">All categories</h1>
      <div className="mt-8 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
        {sorted.map((c) => (
          <section key={c.slug} className="card">
            <h2 className="text-lg"><Link href={`/categories/${c.slug}`} className="hover:text-teal-700">{c.name}</Link> <span className="text-sm font-normal text-ink-400">{counts.get(c.slug) ? `${counts.get(c.slug)} products` : 'coming soon'}</span></h2>
            <ul className="mt-2 flex flex-wrap gap-x-3 gap-y-1 text-sm text-ink-600">{c.children.map((s) => <li key={s}>{s}</li>)}</ul>
          </section>
        ))}
      </div>
    </div>
  );
}
