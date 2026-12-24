import { AFFILIATE_TERMS } from '@gacp/core';
import { EngagedView } from '@/components/EngagedView';
import { PageHero } from '@/components/ui/PageHero';
import { Icon } from '@/components/ui/Icon';
import { AffiliateJoin } from '@/components/affiliates/AffiliateJoin';
import type { AffiliateProduct } from '@/components/affiliates/AffiliateLinks';
import { api, market } from '@/lib/api';

export const metadata = { title: 'Affiliate programme: earn half of our margin', description: 'Join the BuySense affiliate programme free. Share links to items we sell ourselves and earn half of our margin, or 5% on Petite Forest Studio bonsai and terrariums.', alternates: { canonical: '/affiliates' } };
export const dynamic = 'force-dynamic';

type List = { country: string; products: AffiliateProduct[] };
export default async function AffiliatesPage() {
  const country = await market();
  let list = await api<List>(`/affiliates/products?country=${country}`, { revalidate: 900 }).catch(() => null);
  if (!list?.products.length && country !== 'US') list = await api<List>('/affiliates/products?country=US', { revalidate: 900 }).catch(() => null);
  return (
    <>
      <EngagedView step="affiliate_page_engaged" />
      <PageHero title="Earn as a BuySense affiliate" lead="Share a link to our products. When someone buys, you get half of our margin, or 5% of the price on Petite Forest Studio bonsai and terrariums. Joining is free and your link works at once." />
      <div className="container-page grid gap-8 py-10 lg:grid-cols-[minmax(0,1fr)_340px]">
        <AffiliateJoin products={list?.products ?? []} country={list?.country ?? 'US'} />
        <aside className="space-y-3 text-sm text-ink-700">
          {[['Free, no targets', 'You earn only when someone buys. We promise no earnings.'], ['30 days', 'Your link is remembered in the visitor’s browser for 30 days.'], ['Paid from real sales', 'A commission becomes due 30 days after the customer paid, if the order was not refunded. Our founder approves each payout.'], ['Only our own items', 'Products sold by other stores, such as Amazon, do not earn. We cannot share commission from those stores.'], ['Be open about it', 'Say next to your link that it is an affiliate link or an ad.']].map(([h, x]) => (
            <div key={h} className="panel flex gap-3"><Icon name="check" size={18} className="mt-0.5 text-teal-700" /><span><strong className="block text-ink-900">{h}</strong>{x}</span></div>
          ))}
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
