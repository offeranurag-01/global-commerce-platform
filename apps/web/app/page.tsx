import { MatestBand } from '@/components/partners/MatestBand';
import Link from 'next/link';
import { OwnProductsStrip } from '@/components/OwnProductsStrip';
import { api, market, type SearchResult, BRAND } from '@/lib/api';
import { ProductGrid, ProductCard } from '@/components/ProductGrid';
import { TOOLS, toolHref } from '@/lib/tools';
import { GUIDES } from '@/lib/guides';
import { GIFT_COLLECTIONS, christmasActive, CHRISTMAS_YEAR } from '@/lib/christmas';
import { categoryCounts } from '@/lib/category-counts';
import { AiSearch } from '@/components/home/AiSearch';
import { SectionHead, EntryTiles, DivisionsGrid, CategoryCards, BusinessBand, TrustRow } from '@/components/home/Sections';
import { Icon } from '@/components/ui/Icon';
import { AiToolsBanner } from '@/components/ai-tools/AiTools';

// Per visitor market (cookie), so rendered per request; the API answers from Postgres in a few ms.
export const dynamic = 'force-dynamic';
export const metadata = { alternates: { canonical: '/' } };

const SYMBOL: Record<string, string> = { USD: '$', GBP: '£', EUR: '€', INR: '₹', AUD: 'A$', CAD: 'C$' };
const search = (qs: string, revalidate = 120) => api<{ results: SearchResult[] }>(`/catalog/search?${qs}`, { revalidate }).then((r) => r?.results ?? []);

export default async function Home() {
  const country = await market();
  // Featured: the visitor's market only, one per brand/family, ordered by verified value (stock, fresh price, known delivery,
  // shopper demand). Commission is never an input.
  const [featured, counts] = await Promise.all([search(`q=&country=${country}&diverse=1&sort=recommended`), categoryCounts(country)]);
  const shown = new Set(featured.slice(0, 8).map((p) => p.id));
  // Category cards: categories with products in this market, each pictured by a real product listed in it.
  const topCats = counts.filter((c) => c.local > 0).slice(0, 8);
  const catImages = await Promise.all(topCats.map(async (c) => (await search(`q=&country=${country}&category=${c.slug}&sort=recommended`, 600)).find((p) => p.image)?.image ?? null));
  const categories = topCats.map((c, i) => ({ slug: c.slug, name: c.name, count: c.local, image: catImages[i] ?? null }));
  // One affordable band, without anything already shown above (owner: no repeated listings).
  const budgetMax = country === 'IN' ? 1000 : 25;
  const budget = (await search(`q=&country=${country}&maxPrice=${budgetMax}&diverse=1&sort=recommended`, 300)).filter((p) => !shown.has(p.id)).slice(0, 8);
  // Only when the local list is thin: partner stores abroad, clearly labelled (owner: no irrelevant regional products).
  const abroad = featured.length >= 8 ? [] : (await search(`q=&excludeCountry=${country}&diverse=1&sort=recommended`)).slice(0, 8);
  const tools = TOOLS.filter((t) => t.status === 'live').slice(0, 4);
  const sym = SYMBOL[featured[0]?.currency_code ?? (country === 'IN' ? 'INR' : 'USD')] ?? '';

  return (
    <>
      {/* 1. AI-first hero: one universal purchasing search */}
      <section className="relative overflow-hidden bg-ink-900 text-white">
        <div aria-hidden="true" className="pointer-events-none absolute inset-0 bg-[radial-gradient(60%_80%_at_80%_0%,rgba(18,179,163,.28),transparent_60%),radial-gradient(50%_60%_at_0%_100%,rgba(45,212,191,.12),transparent_60%)]" />
        <div className="container-page relative py-6 text-center sm:py-14 md:py-20">
          <p className="hidden items-center gap-2 rounded-full sm:inline-flex bg-white/10 px-3 py-1 text-xs font-medium text-teal-300 ring-1 ring-white/15"><Icon name="sparkle" size={14} />AI-powered shopping, price comparison and business purchasing</p>
          <h1 className="mx-auto max-w-3xl text-2xl leading-tight text-white sm:mt-5 sm:text-3xl md:text-5xl">Tell us what you need. <span className="text-teal-400">We’ll find the best way to buy it.</span></h1>
          <p className="mx-auto mt-4 hidden max-w-2xl text-ink-200 sm:block md:text-lg">Real offers from approved stores and suppliers, compared on price and delivery. You always choose and pay yourself.</p>
          <div className="mx-auto mt-4 max-w-3xl sm:mt-8"><AiSearch examples={[country === 'IN' ? 'Gift under ₹2,000' : 'Gift under $30', 'Wireless earbuds', '100 office chairs', 'Compare phone chargers']} /></div>
          <div className="mt-8 hidden sm:block"><TrustRow /></div>
        </div>
      </section>

      {/* Phones: products in the first screen (owner: products first). Same ranked picks as "Top picks" below. */}
      {featured.length > 0 && (
        <section className="container-page pt-4 sm:hidden" aria-label="Top picks">
          <div className="flex items-baseline justify-between"><h2 className="text-base font-semibold text-ink-900">Top picks for {country}</h2><Link href="/categories" className="link text-sm">See all</Link></div>
          <ul className="-mx-4 mt-3 flex snap-x gap-3 overflow-x-auto px-4 pb-2 [&>li]:w-40 [&>li]:shrink-0 [&>li]:snap-start">
            {featured.slice(0, 8).map((p) => <ProductCard key={p.id} p={p} market={country} />)}
          </ul>
        </section>
      )}

      {/* 2. Entry points: shopping, business, AI, quotations, suppliers, developers */}
      <section className="container-page relative mt-4 sm:-mt-6 md:-mt-8"><EntryTiles /></section>

      {/* 3. The five divisions, above the product listings */}
      <section className="container-page section pb-0">
        <SectionHead eyebrow="Five ways to buy" title={`The ${BRAND} platform`} lead="Each part is labelled honestly: Live works today, In development is being built." />
        <div className="mt-6"><DivisionsGrid /></div>
      </section>

      {/* 4. Visual categories */}
      {categories.length > 0 && (
        <section className="container-page section pb-0">
          <SectionHead eyebrow="Explore" title="Shop by category" href="/categories" linkText="All categories" />
          <div className="mt-6"><CategoryCards items={categories} /></div>
        </section>
      )}

      {/* 5. Featured products for the selected country */}
      <section className="container-page section pb-0">
        <SectionHead eyebrow={`For ${country}`} title="Top picks" lead="Ranked by checked price, stock, delivery and what shoppers choose. Never by commission." href="/search" />
        <div className="mt-6"><ProductGrid market={country} items={featured.slice(0, 8)} empty={country === 'IN' ? <>Partner offers for India are coming soon. Meanwhile, see <Link href="/our-products" className="link">our own bonsai and terrarium products on Amazon.in</Link>, or <Link href="/assistant#find-it" className="link">ask us to find something</Link>.</> : <>No products with offers for {country} yet. We only list products from approved partners, with checked prices. More are added every hour, or <Link href="/assistant#find-it" className="link">ask us to find something</Link>.</>} /></div>
      </section>

      {budget.length >= 4 && (
        <section className="container-page section pb-0">
          <SectionHead eyebrow="Great value" title={`Under ${sym}${budgetMax.toLocaleString()}`} href={`/search?maxPrice=${budgetMax}`} />
          <div className="mt-6"><ProductGrid market={country} items={budget} empty={null} /></div>
        </section>
      )}

      {abroad.length > 0 && (
        <section className="container-page section pb-0">
          <SectionHead title="From partner stores in other countries" lead={<>Prices are in the store’s own currency. Check delivery to {country} on the store’s site before you buy.</>} />
          <div className="mt-6"><ProductGrid market={country} items={abroad} empty={null} /></div>
        </section>
      )}

      {/* India only: the owner's own bonsai and terrariums are sold through Amazon.in and do not ship elsewhere. */}
      {country === 'IN' && <div className="container-page"><OwnProductsStrip title="Our own bonsai and terrariums" /></div>}

      {/* 6. Business purchasing */}
      <section className="container-page mt-10"><AiToolsBanner from="home" /></section>
      <section className="container-page section pb-0"><BusinessBand /></section>
      <section className="container-page section pb-0"><MatestBand /></section>

      {christmasActive() && (
        <section className="container-page section pb-0">
          <SectionHead eyebrow="Seasonal" title={`Christmas gift guide ${CHRISTMAS_YEAR}`} href="/christmas" linkText="All gift ideas" />
          <ul className="mt-6 flex flex-wrap gap-2">
            {GIFT_COLLECTIONS.map((g) => <li key={g.slug}><Link href={`/christmas/${g.slug}`} className="chip"><Icon name="gift" size={14} className="text-teal-700" />{g.title}</Link></li>)}
          </ul>
        </section>
      )}

      {/* 7. AI agents that work for the shopper */}
      <section className="container-page section pb-0" aria-labelledby="ai-agents">
        <SectionHead eyebrow={`${BRAND} AI`} title="Let AI do the legwork" />
        <ul className="mt-6 grid gap-4 md:grid-cols-3">
          {[
            { href: '/assistant', icon: 'sparkle' as const, t: 'AI shopping assistant', x: 'Say what you need and your budget. It searches approved stores and compares their real prices side by side.', c: 'Ask now' },
            { href: '/assistant#find-it', icon: 'bell' as const, t: 'Find it for me', x: 'Can’t find it? Our agents keep looking for 30 days and email you real matches under your budget. Nothing is bought for you.', c: 'Start a request' },
            { href: '/ai/budget', icon: 'wallet' as const, t: 'Budget planner', x: 'Give a budget and a shopping list; get the cheapest set of real products that fits.', c: 'Plan a budget' },
          ].map((a) => (
            <li key={a.href}><Link href={a.href} className="card-link flex h-full flex-col"><span className="icon-tile"><Icon name={a.icon} /></span><p className="mt-3 font-display font-bold">{a.t}</p><p className="mt-1 flex-1 text-sm text-ink-600">{a.x}</p><p className="mt-3 flex items-center gap-1 text-sm font-medium text-teal-700">{a.c}<Icon name="arrow" size={16} /></p></Link></li>
          ))}
        </ul>
      </section>

      {/* 8. Free tools and guides (internal links for SEO) */}
      <section className="container-page section pb-0">
        <div className="grid gap-10 lg:grid-cols-2">
          <div>
            <SectionHead title="Free shopping tools" href="/tools" linkText="All tools" />
            <ul className="mt-5 grid gap-3 sm:grid-cols-2">{tools.map((t) => <li key={t.n}><Link href={toolHref(t)!} className="card-link block h-full"><h3 className="text-[15px]">{t.name}</h3><p className="mt-1 text-sm text-ink-600">{t.blurb}</p></Link></li>)}</ul>
          </div>
          <div>
            <SectionHead title="Buying guides" href="/guides" linkText="All guides" />
            <ul className="mt-5 divide-y divide-line rounded-xl border border-line bg-white shadow-card">{GUIDES.slice(0, 5).map((g) => <li key={g.slug}><Link href={`/guides/${g.slug}`} className="flex items-center justify-between gap-3 px-4 py-3 text-sm hover:bg-mist"><span className="font-medium text-ink-800">{g.title}</span><Icon name="arrow" size={16} className="text-ink-400" /></Link></li>)}</ul>
          </div>
        </div>
      </section>

      {/* 9. How BuySense works */}
      <section className="container-page section">
        <div className="panel grid gap-6 p-6 md:grid-cols-3 md:p-8">
          <div><Icon name="store" className="text-teal-700" /><h3 className="mt-2 text-base">Partner stores</h3><p className="mt-1 text-sm text-ink-600">“Buy from seller” takes you to the seller’s own checkout. They handle payment, delivery and returns. We may earn a commission.</p></div>
          <div><Icon name="truck" className="text-teal-700" /><h3 className="mt-2 text-base">Sold by {BRAND}</h3><p className="mt-1 text-sm text-ink-600">Products with “Buy now” are sold by us, with our own secure checkout and clear shipping and return terms.</p></div>
          <div><Icon name="shield" className="text-teal-700" /><h3 className="mt-2 text-base">Honest rankings</h3><p className="mt-1 text-sm text-ink-600">We rank by relevance, quality, value and availability, never by commission. <Link className="link" href="/legal/editorial-methodology">Read our method</Link>.</p></div>
        </div>
      </section>
    </>
  );
}
