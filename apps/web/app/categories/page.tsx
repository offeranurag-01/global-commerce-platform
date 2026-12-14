import Link from 'next/link';
import { CATEGORIES } from '@gacp/core';
export const metadata = { title: 'All categories', description: 'Browse every BuySense category, from electronics and home to software, AI tools, travel and gifts.', alternates: { canonical: '/categories' } };
export default function Categories() {
  return (
    <div className="mx-auto max-w-7xl px-4 py-10">
      <h1 className="text-3xl">All categories</h1>
      <div className="mt-8 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
        {CATEGORIES.map((c) => (
          <section key={c.slug} className="card">
            <h2 className="text-lg"><Link href={`/categories/${c.slug}`} className="hover:text-teal-700">{c.name}</Link></h2>
            <ul className="mt-2 flex flex-wrap gap-x-3 gap-y-1 text-sm text-ink-600">{c.children.map((s) => <li key={s}>{s}</li>)}</ul>
          </section>
        ))}
      </div>
    </div>
  );
}
