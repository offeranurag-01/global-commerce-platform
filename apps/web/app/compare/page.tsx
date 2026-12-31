import Link from 'next/link';
import { api, money, ago, SITE_URL, type SearchResult } from '@/lib/api';
import { ShareBar } from '@/components/share/ShareBar';
import { parseCompareSlugs, compareRows, type CompareProduct } from '@/lib/compare';

export const metadata = { title: 'Product comparison', description: 'Compare up to four products side by side on their listed specifications and current offers.', robots: { index: false, follow: true } };

export default async function Compare({ searchParams }: { searchParams: Promise<{ p?: string; q?: string }> }) {
  const sp = await searchParams;
  const slugs = parseCompareSlugs(sp.p);
  const loaded = await Promise.all(slugs.map((s) => api<CompareProduct>(`/catalog/products/${s}`, { revalidate: 300 })));
  const items = loaded.filter((x): x is CompareProduct => !!x);
  const rows = compareRows(items);
  const current = items.map((i) => i.product.slug);
  const href = (list: string[]) => (list.length ? `/compare?p=${list.join(',')}` : '/compare');
  let results: SearchResult[] = [];
  if (sp.q && current.length < 4) results = (await api<{ results: SearchResult[] }>(`/catalog/search?q=${encodeURIComponent(sp.q.slice(0, 200))}`, { revalidate: 300 }))?.results ?? [];
  return (
    <div className="mx-auto max-w-7xl px-4 py-10">
      <h1 className="text-3xl">Product comparison</h1>
      <p className="mt-2 text-ink-600">Put up to four products side by side. Specs come from partner feeds; prices show when they were last checked.</p>
      {current.length < 4 && (
        <form className="mt-6 flex flex-wrap gap-2" method="get">
          {current.length > 0 && <input type="hidden" name="p" value={current.join(',')} />}
          <label className="sr-only" htmlFor="cq">Find a product to add</label>
          <input id="cq" name="q" defaultValue={sp.q} placeholder="Find a product to add" className="input max-w-md" maxLength={200} />
          <button className="btn-primary">Search</button>
        </form>
      )}
      {sp.q && current.length < 4 && (
        <ul className="mt-4 divide-y divide-ink-100 rounded-xl border border-ink-100">
          {!results.length && <li className="p-3 text-sm text-ink-500">No approved products match yet. The catalogue only lists products from authorised partners.</li>}
          {results.filter((r) => !current.includes(r.slug)).slice(0, 10).map((r) => (
            <li key={r.id} className="flex items-center justify-between gap-4 p-3 text-sm">
              <span>{r.title} <span className="text-ink-500">· from {money(r.price, r.currency_code)}</span></span>
              <Link className="btn-ghost" href={href([...current, r.slug])}>Add</Link>
            </li>
          ))}
        </ul>
      )}
      {!items.length ? (
        <p className="mt-10 text-ink-500">Nothing to compare yet. Search above, or use “Compare” on any product page.</p>
      ) : (
        <div className="mt-10 overflow-x-auto">
          <table className="w-full min-w-[640px] text-sm">
            <thead>
              <tr className="border-b border-ink-200 text-left">
                <th className="w-48 py-2 pr-4" scope="col"><span className="sr-only">Attribute</span></th>
                {items.map((i) => (
                  <th key={i.product.slug} scope="col" className="py-2 pr-4 align-top">
                    <Link href={`/p/${i.product.slug}`} className="font-semibold text-teal-700 hover:underline">{i.product.title}</Link>
                    <div><Link href={href(current.filter((s) => s !== i.product.slug))} className="text-xs text-ink-500 hover:underline">Remove</Link></div>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              <tr className="border-b border-ink-100">
                <th scope="row" className="py-2 pr-4 text-left font-medium text-ink-600">Best current price</th>
                {items.map((i) => { const o = i.offers[0]; return <td key={i.product.slug} className="py-2 pr-4 tabular">{o ? <>{money(o.price, o.currency_code)} <span className="text-xs text-ink-500">({o.merchant ?? 'seller'}, checked {ago(o.price_observed_at)})</span></> : <span className="text-ink-500">No current offer</span>}</td>; })}
              </tr>
              {rows.map((r) => (
                <tr key={r.key} className="border-b border-ink-100">
                  <th scope="row" className="py-2 pr-4 text-left font-medium text-ink-600">{r.key}</th>
                  {r.values.map((v, idx) => <td key={idx} className={`py-2 pr-4 tabular ${r.differs ? 'font-medium' : ''}`}>{v ?? <span className="text-ink-400">not listed</span>}</td>)}
                </tr>
              ))}
            </tbody>
          </table>
          {items.length > 1 && <div className="mt-5"><h2 className="mb-2 text-base">Share this comparison</h2><ShareBar url={`${SITE_URL}${href(current)}`} text={`Compared side by side: ${items.map((i) => i.product.title).join(' | ')}`.slice(0, 300)} campaign="comparison" /></div>}
          <p className="mt-4 text-xs text-ink-500">Bold rows differ between products. “Not listed” means the partner feed did not provide that spec; we never fill gaps with guesses.</p>
        </div>
      )}
    </div>
  );
}
