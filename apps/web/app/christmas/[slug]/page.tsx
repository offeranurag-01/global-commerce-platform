import Link from 'next/link';
import { notFound } from 'next/navigation';
import { GIFT_COLLECTIONS, giftBySlug, CHRISTMAS_YEAR } from '@/lib/christmas';
import { collectionProducts } from '@/lib/christmas-data';
import { ProductGrid } from '@/components/ProductGrid';
import { ChristmasDelivery } from '@/components/ChristmasDelivery';
import { breadcrumbLd, ldJson } from '@/lib/seo';
import { SITE_URL } from '@/lib/api';

export const dynamic = 'force-dynamic'; // data pages render per request (api() caches the data); build-time renders had no API and stayed empty
export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const g = giftBySlug(slug);
  return g ? { title: `${g.title} (${CHRISTMAS_YEAR})`, description: g.description, alternates: { canonical: `/christmas/${g.slug}` } } : {};
}

export default async function GiftCollectionPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const g = giftBySlug(slug);
  if (!g) notFound();
  const items = await collectionProducts(g);
  const others = GIFT_COLLECTIONS.filter((x) => x.slug !== g.slug);
  const ld = [
    breadcrumbLd([{ name: 'Home', path: '/' }, { name: 'Christmas gift guide', path: '/christmas' }, { name: g.title, path: `/christmas/${g.slug}` }]),
    { '@context': 'https://schema.org', '@type': 'FAQPage', mainEntity: g.faq.map((f) => ({ '@type': 'Question', name: f.q, acceptedAnswer: { '@type': 'Answer', text: f.a } })) },
    ...(items.length ? [{ '@context': 'https://schema.org', '@type': 'ItemList', name: g.title, itemListElement: items.map((p, i) => ({ '@type': 'ListItem', position: i + 1, url: `${SITE_URL}/p/${p.slug}`, name: p.title })) }] : []),
  ];
  return (
    <div className="mx-auto max-w-7xl px-4 py-10">
      <nav aria-label="Breadcrumb" className="text-sm text-ink-500"><Link href="/">Home</Link> › <Link href="/christmas">Christmas gift guide</Link></nav>
      <h1 className="mt-3 text-3xl">{g.title}</h1>
      <p className="mt-3 max-w-3xl text-ink-700">{g.intro}</p>
      <div className="mt-6 max-w-3xl"><ChristmasDelivery instant={g.instant} /></div>
      <p className="mt-3 max-w-3xl text-sm text-ink-700">Items sold by BuySense ship in about 1–2 weeks and arrive after December 25. Partner stores show their own delivery date before you pay.</p>
      <div className="mt-8"><ProductGrid items={items} empty={<>Picks appear here as partner stores confirm US prices for this collection. Try the <Link href="/tools/gift-finder" className="underline">gift finder</Link> or another collection below.</>} /></div>
      {items.length > 0 && <p className="mt-3 text-xs text-ink-500">Cheapest first. Prices come from partner feeds and show when they were last checked; they can change.</p>}
      <div className="mt-12 grid gap-8 md:grid-cols-2">
        <section><h2 className="text-xl">Buying tips</h2><ul className="mt-3 list-disc space-y-1 pl-6 text-ink-700">{g.tips.map((t) => <li key={t}>{t}</li>)}</ul></section>
        <section><h2 className="text-xl">Questions</h2><dl className="mt-3 space-y-3">{g.faq.map((f) => <div key={f.q}><dt className="font-medium">{f.q}</dt><dd className="text-ink-700">{f.a}</dd></div>)}</dl></section>
      </div>
      <section className="mt-12 border-t border-ink-100 pt-6">
        <h2 className="text-lg">More Christmas gift ideas</h2>
        <ul className="mt-2 flex flex-wrap gap-2 text-sm">{others.map((o) => <li key={o.slug}><Link href={`/christmas/${o.slug}`} className="rounded-full bg-ink-50 px-3 py-1 hover:text-teal-700">{o.title}</Link></li>)}</ul>
      </section>
      <p className="mt-8 text-xs text-ink-500">Some links are affiliate links: we may earn a commission at no extra cost to you; it never changes the order. <Link href="/legal/affiliate-disclosure" className="underline">How we make money</Link></p>
      {ld.map((x, i) => <script key={i} type="application/ld+json" dangerouslySetInnerHTML={{ __html: ldJson(x) }} />)}
    </div>
  );
}
