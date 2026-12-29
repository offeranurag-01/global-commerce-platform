import { AFFILIATE_TERMS } from '@gacp/core';
import { EngagedView } from '@/components/EngagedView';
import { PageHero } from '@/components/ui/PageHero';
import { Icon } from '@/components/ui/Icon';
import { BusinessBuyers } from '@/components/affiliates/BusinessBuyers';
import { AffiliateJoin } from '@/components/affiliates/AffiliateJoin';
import type { AffiliateProduct } from '@/components/affiliates/AffiliateLinks';
import { api, market } from '@/lib/api';

export const metadata = { title: 'Affiliate programme: free to join', description: 'Join the BuySense affiliate programme free. Share links to our products, from bonsai and terrariums to powders and gifts, and earn a commission on sales.', alternates: { canonical: '/affiliates' } };
export const dynamic = 'force-dynamic';

type List = { country: string; firstPlacesOpen?: boolean; products: AffiliateProduct[] };
export default async function AffiliatesPage() {
  const country = await market();
  let list = await api<List>(`/affiliates/products?country=${country}`, { revalidate: 900 }).catch(() => null);
  if (!list?.products.length && country !== 'US') list = await api<List>('/affiliates/products?country=US', { revalidate: 900 }).catch(() => null);
  // Only public fields go to the browser: what an item earns is for people who joined.
  const products = (list?.products ?? []).map(({ slug, title, price, currency }) => ({ slug, title, price, currency }));
  return (
    <>
      <EngagedView step="affiliate_page_engaged" />
      <PageHero title="Earn as a BuySense affiliate" lead="Share a link to our products. When someone buys, you earn a commission. Joining is free, your link works at once, and you see your commission details as soon as you join." />
      <div className="container-page grid gap-8 py-10 lg:grid-cols-[minmax(0,1fr)_340px]">
        <AffiliateJoin products={products} country={list?.country ?? 'US'} />
        <aside className="space-y-3 text-sm text-ink-700">
          {[...(list?.firstPlacesOpen ? [['Better terms for the first 100', 'The first 100 people to join get better terms for their first 90 days. You see them as soon as you join.']] : []), ['Free, no targets', 'You earn only when someone buys. We promise no earnings.'], ['30 days', 'Your link is remembered in the visitor’s browser for 30 days.'], ['Paid from real sales', 'A commission becomes due 30 days after the customer paid, if the order was not refunded. Our founder approves each payout.'], ['Only our own items', 'Products sold by other stores, such as Amazon, do not earn. We cannot share commission from those stores.'], ['Be open about it', 'Say next to your link that it is an affiliate link or an ad.']].map(([h, x]) => (
            <div key={h} className="panel flex gap-3"><Icon name="check" size={18} className="mt-0.5 text-teal-700" /><span><strong className="block text-ink-900">{h}</strong>{x}</span></div>
          ))}
          <BusinessBuyers />
        </aside>
        <section id="terms" className="card scroll-mt-40 lg:col-span-2">
          <h2 className="text-lg">{AFFILIATE_TERMS.title}</h2>
          <p className="text-xs text-ink-500">Version {AFFILIATE_TERMS.version}</p>
          {AFFILIATE_TERMS.sections.map((s) => (
            <div key={s.heading} className="mt-4"><h3 className="text-base">{s.heading}</h3>
              <ul className="mt-1 list-disc space-y-1 pl-5 text-sm text-ink-700">{s.body.map((b) => <li key={b}>{b}</li>)}</ul></div>
          ))}
        </section>
      </div>
    </>
  );
}
