import Link from 'next/link';
import { OwnProductsStrip } from '@/components/OwnProductsStrip';
import { Suspense } from 'react';
import { api, market, type Markets, type SearchResult, BRAND } from '@/lib/api';
import { SearchBox } from '@/components/SearchBox';
import { ProductGrid } from '@/components/ProductGrid';
import { TOOLS, toolHref } from '@/lib/tools';
import { CATEGORIES } from '@gacp/core';
import { GUIDES } from '@/lib/guides';
import { GIFT_COLLECTIONS, christmasActive, CHRISTMAS_YEAR } from '@/lib/christmas';

// Per visitor market (cookie), so rendered per request; the API answers from Postgres in a few ms.
export const dynamic = 'force-dynamic';
export const metadata = { alternates: { canonical: '/' } };

export default async function Home() {
  const country = await market();
  const latest = (await api<{ results: SearchResult[] }>(`/catalog/search?q=&country=${country}`, { revalidate: 120 }))?.results ?? [];
  // Offers from partner stores in other countries, clearly labelled, so a thin local list never hides the rest of the catalogue.
  const abroad = latest.length >= 8 ? [] : (await api<{ results: SearchResult[] }>(`/catalog/search?q=&excludeCountry=${country}`, { revalidate: 120 }))?.results ?? [];
  const tools = TOOLS.filter((t) => t.status === 'live').slice(0, 8);
  return (
    <>
      <section className="bg-ink-900 text-white">
        <div className="mx-auto max-w-7xl px-4 py-14 md:py-20">
          <h1 className="max-w-3xl text-4xl md:text-5xl">Compare smarter. <span className="text-teal-400">Buy with confidence.</span></h1>
          <p className="mt-4 max-w-2xl text-ink-200">Compare products, prices and software from trusted sellers worldwide. Honest rankings, clear disclosures and free tools that help you spend less.</p>
          <div className="mt-8 max-w-2xl rounded-xl bg-white p-2"><Suspense><SearchBox large /></Suspense></div>
          <p className="mt-3 text-sm text-ink-300">Or <Link href="/assistant" className="text-teal-400 underline">ask the {BRAND} assistant</Link> in plain words.</p>
        </div>
      </section>

      <div className="mx-auto max-w-7xl px-4"><OwnProductsStrip title="New arrivals: our own bonsai and terrariums" note={country === 'IN' ? undefined : 'Available in India only (sold and delivered by Amazon.in). Price and delivery date are shown on Amazon.in.'} /></div>

      {christmasActive() && (
        <section className="mx-auto max-w-7xl px-4 pt-12">
          <div className="flex items-end justify-between"><h2 className="text-2xl">Christmas gift guide {CHRISTMAS_YEAR}</h2><Link href="/christmas" className="text-sm text-teal-700">All gift ideas</Link></div>
          <ul className="mt-6 flex flex-wrap gap-2 text-sm">
            {GIFT_COLLECTIONS.map((g) => <li key={g.slug}><Link href={`/christmas/${g.slug}`} className="card block px-4 py-2 hover:border-teal-500">{g.title}</Link></li>)}
          </ul>
        </section>
      )}

      <section className="mx-auto max-w-7xl px-4 py-12">
        <h2 className="text-2xl">Shop by category</h2>
        <ul className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
          {CATEGORIES.map((c) => (
            <li key={c.slug}><Link href={`/categories/${c.slug}`} className="card block h-full text-sm font-medium hover:border-teal-500">{c.name}</Link></li>
          ))}
        </ul>
      </section>

      <section className="mx-auto max-w-7xl px-4 py-6">
        <div className="flex items-end justify-between"><h2 className="text-2xl">Top picks <span className="text-base font-normal text-ink-500">for {country}</span></h2><Link href="/search" className="text-sm text-teal-700">See all</Link></div>
        <div className="mt-6"><ProductGrid market={country} items={latest.slice(0, 8)} empty={<>No products with offers for {country} yet. We only list products from approved partners, with checked prices. More are being added every hour.</>} /></div>
      </section>
      {abroad.length > 0 && (
        <section className="mx-auto max-w-7xl px-4 py-6">
          <h2 className="text-2xl">From partner stores in other countries</h2>
          <p className="mt-1 text-sm text-ink-600">Prices are in the store’s own currency. Check delivery to {country} on the store’s site before you buy.</p>
          <div className="mt-6"><ProductGrid market={country} items={abroad.slice(0, 12)} empty={null} /></div>
        </section>
      )}

      <section className="mx-auto max-w-7xl px-4 py-12">
        <div className="flex items-end justify-between"><h2 className="text-2xl">Free shopping tools</h2><Link href="/tools" className="text-sm text-teal-700">All tools</Link></div>
        <ul className="mt-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {tools.map((t) => <li key={t.n}><Link href={toolHref(t)!} className="card block h-full hover:border-teal-500"><h3 className="text-base">{t.name}</h3><p className="mt-1 text-sm text-ink-600">{t.blurb}</p></Link></li>)}
        </ul>
      </section>

      <section className="mx-auto max-w-7xl px-4 py-6">
        <div className="flex items-end justify-between"><h2 className="text-2xl">Buying guides</h2><Link href="/guides" className="text-sm text-teal-700">All guides</Link></div>
        <ul className="mt-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {GUIDES.map((g) => <li key={g.slug}><Link href={`/guides/${g.slug}`} className="card block h-full hover:border-teal-500"><h3 className="text-base">{g.title}</h3><p className="mt-1 text-sm text-ink-600">{g.description}</p></Link></li>)}
        </ul>
      </section>

      <section className="mx-auto max-w-7xl px-4 py-6">
        <div className="card bg-ink-50">
          <h2 className="text-xl">How {BRAND} works</h2>
          <ul className="mt-3 grid gap-4 text-sm text-ink-700 md:grid-cols-3">
            <li><strong>Partner stores:</strong> “Buy from seller” takes you to the seller’s own checkout. They handle payment, delivery and returns. We may earn a commission.</li>
            <li><strong>Sold by us:</strong> products with “Add to cart” are sold by {BRAND} with our own checkout and clear shipping and return terms.</li>
            <li><strong>Rankings:</strong> we rank by relevance, quality, value and availability, never by commission. <Link className="underline" href="/legal/editorial-methodology">Read our method</Link>.</li>
          </ul>
        </div>
      </section>
    </>
  );
}
