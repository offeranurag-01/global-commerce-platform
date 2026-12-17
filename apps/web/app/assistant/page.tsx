import Link from 'next/link';
import { api, type SearchResult } from '@/lib/api';
import { parseQuery } from '@/lib/assistant';
import { ProductGrid } from '@/components/ProductGrid';
import { TOOLS, toolHref } from '@/lib/tools';
import { money } from '@/lib/api';
import { FindForMeForm } from '@/components/FindForMeForm';

type StoreOffer = { store: string; price: number; shipping: number | null; currency: string; availability: string | null; action: { type: string; url: string } };

export const metadata = { title: 'AI shopping assistant', description: 'Describe what you need in plain words and get matching products from the BuySense catalogue, with budget and use taken into account.', alternates: { canonical: '/assistant' }, robots: { index: true, follow: true } };
const EXAMPLES = ['I need a laptop under $800 for video editing', 'Find a birthday gift for my father under ₹2,000', 'Find a CRM for a company with 25 employees', 'Find a PDF template for managing my business'];

export default async function Assistant({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  const q = ((await searchParams).q ?? '').slice(0, 500);
  const parsed = q ? parseQuery(q) : null;
  let results: SearchResult[] = [];
  if (parsed) {
    const qs = new URLSearchParams({ q: parsed.terms });
    if (parsed.maxPrice) qs.set('maxPrice', String(parsed.maxPrice));
    if (parsed.intent === 'gift') qs.set('category', 'gifts-personalised');
    results = (await api<{ results: SearchResult[] }>(`/catalog/search?${qs}`, { revalidate: 0 }))?.results ?? [];
    if (parsed.currency) results = results.filter((r) => r.currency_code === parsed.currency);
    if (parsed.intent === 'alternative') results.sort((a, b) => a.price - b.price);
  }
  const ai = parsed && results.length
    ? await api<{ answer: string }>(`/assistant/answer?${new URLSearchParams({ q: parsed.raw, slugs: results.slice(0, 6).map((r) => r.slug).join(',') })}`, { revalidate: 3600 })
    : null;
  // Store-by-store prices for the top matches (owner 17 Dec 2026: "compares actual prices").
  const compare = parsed && results.length
    ? (await api<{ offers: Record<string, StoreOffer[]> }>(`/assistant/compare?${new URLSearchParams({ slugs: results.slice(0, 6).map((r) => r.slug).join(',') })}`, { revalidate: 0 }))?.offers ?? {}
    : {};
  const compared = results.slice(0, 6).filter((r) => (compare[r.slug]?.length ?? 0) > 0);
  const tool = parsed?.intent === 'build' ? TOOLS.find((t) => t.slug === 'gaming-pc-budget') : /crm|software|saas/.test(parsed?.terms ?? '') ? TOOLS.find((t) => t.slug === 'business-software-cost') : null;
  return (
    <div className="mx-auto max-w-5xl px-4 py-10">
      <h1 className="text-3xl">AI shopping agent</h1>
      <p className="mt-2 text-ink-600">Describe what you need and your budget. The agent searches every partner store in our catalogue, compares their actual prices and explains which products fit. Nothing is made up, and you always choose and buy yourself.</p>
      <ol className="mt-4 grid gap-2 text-sm sm:grid-cols-3">
        <li className="rounded-lg bg-ink-50 p-3"><strong>1. Understand.</strong> Reads your need, budget and use.</li>
        <li className="rounded-lg bg-ink-50 p-3"><strong>2. Compare.</strong> Checks prices store by store, cheapest first.</li>
        <li className="rounded-lg bg-ink-50 p-3"><strong>3. Watch.</strong> Not there yet? It keeps looking and emails you.</li>
      </ol>
      <form className="mt-6 flex gap-2" method="get">
        <label htmlFor="aq" className="sr-only">Your question</label>
        <input id="aq" name="q" defaultValue={q} className="input py-3 text-base" placeholder={EXAMPLES[0]} maxLength={500} />
        <button className="btn-primary">Ask</button>
      </form>
      {!q && <ul className="mt-4 flex flex-wrap gap-2 text-sm">{EXAMPLES.map((e) => <li key={e}><Link className="rounded-full bg-ink-50 px-3 py-1 hover:bg-teal-50" href={`/assistant?q=${encodeURIComponent(e)}`}>{e}</Link></li>)}</ul>}
      {!q && <div id="find-it" className="mt-10 max-w-xl"><FindForMeForm /></div>}
      {parsed && (
        <div className="mt-8 space-y-6">
          <div className="card bg-ink-50 text-sm">
            <p><strong>What I understood:</strong> looking for “{parsed.terms || 'anything'}”{parsed.maxPrice ? `, up to ${parsed.currency ?? ''} ${parsed.maxPrice.toLocaleString()}` : ''}{parsed.intent !== 'search' ? ` (${parsed.intent})` : ''}.</p>
            {!parsed.maxPrice && <p className="mt-1 text-ink-600">Tip: add a budget, e.g. “under $500”, to narrow results.</p>}
            {parsed.intent === 'compare' && <p className="mt-1 text-ink-600">Open each product to compare specifications and offers side by side.</p>}
          </div>
          {ai?.answer && <div className="card text-sm"><p className="whitespace-pre-line">{ai.answer}</p><p className="mt-2 text-xs text-ink-500">Written by AI from the product details below only. Check each product page for live prices.</p></div>}
          {compared.length > 0 && (
            <div className="card overflow-x-auto">
              <h2 className="text-lg">Prices compared across stores</h2>
              <table className="mt-3 w-full min-w-[520px] text-sm">
                <thead><tr className="text-left text-ink-500"><th className="py-1 pr-3 font-medium">Product</th><th className="py-1 pr-3 font-medium">Store</th><th className="py-1 pr-3 font-medium">Price</th><th className="py-1 font-medium"><span className="sr-only">Go</span></th></tr></thead>
                <tbody>
                  {compared.map((r) => compare[r.slug]!.slice(0, 3).map((o, i) => (
                    <tr key={`${r.slug}-${i}`} className={i === 0 ? 'border-t border-ink-100' : ''}>
                      <td className="py-1.5 pr-3 align-top">{i === 0 ? <Link href={`/p/${r.slug}`} className="text-teal-700 hover:underline">{r.title}</Link> : null}</td>
                      <td className="py-1.5 pr-3">{o.store}{i === 0 && compare[r.slug]!.length > 1 ? <span className="ml-2 rounded-full bg-teal-50 px-2 py-0.5 text-xs text-teal-700">lowest</span> : null}</td>
                      <td className="py-1.5 pr-3">{money(o.price, o.currency)}{o.shipping ? <span className="text-ink-500"> + {money(o.shipping, o.currency)} delivery</span> : null}</td>
                      <td className="py-1.5"><a href={o.action.url} rel={o.action.type === 'redirect' ? 'sponsored nofollow' : undefined} className="text-teal-700 underline">{o.action.type === 'redirect' ? 'Go to store' : 'View'}</a></td>
                    </tr>
                  )))}
                </tbody>
              </table>
              <p className="mt-2 text-xs text-ink-500">Prices are the latest checked from each store and can change. We may earn a commission; it never changes this order.</p>
            </div>
          )}
          <ProductGrid items={results} empty={<>I couldn’t find approved products that match yet. Leave your request below and our product agent will look for it at partner stores and suppliers, then email you when it finds a match.</>} />
          <div id="find-it" className="max-w-xl"><FindForMeForm compact={results.length > 0} initialRequest={parsed.raw} initialBudget={parsed.maxPrice} initialCurrency={parsed.currency ?? 'USD'} /></div>
          {tool && toolHref(tool) && <p className="text-sm">Related free tool: <Link className="text-teal-700 underline" href={toolHref(tool)!}>{tool.name}</Link></p>}
        </div>
      )}
    </div>
  );
}
