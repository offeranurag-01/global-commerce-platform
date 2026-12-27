import Link from 'next/link';
import { PRODUCT_SUMMARIES } from '@/lib/product-summaries';
import { notFound } from 'next/navigation';
import { cleanTitle, cleanDescription, dropResellerNotes, listingSummary, buyTiming, deliveredTotal, sortByDeliveredTotal } from '@gacp/core';
import { api, money, ago, SITE_URL, type SearchResult } from '@/lib/api';
import { ProductGrid } from '@/components/ProductGrid';
import { PriceAlertForm } from '@/components/PriceAlertForm';
import { Gallery } from '@/components/product/Gallery';
import { Icon } from '@/components/ui/Icon';
import { importNotice } from '@/lib/import-notice';
import { BuyNowButton } from '@/components/product/BuyNowButton';
import { breadcrumbLd, ldJson } from '@/lib/seo';

interface Offer { id: string; model: string; price: number; currency_code: string; availability: string; delivery_info: string | null; shipping_price: number | null; country_code: string; price_observed_at: string; merchant: string | null; merchant_rating: number | null; action: { type: 'redirect'; url: string } | { type: 'add_to_cart'; offerId: string } | { type: 'unavailable'; reason: string } }
interface ProductResp { product: { id: string; slug: string; title: string; description: string | null; brand: string | null; category_name: string | null; category_slug?: string | null; benefits: string[] | null; limitations: string[] | null; indexable: boolean; status: string }; specs: { key: string; value: string; unit: string | null }[]; images: { url: string; alt_text: string | null }[]; offers: Offer[]; related?: SearchResult[]; options?: { slug: string; title: string; price: number; currency_code: string }[]; seo?: { title: string | null; description: string | null } | null }

async function load(slug: string) { return /^[a-z0-9-]{1,200}$/.test(slug) ? api<ProductResp>(`/catalog/products/${slug}`, { revalidate: 300 }) : null; }

const AVAIL: Record<string, [string, string]> = { in_stock: ['In stock', 'text-teal-800 bg-teal-50'], preorder: ['Pre-order', 'text-ink-800 bg-amber-100'], out_of_stock: ['Out of stock', 'text-danger bg-red-50'], discontinued: ['Discontinued', 'text-danger bg-red-50'], unknown: ['Stock not confirmed', 'text-ink-600 bg-ink-50'] };
const PARTNER = (o: Offer) => o.action.type === 'redirect';

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const d = await load(slug);
  if (!d) return {};
  const title = cleanTitle(d.product.title);
  // Stored search titles were built from the supplier's raw title, so its notes to resellers are dropped here too.
  const seoTitle = d.seo?.title ? dropResellerNotes(d.seo.title) : null;
  const own = PRODUCT_SUMMARIES[d.product.id];
  const description = own?.meta ?? (d.seo?.description ? dropResellerNotes(d.seo.description) : null) ?? (listingSummary(d.product.description) || undefined);
  const image = d.images[0]?.url;
  return { title: seoTitle ? { absolute: seoTitle } : title, description, alternates: { canonical: `/p/${d.product.slug}` }, robots: { index: d.product.indexable, follow: true },
    openGraph: { type: 'website', title, description, url: `/p/${d.product.slug}`, ...(image ? { images: [{ url: image, alt: title }] } : {}) } };
}

/** Delivery estimate we can stand behind: the seller's own text, or our configured shipping time for items we sell. Never guessed. */
function deliveryText(o: Offer) {
  if (o.delivery_info) return o.delivery_info;
  if (o.model === 'digital') return 'Instant download after payment';
  if (!PARTNER(o) && process.env.SHIPPING_TIME_TEXT) return process.env.SHIPPING_TIME_TEXT;
  return PARTNER(o) ? 'Shown on the store’s checkout' : 'Shown at checkout';
}
function shippingText(o: Offer) {
  if (o.model === 'digital') return 'No shipping (digital)';
  if (PARTNER(o)) return o.shipping_price != null ? (o.shipping_price > 0 ? `${money(o.shipping_price, o.currency_code)} delivery` : 'Free delivery') : 'Delivery cost on the store’s site';
  return o.shipping_price != null ? (o.shipping_price > 0 ? `${money(o.shipping_price, o.currency_code)} shipping to ${o.country_code}` : `Free shipping to ${o.country_code}`) : 'Shipping cost shown at checkout';
}

export default async function ProductPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const d = await load(slug);
  if (!d) notFound();
  const { product: p, specs, offers } = d;
  const images = d.images.map((i) => ({ ...i, alt_text: i.alt_text && dropResellerNotes(i.alt_text) })); // the picture text repeats the supplier's raw title
  const history = (await api<{ observed_at: string; price: number; currency_code: string; offer_id?: string; valid_until?: string | null }[]>(`/catalog/products/${p.slug}/price-history`, { revalidate: 3600 })) ?? [];
  // Replacement finder (BuySense AI, capability 15): cheaper products in the same category that share a product word.
  const cheaper = (await api<{ results: (SearchResult & { saving: number })[] }>(`/catalog/products/${p.slug}/alternatives`, { revalidate: 600 }))?.results ?? [];
  const title = cleanTitle(p.title);
  const text = cleanDescription(p.description);
  // Our own summary (AdSense thin-content fix, 25 Dec 2026) replaces the supplier's overview text; its facts stay in the specs table.
  const own = PRODUCT_SUMMARIES[p.id];
  // Specifications: verified specs from our database first, then facts the supplier stated in the description.
  const specRows = [...specs.map((s) => ({ key: s.key, value: `${s.value}${s.unit ? ` ${s.unit}` : ''}` })),
    ...text.facts.filter((f) => !specs.some((s) => s.key.toLowerCase() === f.key.toLowerCase()))];
  const best = offers[0];
  const hasAffiliate = offers.some(PARTNER);
  // Total delivered cost (owner 18 Dec): item + known delivery. Unknown delivery stays unknown, never guessed.
  const costOf = (o: Offer) => ({ price: o.price, shipping: o.shipping_price, digital: o.model === 'digital' });
  const byTotal = sortByDeliveredTotal(offers.map((o) => ({ ...costOf(o), o }))).map((x) => x.o);
  const totalKnown = offers.filter((o) => deliveredTotal(costOf(o)) != null).length;
  const lows = history.map((h) => h.price);
  // When to buy: today's lowest price against the daily lows we recorded (deterministic, no prediction, no commission input).
  const timing = buyTiming(history.map((h) => ({ price: h.price, currency: h.currency_code, observedAt: h.observed_at, offerId: h.offer_id, validUntil: h.valid_until })), best ? { price: best.price, currency: best.currency_code } : null);
  const TIMING_STYLE: Record<string, string> = { good_price: 'bg-teal-50 text-teal-800', typical: 'bg-mist text-ink-700', high: 'bg-amber-100 text-ink-800', not_enough_data: 'bg-mist text-ink-600' };
  const jsonLd = {
    '@context': 'https://schema.org', '@type': 'Product', name: title, description: own ? own.paragraphs.join(' ') : listingSummary(p.description, 500) || undefined, brand: p.brand ? { '@type': 'Brand', name: p.brand } : undefined,
    image: images.map((i) => i.url), url: `${SITE_URL}/p/${p.slug}`,
    offers: offers.map((o) => ({ '@type': 'Offer', url: `${SITE_URL}/p/${p.slug}`, price: o.price.toFixed(2), priceCurrency: o.currency_code, availability: o.availability === 'in_stock' ? 'https://schema.org/InStock' : o.availability === 'preorder' ? 'https://schema.org/PreOrder' : 'https://schema.org/OutOfStock', seller: o.merchant ? { '@type': 'Organization', name: o.merchant } : undefined })),
  };
  return (
    <div className="container-page py-6 md:py-10">
      <nav aria-label="Breadcrumb" className="flex flex-wrap items-center gap-1.5 text-sm text-ink-500">
        <Link href="/" className="hover:text-ink-900">Home</Link><span aria-hidden="true">›</span>
        {p.category_slug ? <Link href={`/categories/${p.category_slug.split('--')[0]}`} className="hover:text-ink-900">{p.category_name ?? 'Products'}</Link> : <span>{p.category_name ?? 'Products'}</span>}
      </nav>

      <div className="mt-5 grid grid-cols-1 gap-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] xl:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)] lg:gap-12">
        <Gallery images={images} title={title} />

        <div>
          {p.brand && <p className="text-sm font-semibold uppercase tracking-wide text-teal-700">{p.brand}</p>}
          <h1 className="mt-1 text-2xl leading-snug md:text-3xl">{title}</h1>
          {!!d.options?.length && (() => {
            // Other sizes / colours (variant grouping): label each by the part of its title that differs.
            const all = [{ slug: p.slug, title: p.title, price: d.offers[0]?.price ?? 0, currency_code: d.offers[0]?.currency_code ?? 'USD' }, ...d.options!].sort((a, b) => a.title.localeCompare(b.title, 'en', { numeric: true }));
            let n = 0; const t0 = all[0]!.title; while (n < t0.length && all.every((o) => o.title[n] === t0[n])) n++;
            const label = (t: string) => t.slice(n).replace(/^[\s,–|/(-]+|[\s)]+$/g, '') || t;
            return (
              <div className="mt-4"><p className="text-sm font-medium text-ink-600">Options</p>
                <ul className="mt-2 flex flex-wrap gap-2 text-sm">{all.map((o) => (
                  <li key={o.slug}>{o.slug === p.slug ? <span aria-current="true" className="inline-block rounded-lg border-2 border-teal-700 px-3 py-1 font-semibold">{label(o.title)}</span>
                    : <Link href={`/p/${o.slug}`} className="inline-block rounded-lg border border-line px-3 py-1 hover:border-teal-700">{label(o.title)} <span className="text-ink-500">{money(o.price, o.currency_code)}</span></Link>}</li>))}</ul></div>
            );
          })()}

          {/* Buy box: price, shipping, delivery, stock and returns, all from the offer itself */}
          <div className="mt-6 rounded-2xl border border-line bg-white p-5 shadow-card md:p-6">
            {best ? (<>
              <div className="flex flex-wrap items-end justify-between gap-3">
                <div>
                  <p className="font-display text-3xl font-extrabold tabular text-ink-900 md:text-4xl">{money(best.price, best.currency_code)}</p>
                  <p className="mt-1 text-xs text-ink-500">{offers.length > 1 ? `Lowest of ${offers.length} offers · ` : ''}price checked {ago(best.price_observed_at)}</p>
                  {timing.verdict !== 'not_enough_data' && <a href="#history" className={`mt-2 inline-flex rounded-full px-2.5 py-0.5 text-xs font-semibold ${TIMING_STYLE[timing.verdict]}`}>{timing.verdict === 'good_price' ? 'Good time to buy: ' : timing.verdict === 'high' ? 'Consider waiting: ' : ''}{timing.headline}</a>}
                </div>
                <span className={`badge px-2.5 py-1 ${(AVAIL[best.availability] ?? AVAIL.unknown!)[1]}`}>{(AVAIL[best.availability] ?? AVAIL.unknown!)[0]}</span>
              </div>
              <dl className="mt-5 space-y-3 border-t border-line pt-5 text-sm">
                <div className="flex gap-3"><dt className="sr-only">Seller</dt><Icon name="store" className="text-ink-400" /><dd>{PARTNER(best) ? <>Sold by <strong>{best.merchant ?? 'partner store'}</strong> on their own site</> : <>Sold by <strong>BuySense</strong>, shipped by our supplier{best.merchant ? ` (${best.merchant})` : ''}</>}{best.merchant_rating ? ` · rated ${best.merchant_rating}/5` : ''}</dd></div>
                <div className="flex gap-3"><dt className="sr-only">Shipping</dt><Icon name="truck" className="text-ink-400" /><dd>{shippingText(best)}</dd></div>
                {!PARTNER(best) && importNotice(best.country_code) && <div className="flex gap-3"><dt className="sr-only">Import taxes</dt><Icon name="info" className="text-ink-400" /><dd>{importNotice(best.country_code)}</dd></div>}
                <div className="flex gap-3"><dt className="sr-only">Estimated delivery</dt><Icon name="clock" className="text-ink-400" /><dd>Delivery: {deliveryText(best)}</dd></div>
                <div className="flex gap-3"><dt className="sr-only">Returns</dt><Icon name="returns" className="text-ink-400" /><dd>{PARTNER(best) ? <>Returns and warranty handled by {best.merchant ?? 'the store'}</> : <>Returns accepted · <Link href="/legal/returns" className="link">Return policy</Link> · <Link href="/legal/shipping" className="link">Shipping policy</Link></>}</dd></div>
              </dl>
              {best.action.type === 'redirect'
                ? <a href={best.action.url} rel="sponsored nofollow noopener" target="_blank" className="btn-primary btn-lg mt-6 w-full">Buy from {best.merchant ?? 'seller'}<Icon name="external" size={18} /></a>
                : best.action.type === 'add_to_cart' ? <BuyNowButton offerId={best.action.offerId} shipsTo={best.country_code} otherStores={hasAffiliate} />
                : <p className="mt-6 rounded-xl bg-mist p-3 text-center text-sm text-ink-600">{best.action.reason}. Set a price alert below to hear when it does.</p>}
              {hasAffiliate && <p className="mt-3 text-xs text-ink-500">Partner links: the seller handles payment, delivery, returns and warranty. We may earn a commission at no extra cost to you. Prices can change after the time shown.</p>}
            </>) : <p className="text-sm text-ink-600">No current offers in your country. Set a price alert below and we will email you when one appears.</p>}
          </div>

          <div className="mt-4 grid gap-3 sm:grid-cols-2">
            <a href={`/compare?p=${p.slug}`} className="btn-ghost"><Icon name="compare" size={18} />Compare with other products</a>
            <a href="#price-alert" className="btn-ghost"><Icon name="bell" size={18} />Price alert</a>
          </div>

          {own ? (
            <section className="mt-8" aria-labelledby="overview">
              <h2 id="overview" className="text-lg">Overview</h2>
              {own.paragraphs.map((x) => <p key={x} className="mt-2 text-ink-700">{x}</p>)}
              <p className="mt-2 text-xs text-ink-500">Written by BuySense from the seller’s specifications. Check details with the store before you buy.</p>
            </section>
          ) : (text.paragraphs.length > 0 || text.bullets.length > 0) && (
            <section className="mt-8" aria-labelledby="overview">
              <h2 id="overview" className="text-lg">Overview</h2>
              {text.paragraphs.map((x) => <p key={x} className="mt-2 text-ink-700">{x}</p>)}
              {text.bullets.length > 0 && <ul className="mt-3 space-y-1.5">{text.bullets.map((b) => <li key={b} className="flex gap-2 text-sm text-ink-700"><Icon name="check" size={18} className="mt-0.5 text-teal-700" />{b}</li>)}</ul>}
            </section>
          )}
          {!!p.benefits?.length && <section className="mt-6"><h2 className="text-lg">Benefits</h2><ul className="mt-2 list-disc space-y-1 pl-5 text-sm text-ink-700">{p.benefits.map((b) => <li key={b}>{b}</li>)}</ul></section>}
          {!!p.limitations?.length && <section className="mt-6"><h2 className="text-lg">Limitations</h2><ul className="mt-2 list-disc space-y-1 pl-5 text-sm text-ink-700">{p.limitations.map((b) => <li key={b}>{b}</li>)}</ul></section>}
          {!own && !text.paragraphs.length && !text.bullets.length && !specRows.length && <p className="mt-8 text-sm text-ink-500">The seller has not provided a description yet. Ask the seller or <Link href="/assistant" className="link">ask our assistant</Link> about similar products.</p>}
        </div>
      </div>

      <div className="mt-12 grid grid-cols-1 gap-8 lg:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)]">
        <div className="min-w-0 space-y-8">
          {specRows.length > 0 && (
            <section aria-labelledby="specs" className="card">
              <h2 id="specs" className="text-lg">Specifications</h2>
              <p className="mt-1 text-xs text-ink-500">As stated by the seller. Check sizes and compatibility before you buy.</p>
              <table className="table-clean mt-3"><tbody>{specRows.map((s) => <tr key={s.key}><th scope="row" className="w-2/5 !normal-case !tracking-normal !text-sm !font-medium !text-ink-600">{s.key}</th><td className="tabular">{s.value}</td></tr>)}</tbody></table>
            </section>
          )}
          {offers.length > 0 && (
            <section aria-labelledby="offers" className="card overflow-x-auto">
              <h2 id="offers" className="text-lg">Price comparison</h2>
              <p className="mt-1 text-xs text-ink-500">Every current offer we have checked for this product, cheapest total delivered cost first{totalKnown < offers.length ? ' (offers whose delivery cost only the store shows come after, by item price)' : ''}. Commission never changes this order.</p>
              <table className="table-clean mt-3 min-w-[640px]">
                <thead><tr><th>Seller</th><th>Price</th><th>Total delivered</th><th>Delivery</th><th>Stock</th><th><span className="sr-only">Buy</span></th></tr></thead>
                <tbody>{byTotal.map((o, i) => (
                  <tr key={o.id}>
                    <td className="font-medium">{o.merchant ?? (PARTNER(o) ? 'Partner store' : 'BuySense')}{i === 0 && offers.length > 1 ? <span className="badge ml-2 bg-teal-50 text-teal-800">{deliveredTotal(costOf(o)) != null ? 'Lowest total' : 'Lowest'}</span> : null}<span className="block text-xs font-normal text-ink-500">{PARTNER(o) ? 'Partner store' : 'Sold by BuySense'} · checked {ago(o.price_observed_at)}</span></td>
                    <td className="tabular font-semibold">{money(o.price, o.currency_code)}<span className="block text-xs font-normal text-ink-500">{shippingText(o)}</span></td>
                    <td className="tabular font-semibold">{(() => { const t = deliveredTotal(costOf(o)); return t != null ? money(t, o.currency_code) : <span className="text-xs font-normal text-ink-500">Delivery on store site</span>; })()}</td>
                    <td className="text-ink-600">{deliveryText(o)}</td>
                    <td>{(AVAIL[o.availability] ?? AVAIL.unknown!)[0]}</td>
                    <td className="text-right">{o.action.type === 'redirect' ? <a href={o.action.url} rel="sponsored nofollow noopener" target="_blank" className="link whitespace-nowrap">Go to store</a> : o.action.type === 'add_to_cart' ? <a href={`/checkout?offer=${o.action.offerId}`} className="link whitespace-nowrap">Buy now</a> : <span className="text-xs text-ink-500">Not yet</span>}</td>
                  </tr>))}</tbody>
              </table>
            </section>
          )}
        </div>
        <aside className="space-y-6">
          <section className="card" aria-labelledby="history">
            <h2 id="history" className="text-lg">Buy now or wait?</h2>
            <div className={`mt-2 rounded-xl p-3 text-sm ${TIMING_STYLE[timing.verdict]}`}><p className="font-semibold">{timing.headline}</p><p className="mt-1">{timing.reason}</p></div>
            <h3 className="mt-4 text-sm font-semibold text-ink-700">Price history</h3>
            {history.length ? (<>
              <p className="mt-1 text-sm text-ink-600">Lowest recorded {money(Math.min(...lows), history[0]!.currency_code)} · highest {money(Math.max(...lows), history[0]!.currency_code)}</p>
              <ul className="mt-3 divide-y divide-line text-sm tabular">{history.slice(0, 8).map((h, i) => <li key={i} className="flex justify-between py-1.5"><span className="text-ink-500">{new Date(h.observed_at).toLocaleDateString('en', { day: 'numeric', month: 'short', year: 'numeric' })}</span><span>{money(h.price, h.currency_code)}</span></li>)}</ul>
            </>) : <p className="mt-2 text-sm text-ink-500">No price history recorded yet.</p>}
          </section>
          <div id="price-alert"><PriceAlertForm slug={p.slug} /></div>
        </aside>
      </div>

      {cheaper.length > 0 && (<section className="mt-14"><h2 className="section-title">Cheaper alternatives</h2><p className="mt-1 text-sm text-ink-600">Similar products in the same category for less. Check the specifications match what you need.</p><div className="mt-5"><ProductGrid items={cheaper} empty={null} /></div></section>)}
      {!!d.related?.length && (<section className="mt-14"><h2 className="section-title">Related products</h2><div className="mt-5"><ProductGrid items={d.related} empty={null} /></div></section>)}
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: ldJson(offers.length ? jsonLd : { ...jsonLd, offers: undefined }) }} />
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: ldJson(breadcrumbLd([{ name: 'Home', path: '/' }, ...(p.category_slug ? [{ name: p.category_name ?? 'Products', path: `/categories/${p.category_slug.split('--')[0]}` }] : []), { name: title, path: `/p/${p.slug}` }])) }} />
    </div>
  );
}
