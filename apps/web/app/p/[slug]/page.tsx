import Link from 'next/link';
import { notFound } from 'next/navigation';
import { api, money, ago, SITE_URL, type SearchResult } from '@/lib/api';
import { ProductGrid } from '@/components/ProductGrid';
import { PriceAlertForm } from '@/components/PriceAlertForm';
import { breadcrumbLd, ldJson } from '@/lib/seo';

interface Offer { id: string; model: string; price: number; currency_code: string; availability: string; delivery_info: string | null; shipping_price: number | null; country_code: string; price_observed_at: string; merchant: string | null; merchant_rating: number | null; action: { type: 'redirect'; url: string } | { type: 'add_to_cart'; offerId: string } | { type: 'unavailable'; reason: string } }
interface ProductResp { product: { id: string; slug: string; title: string; description: string | null; brand: string | null; category_name: string | null; benefits: string[] | null; limitations: string[] | null; indexable: boolean; status: string }; specs: { key: string; value: string; unit: string | null }[]; images: { url: string; alt_text: string | null }[]; offers: Offer[]; related?: SearchResult[]; seo?: { title: string | null; description: string | null } | null }

async function load(slug: string) { return /^[a-z0-9-]{1,200}$/.test(slug) ? api<ProductResp>(`/catalog/products/${slug}`, { revalidate: 300 }) : null; }

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const d = await load(slug);
  if (!d) return {};
  const description = d.seo?.description ?? d.product.description?.slice(0, 155);
  const image = d.images[0]?.url;
  return { title: d.seo?.title ? { absolute: d.seo.title } : d.product.title, description, alternates: { canonical: `/p/${d.product.slug}` }, robots: { index: d.product.indexable, follow: true },
    openGraph: { type: 'website', title: d.product.title, description, url: `/p/${d.product.slug}`, ...(image ? { images: [{ url: image, alt: d.images[0]?.alt_text ?? d.product.title }] } : {}) } };
}

export default async function ProductPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const d = await load(slug);
  if (!d) notFound();
  const { product: p, specs, images, offers } = d;
  const history = (await api<{ observed_at: string; price: number; currency_code: string }[]>(`/catalog/products/${p.slug}/price-history`, { revalidate: 3600 })) ?? [];
  // Replacement finder (BuySense AI, capability 15): cheaper products in the same category that share a product word.
  const cheaper = (await api<{ results: (SearchResult & { saving: number })[] }>(`/catalog/products/${p.slug}/alternatives`, { revalidate: 600 }))?.results ?? [];
  const hasAffiliate = offers.some((o) => o.action.type === 'redirect');
  const jsonLd = {
    '@context': 'https://schema.org', '@type': 'Product', name: p.title, description: p.description ?? undefined, brand: p.brand ? { '@type': 'Brand', name: p.brand } : undefined,
    image: images.map((i) => i.url), url: `${SITE_URL}/p/${p.slug}`,
    offers: offers.map((o) => ({ '@type': 'Offer', url: `${SITE_URL}/p/${p.slug}`, price: o.price.toFixed(2), priceCurrency: o.currency_code, availability: o.availability === 'in_stock' ? 'https://schema.org/InStock' : o.availability === 'preorder' ? 'https://schema.org/PreOrder' : 'https://schema.org/OutOfStock', seller: o.merchant ? { '@type': 'Organization', name: o.merchant } : undefined })),
  };
  return (
    <div className="mx-auto max-w-7xl px-4 py-10">
      <nav aria-label="Breadcrumb" className="text-sm text-ink-500">Home › {p.category_name ?? 'Products'}</nav>
      <div className="mt-4 grid gap-8 lg:grid-cols-[1fr_380px]">
        <div>
          <h1 className="text-3xl">{p.title}</h1>
          {p.brand && <p className="mt-1 text-ink-600">by {p.brand}</p>}
          {images[0] && /* eslint-disable-next-line @next/next/no-img-element */ <img src={images[0].url} alt={images[0].alt_text ?? p.title} className="mt-6 max-h-96 rounded-xl object-contain" />}
          {p.description && <p className="mt-6 whitespace-pre-line text-ink-700">{p.description}</p>}
          {!!p.benefits?.length && <><h2 className="mt-8 text-xl">Benefits</h2><ul className="mt-2 list-disc pl-6">{p.benefits.map((b) => <li key={b}>{b}</li>)}</ul></>}
          {!!p.limitations?.length && <><h2 className="mt-6 text-xl">Limitations</h2><ul className="mt-2 list-disc pl-6">{p.limitations.map((b) => <li key={b}>{b}</li>)}</ul></>}
          {!!specs.length && (<><h2 className="mt-8 text-xl">Key specifications</h2><table className="mt-3 w-full text-sm"><tbody>{specs.map((s) => <tr key={s.key} className="border-b border-ink-100"><th className="py-2 pr-4 text-left font-medium text-ink-600">{s.key}</th><td className="tabular">{s.value}{s.unit ? ` ${s.unit}` : ''}</td></tr>)}</tbody></table></>)}
          <h2 className="mt-8 text-xl">Price history</h2>
          {history.length ? <ul className="mt-2 text-sm tabular">{history.slice(0, 10).map((h, i) => <li key={i}>{new Date(h.observed_at).toLocaleDateString()}: {money(h.price, h.currency_code)}</li>)}</ul> : <p className="mt-2 text-sm text-ink-500">No price history recorded yet.</p>}
        </div>
        <aside className="space-y-4">
          <div className="card">
            <h2 className="text-lg">Available offers</h2>
            {!offers.length && <p className="mt-2 text-sm text-ink-500">No current offers in your country.</p>}
            <ul className="mt-3 space-y-4">
              {offers.map((o) => (
                <li key={o.id} className="border-b border-ink-100 pb-4 last:border-0">
                  <div className="flex items-baseline justify-between"><span className="text-xl font-semibold tabular">{money(o.price, o.currency_code)}</span><span className="text-xs text-ink-500">checked {ago(o.price_observed_at)}</span></div>
                  <p className="text-sm text-ink-600">{o.merchant ?? 'Seller'}{o.merchant_rating ? ` · rated ${o.merchant_rating}/5` : ''} · {o.availability.replace('_', ' ')}</p>
                  {o.delivery_info && <p className="text-xs text-ink-500">{o.delivery_info}</p>}
                  {o.action.type !== 'redirect' && o.model !== 'digital' && <p className="text-xs text-ink-600">{o.shipping_price != null ? (o.shipping_price > 0 ? `Shipping to ${o.country_code}: ${money(o.shipping_price, o.currency_code)}` : `Free shipping to ${o.country_code}`) : 'Shipping cost shown at checkout'} · <Link href="/legal/shipping" className="underline">Shipping</Link> · <Link href="/legal/returns" className="underline">Returns</Link></p>}
                  {o.action.type === 'redirect'
                    ? <a href={o.action.url} rel="sponsored nofollow noopener" target="_blank" className="btn-primary mt-3 w-full">Buy from {o.merchant ?? 'seller'} ↗</a>
                    : o.action.type === 'add_to_cart' ? <a href={`/checkout?offer=${o.action.offerId}`} className="btn-primary mt-3 w-full">Buy now</a>
                    : <p className="mt-3 rounded-lg bg-ink-50 p-2 text-center text-sm text-ink-600">{o.action.reason}. Set a price alert below to hear when it does.</p>}
                </li>
              ))}
            </ul>
            {hasAffiliate && <p className="mt-3 text-xs text-ink-500">Partner links: the seller handles payment, delivery, returns and warranty. We may earn a commission at no extra cost to you. Prices can change after the time shown.</p>}
          </div>
          <a href={`/compare?p=${p.slug}`} className="btn-ghost w-full">Compare with other products</a>
          <PriceAlertForm slug={p.slug} />
        </aside>
      </div>
      {cheaper.length > 0 && (<section className="mt-12"><h2 className="text-xl">Cheaper alternatives</h2><p className="mt-1 text-sm text-ink-600">Similar products in the same category for less. Check the specs match what you need.</p><div className="mt-4"><ProductGrid items={cheaper} empty={null} /></div></section>)}
      {!!d.related?.length && (<section className="mt-12"><h2 className="text-xl">Related products</h2><div className="mt-4"><ProductGrid items={d.related} empty={null} /></div></section>)}
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: ldJson(offers.length ? jsonLd : { ...jsonLd, offers: undefined }) }} />
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: ldJson(breadcrumbLd([{ name: 'Home', path: '/' }, { name: p.title, path: `/p/${p.slug}` }])) }} />
    </div>
  );
}
