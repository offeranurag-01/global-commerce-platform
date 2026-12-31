import Link from 'next/link';
import { countryName } from '@gacp/core';
import { api, SITE_URL } from '@/lib/api';
import { closing, KIND_BADGE, KIND_LABEL, type RequirementList } from '@/lib/requirements';
import { PageHero } from '@/components/ui/PageHero';
import { ShareBar } from '@/components/share/ShareBar';

export const dynamic = 'force-dynamic';
type SP = { kind?: string; q?: string; country?: string; category?: string; page?: string };
const pick = (sp: SP) => new URLSearchParams(Object.entries({ kind: sp.kind?.slice(0, 10), q: sp.q?.slice(0, 100), country: sp.country?.slice(0, 2), category: sp.category?.slice(0, 10), page: sp.page?.slice(0, 4) }).filter((e): e is [string, string] => !!e[1]));

export async function generateMetadata({ searchParams }: { searchParams: Promise<SP> }) {
  const sp = await searchParams;
  return { title: 'Open buying requirements: public tenders and private requests', description: 'Open public tenders and private requests for goods, services and works, with country and closing date. Search free, share with colleagues, and see what matches your business.',
    alternates: { canonical: '/requirements' }, robots: sp.kind || sp.q || sp.page || sp.category || sp.country ? { index: false, follow: true } : undefined };
}

export default async function Requirements({ searchParams }: { searchParams: Promise<SP> }) {
  const qs = pick(await searchParams); const r = await api<RequirementList>(`/requirements${qs.size ? `?${qs}` : ''}`, { revalidate: 300 });
  const go = (page: number) => { const n = new URLSearchParams(qs); n.set('page', String(page)); return `/requirements?${n}`; };
  return (
    <>
      <PageHero title="Open buying requirements" lead="What buyers are asking for now, with country and closing date. New ones are added every day, closed ones leave by themselves." />
      <div className="container-page py-8">
        <form action="/requirements" className="flex flex-wrap gap-2">
          <input name="q" defaultValue={qs.get('q') ?? ''} maxLength={100} placeholder="Product or service" aria-label="Product or service" className="input max-w-sm" />
          <select name="country" defaultValue={qs.get('country') ?? ''} aria-label="Country" className="input max-w-xs"><option value="">All countries</option>{(r?.countries ?? []).map((c) => <option key={c.code} value={c.code}>{countryName(c.code)} ({c.count})</option>)}</select>
          <select name="category" defaultValue={qs.get('category') ?? ''} aria-label="Type" className="input max-w-[11rem]"><option value="">Goods, services, works</option><option value="goods">Goods</option><option value="services">Services</option><option value="works">Works</option></select>
          <select name="kind" defaultValue={qs.get('kind') ?? ''} aria-label="Kind of buyer" className="input max-w-[11rem]"><option value="">All buyers</option><option value="tender">Public tenders</option><option value="request">Private requests</option></select>
          <button className="btn-primary">Search</button>
        </form>
        <div className="mt-5 grid gap-8 lg:grid-cols-[1fr_300px]">
          <div>
            {!r ? <p role="alert" className="text-ink-600">The list can&apos;t be loaded right now. Please try again in a minute.</p> : <>
              <p className="text-sm text-ink-600">{r.matching.toLocaleString('en')} open{qs.size ? ` of ${r.total.toLocaleString('en')}` : ''}, newest first</p>
              {!r.items.length && <p className="mt-4">Nothing open matches this search today. <Link className="link" href="/requirements">Show all</Link></p>}
              <ul className="mt-3 divide-y divide-line border-y border-line">{r.items.map((x) => (
                <li key={x.id} className="py-3">
                  <Link href={`/requirements/${x.id}`} className="font-semibold text-ink-900 underline-offset-2 hover:underline">{x.title}</Link>
                  <p className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-ink-600"><span className={KIND_BADGE[x.kind]}>{KIND_LABEL[x.kind]}</span>{x.country && <span>{countryName(x.country)}</span>}{x.category && <span>· {x.category}</span>}<span>· closes {closing(x.closesAt)}</span></p>
                </li>))}</ul>
              {r.pages > 1 && <nav aria-label="Pages" className="mt-5 flex items-center gap-3 text-sm">{r.page > 1 && <Link className="btn-ghost" href={go(r.page - 1)}>Previous</Link>}<span>Page {r.page} of {r.pages}</span>{r.page < r.pages && <Link className="btn-ghost" href={go(r.page + 1)}>Next</Link>}</nav>}
            </>}
          </div>
          <aside className="space-y-4 text-sm">
            <div className="panel"><h2 className="text-base">See only what fits you</h2><p className="mt-1 text-ink-600">Register your business free. Your portal shows the open requirements that match what you sell, and the official notice of each.</p><Link href="/supplier?utm_source=site&utm_campaign=requirements" className="btn-primary mt-3">Register free</Link></div>
            <div className="panel"><h2 className="text-base">Need to buy something?</h2><p className="mt-1 text-ink-600">Your request stays private. It shows here only if you ask for it, and never with your name or contact.</p><Link href="/rfq/new?utm_source=site&utm_campaign=requirements" className="btn-ghost mt-3">Ask for quotes</Link></div>
            <div className="panel"><h2 className="text-base">Offers from suppliers</h2><p className="mt-1 text-ink-600">Surplus stock, free capacity, distributors wanted.</p><Link href="/offers" className="btn-ghost mt-3">See offers</Link></div>
            <div className="panel"><h2 className="text-base">By email</h2><p className="mt-1 text-ink-600">A short daily selection, at most one email a day.</p><Link href="/opportunities?from=requirements" className="btn-ghost mt-3">Get the newsletter</Link></div>
            <div><h2 className="mb-2 text-base">Share this list</h2><ShareBar url={`${SITE_URL}/requirements`} text="Open buying requirements from many countries, updated daily" campaign="requirements" /></div>
          </aside>
        </div>
        <p className="mt-8 text-xs text-ink-500">Public tender: suppliers bid with the public buyer directly, and BuySense is not the buyer. Private request: a buyer asked us to show it, and quotes go through BuySense. Neither is a promise of an order. Contains public sector information licensed under the Open Government Licence v3.0, World Bank data (CC BY 4.0) and data from publishers in the Open Contracting Data Registry under their open licences. We shorten titles and leave out buyer names and contacts.</p>
      </div>
    </>
  );
}
