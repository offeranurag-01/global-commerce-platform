import Link from 'next/link';
import { notFound } from 'next/navigation';
import { WhatsAppButton } from '@/components/WhatsAppButton';
import { ProductEnquiry } from '@/components/ProductEnquiry';
import { IndiaBuyNow } from '@/components/IndiaBuyNow';
import { SITE_URL } from '@/lib/api';
import { breadcrumbLd, ldJson } from '@/lib/seo';
import { ownProductPage, ownProductPages } from '@/lib/own-product-pages';

/** One page per own product (24 Dec 2026): built from own-products.ts at build time, so every page exists without the API. */
export function generateStaticParams() { return ownProductPages().map((p) => ({ slug: p.slug })); }
export const dynamicParams = false;

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }) {
  const p = ownProductPage((await params).slug);
  if (!p) return {};
  const title = p.group === 'powder' ? `${p.titleName}: price per kg in India, bulk and jars` : p.group === 'jar' ? `${p.titleName}: price in India` : `${p.titleName}: price in India, order online`;
  const description = `${p.titleName}. ${p.priceLines.join('. ')}. ${p.uses[0] ?? ''}. Order on WhatsApp or tell us your quantity and city.`;
  return { title, description, alternates: { canonical: `/our-products/${p.slug}` },
    openGraph: { type: 'website', title, description, url: `/our-products/${p.slug}`, ...(p.photo ? { images: [{ url: p.photo, alt: p.name }] } : {}) } };
}

export default async function OwnProductPage({ params }: { params: Promise<{ slug: string }> }) {
  const p = ownProductPage((await params).slug);
  if (!p) notFound();
  const unit = p.group === 'powder' ? 'kg' : p.group === 'jar' ? 'jars' : 'pieces';
  const image = p.photo ? (p.photo.startsWith('http') ? p.photo : `${SITE_URL}${p.photo}`) : undefined;
  // Structured data: only facts we hold (name, picture, our India price and its unit). No ratings, reviews or stock claims.
  const productLd = { '@context': 'https://schema.org', '@type': 'Product', name: p.name, ...(image ? { image } : {}), category: p.kind,
    offers: { '@type': 'Offer', price: p.offer.priceInr, priceCurrency: 'INR', url: `${SITE_URL}/our-products/${p.slug}`,
      priceSpecification: { '@type': 'UnitPriceSpecification', price: p.offer.priceInr, priceCurrency: 'INR', unitText: p.offer.unit } } };
  const faqLd = { '@context': 'https://schema.org', '@type': 'FAQPage', mainEntity: p.faq.map((f) => ({ '@type': 'Question', name: f.q, acceptedAnswer: { '@type': 'Answer', text: f.a } })) };
  return (
    <div className="mx-auto max-w-5xl px-4 py-10">
      <nav className="text-sm text-ink-600" aria-label="Breadcrumb"><Link className="underline" href="/our-products">Our products</Link> / {p.name}</nav>
      <div className="mt-4 grid gap-8 md:grid-cols-2">
        {p.photo ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={p.photo} alt={p.name} width={600} height={600} className="aspect-square w-full rounded-lg object-cover" />
        ) : <div className="hidden md:block" />}
        <div>
          <p className="text-sm font-medium text-teal-700">{p.kind} · {p.group === 'plant' ? 'Ships across India and abroad' : 'India only'}</p>
          <h1 className="mt-1 text-3xl">{p.name}</h1>
          <ul className="mt-4 space-y-1">{p.priceLines.map((l, i) => <li key={l} className={i === 0 ? 'text-xl font-semibold text-ink-900' : 'text-ink-600'}>{l}</li>)}</ul>
          <p className="mt-3 text-sm text-ink-600"><strong>Smallest order:</strong> {p.minOrder}</p>
          {p.online
            ? <p className="mt-1 text-sm text-ink-600">Prices are in Indian rupees and include GST.{p.group === 'plant' ? ' For delivery outside India, ask on WhatsApp.' : ''}</p>
            : <p className="mt-1 text-sm text-ink-600">Prices are in Indian rupees. We confirm the price, stock and delivery cost before you pay.</p>}
          {/* Online payment (Cashfree) appears only when it is switched on; WhatsApp ordering always stays. */}
          {p.online ? <IndiaBuyNow itemId={p.online.id} name={p.name} priceInr={p.online.priceInr} deliveryInr={p.online.deliveryInr} /> : null}
          <div className="mt-5 flex flex-wrap gap-3">{p.whatsapp.map((w) => <WhatsAppButton key={w.label} text={w.text} label={w.label} creditAffiliate />)}</div>
          <h2 className="mt-8 text-lg">How it is used</h2>
          <ul className="mt-2 list-disc space-y-1 pl-5 text-ink-700">{p.uses.map((u) => <li key={u}>{u}</li>)}</ul>
        </div>
      </div>
      <div className="mt-10 grid gap-8 md:grid-cols-2">
        <ProductEnquiry product={p.requestProduct} slug={p.slug} unit={unit} country={p.group === 'plant' ? undefined : 'IN'} />
        <section aria-labelledby="faq">
          <h2 id="faq" className="text-lg">Questions</h2>
          <dl className="mt-3 space-y-4">{p.faq.map((f) => <div key={f.q}><dt className="font-semibold text-ink-900">{f.q}</dt><dd className="mt-1 text-sm text-ink-600">{f.a}</dd></div>)}</dl>
        </section>
      </div>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: ldJson(breadcrumbLd([{ name: 'Home', path: '/' }, { name: 'Our products', path: '/our-products' }, { name: p.name, path: `/our-products/${p.slug}` }])) }} />
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: ldJson(productLd) }} />
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: ldJson(faqLd) }} />
    </div>
  );
}
