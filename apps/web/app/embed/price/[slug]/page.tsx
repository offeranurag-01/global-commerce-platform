import { notFound } from 'next/navigation';
import { cleanTitle, buyTiming, deliveredTotal, sortByDeliveredTotal } from '@gacp/core';
import { api, money, ago } from '@/lib/api';
import { EmbedFrame } from '@/components/embed/EmbedFrame';

interface Offer { id: string; model: string; price: number; currency_code: string; availability: string; shipping_price: number | null; country_code: string; price_observed_at: string; merchant: string | null; action: { type: string } }
interface Resp { product: { slug: string; title: string; brand: string | null }; images: { url: string; alt_text: string | null }[]; offers: Offer[] }

/** Price comparison widget: every live offer for one product, cheapest total delivered first, plus the buy-now-or-wait verdict. */
export default async function PriceWidget({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  if (!/^[a-z0-9-]{1,200}$/.test(slug)) notFound();
  const d = await api<Resp>(`/catalog/products/${slug}`, { revalidate: 300 });
  if (!d) notFound();
  const history = (await api<{ observed_at: string; price: number; currency_code: string; offer_id?: string; valid_until?: string | null }[]>(`/catalog/products/${slug}/price-history`, { revalidate: 3600 })) ?? [];
  const cost = (o: Offer) => ({ price: o.price, shipping: o.shipping_price, digital: o.model === 'digital' });
  const offers = sortByDeliveredTotal(d.offers.map((o) => ({ ...cost(o), o }))).map((x) => x.o).slice(0, 6);
  const best = d.offers[0];
  const timing = buyTiming(history.map((h) => ({ price: h.price, currency: h.currency_code, observedAt: h.observed_at, offerId: h.offer_id, validUntil: h.valid_until })), best ? { price: best.price, currency: best.currency_code } : null);
  const title = cleanTitle(d.product.title);
  return (
    <EmbedFrame widget="price">
      <div className="flex gap-3">
        {d.images[0] && <img src={d.images[0].url} alt="" width={64} height={64} className="h-16 w-16 shrink-0 rounded-lg object-contain" />}
        <div className="min-w-0"><a href={`/p/${d.product.slug}`} className="line-clamp-2 font-semibold text-ink-900 hover:underline">{title}</a>
          {timing.verdict !== 'not_enough_data' && <p className="mt-1 text-xs text-ink-600">{timing.headline}</p>}</div>
      </div>
      {offers.length ? (
        <table className="mt-3 w-full text-left text-xs">
          <thead><tr className="text-ink-500"><th className="py-1 font-medium">Store</th><th className="py-1 font-medium">Price</th><th className="py-1 font-medium">Delivered</th></tr></thead>
          <tbody>{offers.map((o) => { const t = deliveredTotal(cost(o)); return (
            <tr key={o.id} className="border-t border-line"><td className="py-1.5">{o.merchant ?? (o.action.type === 'redirect' ? 'Partner store' : 'BuySense')}<span className="block text-[10px] text-ink-500">checked {ago(o.price_observed_at)}</span></td>
              <td className="py-1.5 tabular">{money(o.price, o.currency_code)}</td><td className="py-1.5 tabular font-semibold">{t != null ? money(t, o.currency_code) : <span className="font-normal text-ink-500">on store site</span>}</td></tr>); })}</tbody>
        </table>
      ) : <p className="mt-3 text-ink-600">No live offers right now.</p>}
      <div className="mt-3 flex flex-wrap gap-2">
        <a href={`/p/${d.product.slug}`} className="btn-primary !px-3 !py-1.5 text-xs">Compare all offers</a>
        <a href={`/p/${d.product.slug}#price-alert`} className="btn-ghost !px-3 !py-1.5 text-xs">Price-drop alert</a>
      </div>
    </EmbedFrame>
  );
}
