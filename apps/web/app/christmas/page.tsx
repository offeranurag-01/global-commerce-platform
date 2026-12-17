import Link from 'next/link';
import { GIFT_COLLECTIONS, CHRISTMAS_YEAR } from '@/lib/christmas';
import { collectionProducts } from '@/lib/christmas-data';
import { ProductGrid } from '@/components/ProductGrid';
import { ChristmasDelivery } from '@/components/ChristmasDelivery';
import { breadcrumbLd, ldJson } from '@/lib/seo';
import { OwnProductsStrip } from '@/components/OwnProductsStrip';

export const dynamic = 'force-dynamic'; // data pages render per request (api() caches the data); build-time renders had no API and stayed empty
export const metadata = {
  title: `Christmas gift guide ${CHRISTMAS_YEAR}: ideas by budget and interest`,
  description: `Christmas ${CHRISTMAS_YEAR} gift ideas by budget and interest from approved US sellers, with checked prices, honest delivery information and instant digital gifts.`,
  alternates: { canonical: '/christmas' },
};

export default async function Christmas() {
  const under25 = await collectionProducts(GIFT_COLLECTIONS[0]!, 8);
  return (
    <div className="mx-auto max-w-7xl px-4 py-10">
      <h1 className="text-3xl md:text-4xl">Christmas gift guide {CHRISTMAS_YEAR}</h1>
      <p className="mt-3 max-w-3xl text-ink-600">Gift ideas by budget and by interest, from approved sellers with prices we check. No paid placements: we rank by relevance, value and availability, never by commission.</p>
      <div className="mt-6 max-w-3xl"><ChristmasDelivery /></div>
      <h2 className="mt-10 text-2xl">Shop by budget and interest</h2>
      <ul className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {GIFT_COLLECTIONS.map((g) => (
          <li key={g.slug}><Link href={`/christmas/${g.slug}`} className="card block h-full hover:border-teal-500"><h3 className="text-base">{g.title}</h3><p className="mt-1 text-sm text-ink-600">{g.intro.split('. ')[0]}.</p></Link></li>
        ))}
      </ul>
      <section className="mt-12">
        <div className="flex items-end justify-between"><h2 className="text-2xl">Stocking stuffers under $25</h2><Link href="/christmas/stocking-stuffers-under-25" className="text-sm text-teal-700">See all</Link></div>
        <div className="mt-4"><ProductGrid items={under25} empty={<>Gift picks appear here as partner stores confirm prices for the US. Meanwhile, try the <Link href="/tools/gift-finder" className="underline">gift finder</Link>.</>} /></div>
      </section>
      <OwnProductsStrip title="In India? Living gifts: bonsai and terrariums" />
      <section className="mt-12 card bg-ink-50 max-w-3xl">
        <h2 className="text-xl">Before you buy</h2>
        <ul className="mt-3 list-disc space-y-1 pl-6 text-sm text-ink-700">
          <li>Set a budget per person with the <Link href="/tools/shopping-budget" className="underline">shopping budget planner</Link>.</li>
          <li>Check the price is a real deal: <Link href="/guides/how-to-tell-if-an-online-deal-is-real" className="underline">five-point checklist</Link>.</li>
          <li>For tech gifts, confirm it works with their devices using the <Link href="/tools/compatibility" className="underline">compatibility checker</Link>.</li>
        </ul>
      </section>
      <p className="mt-8 text-sm">Planning ahead? See <Link href="/new-year" className="text-teal-700 underline">New Year picks</Link>: fitness, organising, planners and party ideas.</p>
      <p className="mt-4 text-xs text-ink-500">Some links are affiliate links: we may earn a commission at no extra cost to you. <Link href="/legal/affiliate-disclosure" className="underline">How we make money</Link></p>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: ldJson(breadcrumbLd([{ name: 'Home', path: '/' }, { name: 'Christmas gift guide', path: '/christmas' }])) }} />
    </div>
  );
}
