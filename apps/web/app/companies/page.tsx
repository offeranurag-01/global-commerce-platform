import Link from 'next/link';
import { COUNTRIES } from '@gacp/core';
import { api } from '@/lib/api';
import { PageHero } from '@/components/ui/PageHero';
import { WhatsAppButton } from '@/components/WhatsAppButton';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Business directory: verified companies on BuySense', description: 'Verified businesses from every trade and country: what they sell and buy. Register your company free and get your own page.', alternates: { canonical: '/companies' } };

type Row = { slug: string; company: string; kind: string; country_code: string; categories: string[]; buys: string[] };
const country = (c: string) => COUNTRIES.find((x) => x.code === c)?.name ?? c;

export default async function Companies({ searchParams }: { searchParams: Promise<{ q?: string; country?: string }> }) {
  const sp = await searchParams;
  const qs = new URLSearchParams({ ...(sp.q ? { q: sp.q.slice(0, 100) } : {}), ...(sp.country ? { country: sp.country.slice(0, 2) } : {}) }).toString();
  const rows = (await api<{ companies: Row[] }>(`/companies${qs ? `?${qs}` : ''}`, { revalidate: 300 }))?.companies ?? [];
  return (
    <>
      <PageHero title="Business directory" lead="Verified companies on BuySense, from every trade and country, with what they sell and what they buy. Every business that registers gets its own page, free." />
      <div className="container-page py-8">
        <form className="flex flex-wrap gap-2" action="/companies">
          <input name="q" defaultValue={sp.q ?? ''} placeholder="Product, service or company" className="input max-w-sm" aria-label="Search companies" />
          <select name="country" defaultValue={sp.country ?? ''} className="input max-w-xs" aria-label="Country"><option value="">All countries</option>{COUNTRIES.map((c) => <option key={c.code} value={c.code}>{c.name}</option>)}</select>
          <button className="btn-primary">Search</button>
        </form>
        <div className="mt-4 flex flex-wrap items-center gap-3 text-sm text-ink-600">Looking to buy or supply something? <WhatsAppButton kind="buy" label="I want to buy" /> <WhatsAppButton kind="supply" label="I want to supply" /></div>
        {rows.length ? (
          <ul className="mt-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {rows.map((r) => (
              <li key={r.slug} className="card">
                <Link href={`/companies/${r.slug}`} className="text-lg font-semibold underline-offset-2 hover:underline">{r.company}</Link>
                <p className="mt-1 text-xs text-ink-500">{r.kind.replace(/_/g, ' ')} · {country(r.country_code)}</p>
                {r.categories.length > 0 && <p className="mt-2 text-sm text-ink-700"><strong>Sells:</strong> {r.categories.slice(0, 5).join(', ')}</p>}
                {r.buys.length > 0 && <p className="mt-1 text-sm text-ink-700"><strong>Buys:</strong> {r.buys.slice(0, 5).join(', ')}</p>}
              </li>))}
          </ul>
        ) : <p className="mt-6 text-ink-600">{qs ? 'No verified company matches this search yet.' : 'The first verified companies will appear here soon.'}</p>}
        <div className="card mt-8 bg-teal-50">
          <h2 className="text-lg">Get your business listed, free</h2>
          <p className="mt-1 text-sm text-ink-700">Register your company, we verify it, and your page goes live with what you sell and buy. Buyers can request quotes from you, and you see matching buyer requests. Registration and the page are free.</p>
          <Link href="/supplier" className="btn-primary mt-3 inline-block">Register your business</Link>
        </div>
      </div>
    </>
  );
}
