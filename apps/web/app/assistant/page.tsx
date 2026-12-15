import Link from 'next/link';
import { api, type SearchResult } from '@/lib/api';
import { parseQuery } from '@/lib/assistant';
import { ProductGrid } from '@/components/ProductGrid';
import { TOOLS, toolHref } from '@/lib/tools';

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
  const tool = parsed?.intent === 'build' ? TOOLS.find((t) => t.slug === 'gaming-pc-budget') : /crm|software|saas/.test(parsed?.terms ?? '') ? TOOLS.find((t) => t.slug === 'business-software-cost') : null;
  return (
    <div className="mx-auto max-w-5xl px-4 py-10">
      <h1 className="text-3xl">Shopping assistant</h1>
      <p className="mt-2 text-ink-600">Describe what you need. Answers only use products, prices and offers in our catalogue. Nothing is made up.</p>
      <form className="mt-6 flex gap-2" method="get">
        <label htmlFor="aq" className="sr-only">Your question</label>
        <input id="aq" name="q" defaultValue={q} className="input py-3 text-base" placeholder={EXAMPLES[0]} maxLength={500} />
        <button className="btn-primary">Ask</button>
      </form>
      {!q && <ul className="mt-4 flex flex-wrap gap-2 text-sm">{EXAMPLES.map((e) => <li key={e}><Link className="rounded-full bg-ink-50 px-3 py-1 hover:bg-teal-50" href={`/assistant?q=${encodeURIComponent(e)}`}>{e}</Link></li>)}</ul>}
      {parsed && (
        <div className="mt-8 space-y-6">
          <div className="card bg-ink-50 text-sm">
            <p><strong>What I understood:</strong> looking for “{parsed.terms || 'anything'}”{parsed.maxPrice ? `, up to ${parsed.currency ?? ''} ${parsed.maxPrice.toLocaleString()}` : ''}{parsed.intent !== 'search' ? ` (${parsed.intent})` : ''}.</p>
            {!parsed.maxPrice && <p className="mt-1 text-ink-600">Tip: add a budget, e.g. “under $500”, to narrow results.</p>}
            {parsed.intent === 'compare' && <p className="mt-1 text-ink-600">Open each product to compare specifications and offers side by side.</p>}
          </div>
          {ai?.answer && <div className="card text-sm"><p className="whitespace-pre-line">{ai.answer}</p><p className="mt-2 text-xs text-ink-500">Written by AI from the product details below only. Check each product page for live prices.</p></div>}
          <ProductGrid items={results} empty={<>I couldn’t find approved products that match. Our catalogue only includes products from authorised partners, so it is still growing. Try fewer words or a higher budget.</>} />
          {tool && toolHref(tool) && <p className="text-sm">Related free tool: <Link className="text-teal-700 underline" href={toolHref(tool)!}>{tool.name}</Link></p>}
        </div>
      )}
    </div>
  );
}
