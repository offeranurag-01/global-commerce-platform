import Link from 'next/link';
import { OwnProductsStrip } from '@/components/OwnProductsStrip';
import { DivisionStrip } from '@/components/divisions/DivisionPage';
import { api, market, type Markets, type SearchResult, BRAND } from '@/lib/api';
import { ProductGrid } from '@/components/ProductGrid';
import { TOOLS, toolHref } from '@/lib/tools';
import { GUIDES } from '@/lib/guides';
import { GIFT_COLLECTIONS, christmasActive, CHRISTMAS_YEAR } from '@/lib/christmas';

// Per visitor market (cookie), so rendered per request; the API answers from Postgres in a few ms.
export const dynamic = 'force-dynamic';
export const metadata = { alternates: { canonical: '/' } };

export default async function Home() {
  const country = await market();
  const latest = (await api<{ results: SearchResult[] }>(`/catalog/search?q=&country=${country}&diverse=1`, { revalidate: 120 }))?.results ?? [];
  // Offers from partner stores in other countries, clearly labelled, so a thin local list never hides the rest of the catalogue.
  const abroad = latest.length >= 16 ? [] : (await api<{ results: SearchResult[] }>(`/catalog/search?q=&excludeCountry=${country}&diverse=1`, { revalidate: 120 }))?.results ?? [];
  // Owner's checklist 5: affordable picks by price band, from different brands (real offers only; an empty band is hidden).
  const bands = await Promise.all([10, 25, 50].map(async (max) => ({ max,
    items: (await api<{ results: SearchResult[] }>(`/catalog/search?q=&country=${country}&maxPrice=${max}&diverse=1`, { revalidate: 300 }))?.results ?? [] })));
  const tools = TOOLS.filter((t) => t.status === 'live').slice(0, 8);
  return (
    <>
      <section className="bg-ink-900 text-white">
        <div className="mx-auto max-w-7xl px-4 py-5">
          <h1 className="text-2xl md:text-3xl">Compare smarter. <span className="text-teal-400">Buy with confidence.</span></h1>
          <p className="mt-1 text-sm text-ink-200">Trusted sellers worldwide, honest rankings, checked prices. Or <Link href="/assistant" className="text-teal-400 underline">ask the {BRAND} assistant</Link>.</p>
        </div>
      </section>

      <section className="mx-auto max-w-7xl px-4 py-6">
        <div className="flex items-end justify-between"><h2 className="text-2xl">Top picks <span className="text-base font-normal text-ink-500">for {country}</span></h2><Link href="/search" className="text-sm text-teal-700">See all</Link></div>
        <div className="mt-6"><ProductGrid market={country} items={latest.slice(0, 16)} empty={<>No products with offers for {country} yet. We only list products from approved partners, with checked prices. More are being added every hour.</>} /></div>
      </section>
      <DivisionStrip />
      {bands.filter((b) => b.items.length >= 4).map((b) => (
        <section key={b.max} className="mx-auto max-w-7xl px-4 py-6">
          <div className="flex items-end justify-between"><h2 className="text-2xl">Under {({ USD: '$', GBP: '£', EUR: '€', INR: '₹' } as Record<string, string>)[b.items[0]!.currency_code] ?? ''}{b.max}{({ USD: 1, GBP: 1, EUR: 1, INR: 1 } as Record<string, number>)[b.items[0]!.currency_code] ? '' : ` ${b.items[0]!.currency_code}`} <span className="text-base font-normal text-ink-500">for {country}</span></h2><Link href={`/search?maxPrice=${b.max}`} className="text-sm text-teal-700">See all</Link></div>
          <div className="mt-6"><ProductGrid market={country} items={b.items.slice(0, 8)} empty={null} /></div>
        </section>
      ))}
      {abroad.length > 0 && (
        <section className="mx-auto max-w-7xl px-4 py-6">
          <h2 className="text-2xl">From partner stores in other countries</h2>
          <p className="mt-1 text-sm text-ink-600">Prices are in the store’s own currency. Check delivery to {country} on the store’s site before you buy.</p>
          <div className="mt-6"><ProductGrid market={country} items={abroad.slice(0, 12)} empty={null} /></div>
        </section>
      )}

      {christmasActive() && (
        <section className="mx-auto max-w-7xl px-4 pt-6">
          <div className="flex items-end justify-between"><h2 className="text-2xl">Christmas gift guide {CHRISTMAS_YEAR}</h2><Link href="/christmas" className="text-sm text-teal-700">All gift ideas</Link></div>
          <ul className="mt-6 flex flex-wrap gap-2 text-sm">
            {GIFT_COLLECTIONS.map((g) => <li key={g.slug}><Link href={`/christmas/${g.slug}`} className="card block px-4 py-2 hover:border-teal-500">{g.title}</Link></li>)}
          </ul>
        </section>
      )}


      <div className="mx-auto max-w-7xl px-4"><OwnProductsStrip title="New arrivals: our own bonsai and terrariums" note={country === 'IN' ? undefined : 'Available in India only (sold and delivered by Amazon.in). Price and delivery date are shown on Amazon.in.'} /></div>


      <section className="mx-auto max-w-7xl px-4 py-6" aria-labelledby="ai-agents">
        <h2 id="ai-agents" className="text-2xl">Let AI do the shopping legwork</h2>
        <div className="mt-4 grid gap-4 md:grid-cols-3">
          <Link href="/assistant" className="card hover:border-teal-500"><p className="font-semibold">AI shopping agent</p><p className="mt-1 text-sm text-ink-600">Say what you need and your budget. It searches our partner stores and compares their actual prices.</p><p className="mt-2 text-sm text-teal-700">Ask now →</p></Link>
          <Link href="/assistant#find-it" className="card hover:border-teal-500"><p className="font-semibold">Find it for me</p><p className="mt-1 text-sm text-ink-600">Can’t find it? Our agents keep looking and email you real matches under your budget. You decide; nothing is bought for you.</p><p className="mt-2 text-sm text-teal-700">Start a request →</p></Link>
          <Link href="/sell" className="card hover:border-teal-500"><p className="font-semibold">AI sales assistant for sellers</p><p className="mt-1 text-sm text-ink-600">Small business? Write better listings with our free AI writer and apply to sell to {BRAND} shoppers.</p><p className="mt-2 text-sm text-teal-700">For sellers →</p></Link>
        </div>
      </section>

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
