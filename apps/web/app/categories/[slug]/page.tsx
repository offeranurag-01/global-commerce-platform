import { notFound } from 'next/navigation';
import { CATEGORIES } from '@gacp/core';
import { api, market, type SearchResult } from '@/lib/api';
import Link from 'next/link';
import { ProductGrid } from '@/components/ProductGrid';
import { categoryCounts } from '@/lib/category-counts';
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
  // A category with nothing yet still shows products: today's top picks, clearly labelled, plus the categories that do have products.
  const nothing = !(r?.results.length) && !abroad.length;
  const popular = nothing ? (await api<{ results: SearchResult[] }>(`/catalog/search?q=&country=${country}`, { revalidate: 120 }))?.results ?? [] : [];
  const popularAbroad = nothing && popular.length < 8 ? (await api<{ results: SearchResult[] }>(`/catalog/search?q=&excludeCountry=${country}`, { revalidate: 120 }))?.results ?? [] : [];
  const stocked = nothing ? (await categoryCounts()).filter((x) => x.total > 0) : [];
  return (
    <div className="mx-auto max-w-7xl px-4 py-6">
      <h1 className="text-2xl md:text-3xl">{c.name}</h1>
      <ul className="mt-3 flex gap-2 overflow-x-auto whitespace-nowrap text-xs text-ink-600 [scrollbar-width:none]">{c.children.map((s) => <li key={s} className="rounded-full bg-ink-50 px-3 py-1">{s}</li>)}</ul>
      {nothing ? (
        <section className="mt-6">
          <p className="card text-ink-600">We have no {c.name.toLowerCase()} products with checked prices yet; they appear as partner stores approve them. Meanwhile, here is what shoppers are buying now.</p>
          {stocked.length > 0 && <ul className="mt-4 flex flex-wrap gap-2 text-sm">{stocked.map((x) => <li key={x.slug}><Link href={`/categories/${x.slug}`} className="card block px-3 py-1.5 hover:border-teal-500">{x.name} <span className="text-ink-400">({x.total})</span></Link></li>)}</ul>}
          <h2 className="mt-8 text-xl">Popular right now</h2>
          <div className="mt-4"><ProductGrid market={country} items={[...popular, ...popularAbroad].slice(0, 16)} empty={null} /></div>
        </section>
      ) : <div className="mt-8"><ProductGrid market={country} items={r?.results ?? []} empty={<>No {c.name.toLowerCase()} products with offers for {country} yet. See the partner stores in other countries below.</>} /></div>}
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
