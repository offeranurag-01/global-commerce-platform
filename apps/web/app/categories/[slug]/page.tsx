import { notFound } from 'next/navigation';
import { CATEGORIES } from '@gacp/core';
import { api, market, type SearchResult } from '@/lib/api';
import Link from 'next/link';
import { ProductGrid } from '@/components/ProductGrid';
import { breadcrumbLd, categoryDescription, guidesForCategory, ldJson } from '@/lib/seo';

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const c = CATEGORIES.find((x) => x.slug === slug);
  return c ? { title: `${c.name}: compare prices and offers`, description: categoryDescription(c.name, c.children), alternates: { canonical: `/categories/${c.slug}` } } : {};
}
// Offers shown for the visitor's market (cookie), so rendered per request.
export const dynamic = 'force-dynamic';

export default async function Category({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const c = CATEGORIES.find((x) => x.slug === slug);
  if (!c) notFound();
  const country = await market();
  const r = await api<{ total: number; results: SearchResult[] }>(`/catalog/search?category=${c.slug}&country=${country}`, { revalidate: 120 });
  const abroad = (r?.results.length ?? 0) >= 8 ? [] : (await api<{ results: SearchResult[] }>(`/catalog/search?category=${c.slug}&excludeCountry=${country}`, { revalidate: 120 }))?.results ?? [];
  return (
    <div className="mx-auto max-w-7xl px-4 py-10">
      <h1 className="text-3xl">{c.name}</h1>
      <ul className="mt-4 flex flex-wrap gap-2 text-sm">{c.children.map((s) => <li key={s} className="rounded-full bg-ink-50 px-3 py-1">{s}</li>)}</ul>
      <div className="mt-8"><ProductGrid market={country} items={r?.results ?? []} empty={<>No approved {c.name.toLowerCase()} products with offers for {country} yet. Products appear here once partner programmes approve them and prices are verified.</>} /></div>
      {abroad.length > 0 && <section className="mt-10"><h2 className="text-xl">From partner stores in other countries</h2><p className="mt-1 text-sm text-ink-600">Prices in the store’s currency; check delivery to {country} before you buy.</p><div className="mt-4"><ProductGrid market={country} items={abroad} empty={null} /></div></section>}
      {guidesForCategory(c.slug).length > 0 && (
        <section className="mt-12"><h2 className="text-xl">Buying guides</h2>
          <ul className="mt-3 space-y-1 text-sm">{guidesForCategory(c.slug).map((g) => <li key={g.slug}><Link href={`/guides/${g.slug}`} className="text-teal-700 underline">{g.title}</Link></li>)}</ul>
        </section>
      )}
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: ldJson(breadcrumbLd([{ name: 'Home', path: '/' }, { name: 'Categories', path: '/categories' }, { name: c.name, path: `/categories/${c.slug}` }])) }} />
    </div>
  );
}
