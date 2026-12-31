import Link from 'next/link';
import { countryName, OFFER_KINDS } from '@gacp/core';
import { api } from '@/lib/api';
import { closing, type Offer } from '@/lib/requirements';
import { PageHero } from '@/components/ui/PageHero';

export const dynamic = 'force-dynamic';
type SP = { kind?: string };
const load = (kind = '') => api<{ offers: Offer[] }>(`/offers${kind in OFFER_KINDS ? `?kind=${kind}` : ''}`, { revalidate: 300 });
export async function generateMetadata() {
  // An empty page has nothing for a search engine; it is indexed once real offers stand on it.
  return { title: 'Supplier offers: surplus stock, free capacity, distributors wanted', description: 'Offers from suppliers BuySense has verified: surplus stock, free production capacity and searches for distributors. Ask through BuySense, free.', alternates: { canonical: '/offers' }, robots: (await load())?.offers.length ? undefined : { index: false, follow: true } };
}

export default async function Offers({ searchParams }: { searchParams: Promise<SP> }) {
  const kind = (await searchParams).kind ?? ''; const r = await load(kind);
  return (
    <>
      <PageHero title="Supplier offers" lead="Surplus stock, free production capacity and distributors wanted, from suppliers we have verified. You ask through BuySense, free." />
      <div className="container-page grid gap-8 py-8 lg:grid-cols-[1fr_300px]">
        <div>
          <nav aria-label="Type of offer" className="flex flex-wrap gap-2 text-sm">{[['', 'All'], ...Object.entries(OFFER_KINDS)].map(([k, l]) => <Link key={k} href={k ? `/offers?kind=${k}` : '/offers'} aria-current={kind === k ? 'page' : undefined} className={kind === k ? 'btn-primary' : 'btn-ghost'}>{l}</Link>)}</nav>
          {!r ? <p role="alert" className="mt-5 text-ink-600">The offers can&apos;t be loaded right now. Please try again in a minute.</p>
            : !r.offers.length ? <p className="mt-5 text-ink-600">No open offers here at the moment. <Link className="link" href="/rfq/new?utm_source=site&utm_campaign=offers">Tell us what you need</Link> and we search for you.</p>
            : <ul className="mt-5 divide-y divide-line border-y border-line">{r.offers.map((o) => (
              <li key={o.id} className="py-3"><Link href={`/offers/${o.id}`} className="font-semibold text-ink-900 underline-offset-2 hover:underline">{o.title}</Link>
                <p className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-ink-600"><span className="badge bg-teal-50 text-teal-800">{OFFER_KINDS[o.kind]}</span><span>{countryName(o.country)}</span>{o.quantity && <span>· {o.quantity}</span>}<span>· until {closing(o.expiresAt)}</span></p></li>))}</ul>}
        </div>
        <aside className="space-y-4 text-sm">
          <div className="panel"><h2 className="text-base">Are you a supplier?</h2><p className="mt-1 text-ink-600">Verified suppliers add offers free in their portal.</p><Link href="/supplier?utm_source=site&utm_campaign=offers" className="btn-primary mt-3">Add an offer</Link></div>
          <div className="panel"><h2 className="text-base">Looking for buyers?</h2><Link href="/requirements" className="btn-ghost mt-3">Open buying requirements</Link></div>
        </aside>
      </div>
    </>
  );
}
