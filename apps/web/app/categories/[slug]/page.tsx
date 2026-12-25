import { notFound } from 'next/navigation';
import { CATEGORIES } from '@gacp/core';
import { api, market, type SearchResult } from '@/lib/api';
import Link from 'next/link';
import { ProductGrid } from '@/components/ProductGrid';
import { Pager, slugify } from '@/components/Pager';
import { categoryCounts } from '@/lib/category-counts';
import { CATEGORY_INTROS } from '@/lib/category-intros';
import { breadcrumbLd, categoryDescription, guidesForCategory, ldJson } from '@/lib/seo';

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const c = CATEGORIES.find((x) => x.slug === slug);
  return c ? { title: `${c.name}: compare prices and offers`, description: categoryDescription(c.name, c.children), alternates: { canonical: `/categories/${c.slug}` } } : {};
}
// Offers shown for the visitor's market (cookie), so rendered per request.
export const dynamic = 'force-dynamic';

export default async function Category({ params, searchParams }: { params: Promise<{ slug: string }>; searchParams: Promise<{ page?: string; sub?: string }> }) {
  const { slug } = await params;
  const sp = await searchParams;
  const c = CATEGORIES.find((x) => x.slug === slug);
  if (!c) notFound();
  const country = await market();
  // Every product is reachable: the list pages through all of them (24 a page), and the subcategory chips filter it.
  const page = Math.min(500, Math.max(1, Math.floor(Number(sp.page)) || 1));
  const subName = c.children.find((s) => slugify(s) === sp.sub);
  const filter = subName ? `${c.slug}--${slugify(subName)}` : c.slug;
  const link = (o: { page?: number; sub?: string | null }) => {
    const q = new URLSearchParams();
    const sub = o.sub === undefined ? (subName ? slugify(subName) : null) : o.sub;
    if (sub) q.set('sub', sub);
    if (o.page && o.page > 1) q.set('page', String(o.page));
    const s = q.toString();
    return `/categories/${c.slug}${s ? `?${s}` : ''}`;
  };
  const r = await api<{ total: number; results: SearchResult[] }>(`/catalog/search?category=${filter}&country=${country}&page=${page}`, { revalidate: 120 });
  const localTotal = r?.total ?? 0;
  // No offers for the visitor's market: page through the partner stores in other countries instead.
  // A few local offers: show them, then other countries' offers below (first page only).
  const abroadPage = localTotal === 0 ? page : 1;
  const abroadR = localTotal === 0 || (page === 1 && localTotal < 8)
    ? await api<{ total: number; results: SearchResult[] }>(`/catalog/search?category=${filter}&excludeCountry=${country}&page=${abroadPage}`, { revalidate: 120 })
    : null;
  const abroad = abroadR?.results ?? [];
  const abroadTotal = abroadR?.total ?? 0;
  // A category with nothing yet still shows products: today's top picks, clearly labelled, plus the categories that do have products.
  const nothing = !localTotal && !abroadTotal && !subName && page === 1;
  const popular = nothing ? (await api<{ results: SearchResult[] }>(`/catalog/search?q=&country=${country}`, { revalidate: 120 }))?.results ?? [] : [];
  const popularAbroad = nothing && popular.length < 8 ? (await api<{ results: SearchResult[] }>(`/catalog/search?q=&excludeCountry=${country}`, { revalidate: 120 }))?.results ?? [] : [];
  const stocked = nothing ? (await categoryCounts()).filter((x) => x.total > 0) : [];
  const shown = localTotal || abroadTotal;
  const chip = 'rounded-full px-3 py-1';
  // Original intro and buying checks (AdSense thin-content fix, 25 Dec 2026): on the main list only, not on filtered or later pages.
  const intro = !subName && page === 1 ? CATEGORY_INTROS[c.slug] : undefined;
  return (
    <div className="mx-auto max-w-7xl px-4 py-6">
      <h1 className="text-2xl md:text-3xl">{subName ? <>{subName} <span className="text-ink-400">in {c.name}</span></> : c.name}</h1>
      {shown > 0 && <p className="mt-1 text-sm text-ink-600">{localTotal ? `${localTotal} products with offers for ${country}` : `${abroadTotal} products from partner stores in other countries`}{localTotal > 0 && abroadTotal > 0 ? `, plus more from other countries below` : ''}. Sizes and colours of one product show as one card.</p>}
      {intro && <div className="mt-3 max-w-3xl space-y-2 text-ink-700">{intro.lead.map((t) => <p key={t}>{t}</p>)}</div>}
      <ul className="mt-3 flex gap-2 overflow-x-auto whitespace-nowrap text-xs text-ink-600 [scrollbar-width:none]">
        <li><Link href={link({ sub: null })} className={`${chip} block ${subName ? 'bg-ink-50 hover:bg-ink-100' : 'bg-ink-900 text-white'}`} aria-current={subName ? undefined : 'page'}>All</Link></li>
        {c.children.map((s) => <li key={s}><Link href={link({ sub: slugify(s) })} className={`${chip} block ${subName === s ? 'bg-ink-900 text-white' : 'bg-ink-50 hover:bg-ink-100'}`} aria-current={subName === s ? 'page' : undefined}>{s}</Link></li>)}
      </ul>
      {nothing ? (
        <section className="mt-6">
          <p className="card text-ink-600">We have no {c.name.toLowerCase()} products with checked prices yet; they appear as partner stores approve them. Meanwhile, here is what shoppers are buying now.</p>
          {stocked.length > 0 && <ul className="mt-4 flex flex-wrap gap-2 text-sm">{stocked.map((x) => <li key={x.slug}><Link href={`/categories/${x.slug}`} className="card block px-3 py-1.5 hover:border-teal-500">{x.name} <span className="text-ink-400">({x.total})</span></Link></li>)}</ul>}
          <h2 className="mt-8 text-xl">Popular right now</h2>
          <div className="mt-4"><ProductGrid market={country} items={[...popular, ...popularAbroad].slice(0, 16)} empty={null} /></div>
        </section>
      ) : localTotal > 0 ? (
        <div className="mt-8">
          <ProductGrid market={country} items={r?.results ?? []} empty={null} />
          <Pager total={localTotal} page={page} href={(n) => link({ page: n })} />
        </div>
      ) : abroadTotal > 0 ? (
        <section className="mt-8">
          <h2 className="text-xl">From partner stores in other countries</h2>
          <p className="mt-1 text-sm text-ink-600">No offers for {country} yet. Prices are in the store’s currency; check delivery to {country} before you buy.</p>
          <div className="mt-4"><ProductGrid market={country} items={abroad} empty={null} /></div>
          <Pager total={abroadTotal} page={page} href={(n) => link({ page: n })} />
        </section>
      ) : (
        <p className="card mt-8 text-ink-600">{page > 1 ? <>This page is past the end of the list. <Link href={link({ page: 1 })} className="text-teal-700 underline">Back to page 1</Link>.</> : <>No {(subName ?? c.name).toLowerCase()} products yet. <Link href={link({ sub: null })} className="text-teal-700 underline">See all of {c.name}</Link>.</>}</p>
      )}
      {localTotal > 0 && abroad.length > 0 && <section className="mt-10"><h2 className="text-xl">From partner stores in other countries</h2><p className="mt-1 text-sm text-ink-600">Prices in the store’s currency; check delivery to {country} before you buy.</p><div className="mt-4"><ProductGrid market={country} items={abroad} empty={null} /></div></section>}
      {intro && (
        <section className="mt-12 max-w-3xl"><h2 className="text-xl">What to check before you buy</h2>
          <ul className="mt-3 list-disc space-y-1 pl-5 text-sm text-ink-700">{intro.checks.map((t) => <li key={t}>{t}</li>)}</ul>
        </section>
      )}
      {guidesForCategory(c.slug).length > 0 && (
        <section className="mt-12"><h2 className="text-xl">Buying guides</h2>
          <ul className="mt-3 space-y-1 text-sm">{guidesForCategory(c.slug).map((g) => <li key={g.slug}><Link href={`/guides/${g.slug}`} className="text-teal-700 underline">{g.title}</Link></li>)}</ul>
        </section>
      )}
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: ldJson(breadcrumbLd([{ name: 'Home', path: '/' }, { name: 'Categories', path: '/categories' }, { name: c.name, path: `/categories/${c.slug}` }])) }} />
    </div>
  );
}
