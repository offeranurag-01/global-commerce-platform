import Link from 'next/link';
import { redirect } from 'next/navigation';
import { cleanTitle, isBusinessNeed } from '@gacp/core';
import { api, market, money, ago, type SearchResult } from '@/lib/api';
import { parseQuery } from '@/lib/assistant';
import { TOOLS, toolHref } from '@/lib/tools';
import { FindForMeForm } from '@/components/FindForMeForm';
import { Icon } from '@/components/ui/Icon';

type StoreOffer = { store: string; price: number; shipping: number | null; currency: string; availability: string | null; action: { type: string; url: string } };

export const dynamic = 'force-dynamic';
export const metadata = { title: 'AI shopping assistant', description: 'Describe what you need in plain words and get matching products from the BuySense catalogue, with budget and use taken into account.', alternates: { canonical: '/assistant' }, robots: { index: true, follow: true } };
const EXAMPLES = ['I need a laptop under $800 for video editing', 'Find a birthday gift for my father under ₹2,000', 'Compare phone chargers', 'Office chair for a small team under $150'];
const PARTNER = ['affiliate', 'software_affiliate', 'lead_gen'];

function AskBox({ q, autoFocus = false }: { q: string; autoFocus?: boolean }) {
  return (
    <form method="get" action="/assistant" className="flex items-center gap-2 rounded-2xl border border-line bg-white p-2 shadow-lift focus-within:ring-2 focus-within:ring-teal-700/20">
      <Icon name="sparkle" size={22} className="ml-2 text-teal-600" />
      <label htmlFor="aq" className="sr-only">Your question</label>
      {/* eslint-disable-next-line jsx-a11y/no-autofocus */}
      <input id="aq" name="q" defaultValue={q} autoFocus={autoFocus} maxLength={500} autoComplete="off" className="min-w-0 flex-1 bg-transparent px-1 py-2.5 text-base focus:outline-none" placeholder={q ? 'Refine: add a budget, a brand or a use…' : 'What do you want to buy? Add your budget for better results'} />
      <button className="btn-primary h-11 rounded-xl" aria-label="Ask"><span className="hidden sm:inline">Ask</span><Icon name="arrow" size={18} /></button>
    </form>
  );
}

export default async function Assistant({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  const q = ((await searchParams).q ?? '').slice(0, 500);
  // 25 Dec 2026: "600 kg neem powder to Dubai" is a business purchase; the shop search showed cooking spoons for it.
  if (q && isBusinessNeed(q)) redirect(`/business/assistant?q=${encodeURIComponent(q)}`);
  const country = await market();
  const parsed = q ? parseQuery(q) : null;
  let results: SearchResult[] = [];
  let fromOtherMarkets = false;
  if (parsed) {
    const qs = new URLSearchParams({ q: parsed.terms, country });
    if (parsed.maxPrice) qs.set('maxPrice', String(parsed.maxPrice));
    if (parsed.intent === 'gift') qs.set('category', 'gifts-personalised');
    results = (await api<{ results: SearchResult[] }>(`/catalog/search?${qs}`, { revalidate: 0 }))?.results ?? [];
    // A gift search with nothing in the gift category: search the whole catalogue for the same words.
    if (!results.length && parsed.intent === 'gift') { qs.delete('category'); results = (await api<{ results: SearchResult[] }>(`/catalog/search?${qs}`, { revalidate: 0 }))?.results ?? []; }
    // Nothing in the visitor's market: show other markets' offers, clearly labelled.
    if (!results.length) { qs.delete('country'); results = (await api<{ results: SearchResult[] }>(`/catalog/search?${qs}`, { revalidate: 0 }))?.results ?? []; fromOtherMarkets = results.length > 0; }
    if (parsed.currency) results = results.filter((r) => r.currency_code === parsed.currency);
    if (parsed.intent === 'alternative') results.sort((a, b) => a.price - b.price);
  }
  const top = results.slice(0, 6);
  const ai = parsed && top.length
    ? await api<{ answer: string }>(`/assistant/answer?${new URLSearchParams({ q: parsed.raw, slugs: top.map((r) => r.slug).join(',') })}`, { revalidate: 3600 })
    : null;
  // Store-by-store prices for the top matches (owner 17 Dec 2026: "compares actual prices").
  const compare = parsed && top.length
    ? (await api<{ offers: Record<string, StoreOffer[]> }>(`/assistant/compare?${new URLSearchParams({ slugs: top.map((r) => r.slug).join(',') })}`, { revalidate: 0 }))?.offers ?? {}
    : {};
  const compared = top.filter((r) => (compare[r.slug]?.length ?? 0) > 0);
  // Budget view: only real numbers. Cheapest = lowest checked price; best fit = the most relevant match within budget.
  const withinBudget = parsed?.maxPrice ? results.filter((r) => r.price <= parsed.maxPrice!) : results;
  const cheapest = results.length ? results.reduce((a, b) => (b.price < a.price ? b : a)) : null;
  const bestFit = withinBudget[0] ?? null;
  const side = top.slice(0, 4);
  const tool = parsed?.intent === 'build' ? TOOLS.find((t) => t.slug === 'gaming-pc-budget') : /crm|software|saas/.test(parsed?.terms ?? '') ? TOOLS.find((t) => t.slug === 'business-software-cost') : null;
  const lowStore = (slug: string) => compare[slug]?.[0];

  if (!parsed) {
    return (
      <>
        <section className="bg-ink-900 text-white">
          <div className="container-page max-w-4xl py-14 text-center md:py-20">
            <p className="inline-flex items-center gap-2 rounded-full bg-white/10 px-3 py-1 text-xs font-medium text-teal-300 ring-1 ring-white/15"><Icon name="sparkle" size={14} />BuySense AI · free</p>
            <h1 className="mt-5 text-3xl text-white md:text-5xl">Your AI purchasing assistant</h1>
            <p className="mx-auto mt-4 max-w-2xl text-ink-200">Describe what you need and your budget. It searches approved stores, compares their real prices and explains which products fit. Nothing is made up, and you always choose and buy yourself.</p>
            <div className="mx-auto mt-8 max-w-3xl text-left text-ink-900"><AskBox q="" autoFocus /></div>
            <p className="mt-3 text-sm text-ink-200">Buying for a business? <Link href="/business/assistant" className="font-semibold text-teal-300 underline">Use the free business purchasing assistant</Link></p>
            <ul className="mt-4 flex flex-wrap justify-center gap-2">{EXAMPLES.map((e) => <li key={e}><Link className="chip-dark" href={`/assistant?q=${encodeURIComponent(e)}`}>{e}</Link></li>)}</ul>
          </div>
        </section>
        <div className="container-page max-w-5xl section">
          <ol className="grid gap-4 md:grid-cols-3">
            {[['search', 'Understand', 'Reads your need, budget and use, including everyday words for products.'], ['compare', 'Compare', 'Checks prices store by store, side by side, cheapest first.'], ['bell', 'Keep looking', 'Not listed yet? It keeps looking for 30 days and emails real matches.']].map(([i, t, x], k) => (
              <li key={t} className="card"><span className="icon-tile"><Icon name={i as 'search'} /></span><p className="mt-3 font-display font-bold">{k + 1}. {t}</p><p className="mt-1 text-sm text-ink-600">{x}</p></li>
            ))}
          </ol>
          <div id="find-it" className="mt-12 grid gap-8 md:grid-cols-[1fr_1fr]">
            <div><p className="eyebrow">Find it for me</p><h2 className="section-title mt-1">Can’t find what you need?</h2><p className="section-lead">Leave a request with your budget. Our product agent looks at approved stores and suppliers and emails you when it finds a real match. Nothing is ever bought for you.</p></div>
            <FindForMeForm />
          </div>
        </div>
      </>
    );
  }

  return (
    <div className="bg-mist">
      <div className="container-page max-w-5xl py-8 md:py-10">
        <h1 className="eyebrow flex items-center gap-1.5 font-sans"><Icon name="sparkle" size={14} />BuySense AI assistant<span className="sr-only">: results for {parsed.raw}</span></h1>

        {/* The conversation: the shopper's request, then the assistant's answer built only from real offers */}
        <div className="mt-4 flex justify-end"><p className="max-w-[85%] rounded-2xl rounded-br-md bg-ink-900 px-4 py-3 text-white">{parsed.raw}</p></div>
        <div className="mt-4 flex gap-3">
          <span className="mt-1 flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-teal-700 text-white"><Icon name="sparkle" size={18} /></span>
          <div className="min-w-0 flex-1 space-y-4">
            <div className="rounded-2xl rounded-tl-md border border-line bg-white p-4 shadow-card md:p-5">
              <p className="text-sm text-ink-600">Looking for <strong className="text-ink-900">“{parsed.terms || 'anything'}”</strong>{parsed.maxPrice ? <> up to <strong className="text-ink-900">{parsed.currency ?? ''} {parsed.maxPrice.toLocaleString()}</strong></> : null}{parsed.intent !== 'search' ? <> ({parsed.intent})</> : null} in {fromOtherMarkets ? 'all markets' : country}.</p>
              {results.length > 0 ? (
                <p className="mt-2 text-ink-800">I found <strong>{results.length === 24 ? '24+' : results.length}</strong> matching product{results.length === 1 ? '' : 's'} from approved stores{cheapest ? <>, from <strong>{money(cheapest.price, cheapest.currency_code)}</strong></> : null}.{parsed.maxPrice ? <> <strong>{withinBudget.length}</strong> fit your budget.</> : <> Add a budget, like “under $50”, to narrow them down.</>}{fromOtherMarkets ? ' None are sold in your country yet, so these are from stores elsewhere: check delivery before you buy.' : ''}</p>
              ) : (
                <p className="mt-2 text-ink-800">I couldn’t find an approved offer that matches yet, so I won’t guess or show you something unrelated. Leave a sourcing request below: our product agent looks for it at approved stores and suppliers and emails you when it finds a real match.</p>
              )}
              {ai?.answer && <div className="mt-4 rounded-xl bg-mist p-4 text-sm text-ink-800"><p className="whitespace-pre-line">{ai.answer}</p><p className="mt-2 text-xs text-ink-500">Written by AI from the product details below only. Check each product page for live prices.</p></div>}
            </div>

            {/* Recommendations */}
            {(bestFit || cheapest) && (
              <ul className="grid gap-3 sm:grid-cols-2">
                {[bestFit && { p: bestFit, tag: parsed.maxPrice ? 'Best match within budget' : 'Best match' }, cheapest && cheapest.id !== bestFit?.id && { p: cheapest, tag: 'Lowest price' }].filter(Boolean).map((x) => { const { p, tag } = x as { p: SearchResult; tag: string }; const s = lowStore(p.slug); return (
                  <li key={p.id} className="relative flex gap-4 rounded-2xl border border-line bg-white p-4 shadow-card">
                    <div className="h-24 w-24 shrink-0 overflow-hidden rounded-xl bg-mist">{p.image ? /* eslint-disable-next-line @next/next/no-img-element */ <img src={p.image} alt="" referrerPolicy="no-referrer" className="h-full w-full object-contain p-1.5 mix-blend-multiply" /> : null}</div>
                    <div className="min-w-0">
                      <span className="badge bg-teal-50 text-teal-800">{tag}</span>
                      <Link href={`/p/${p.slug}`} className="mt-1 line-clamp-2 text-sm font-semibold text-ink-900 after:absolute after:inset-0 hover:text-teal-800">{cleanTitle(p.title, 70)}</Link>
                      <p className="mt-1 font-display text-lg font-bold tabular">{money(p.price, p.currency_code)}</p>
                      <p className="text-xs text-ink-500">{s?.store ?? (PARTNER.includes(p.model) ? 'Partner store' : 'Sold by BuySense')}{p.availability === 'in_stock' ? ' · in stock' : ''}{p.delivery_info ? ` · ${p.delivery_info}` : ''}</p>
                    </div>
                  </li>); })}
              </ul>
            )}

            {/* Side-by-side comparison */}
            {side.length >= 2 && (
              <section className="relative overflow-x-auto rounded-2xl border border-line bg-white p-4 shadow-card md:p-5" aria-labelledby="side">
                <h2 id="side" className="text-lg">Side by side</h2>
                <table className="mt-3 w-full min-w-[640px] table-fixed text-sm">
                  <thead><tr><th className="w-32" scope="col"><span className="sr-only">Detail</span></th>{side.map((p) => <th key={p.id} scope="col" className="px-2 pb-3 text-left align-top font-normal"><div className="mb-2 aspect-square w-20 overflow-hidden rounded-lg bg-mist">{p.image ? /* eslint-disable-next-line @next/next/no-img-element */ <img src={p.image} alt="" referrerPolicy="no-referrer" className="h-full w-full object-contain p-1 mix-blend-multiply" /> : null}</div><Link href={`/p/${p.slug}`} className="line-clamp-3 font-semibold text-ink-900 hover:text-teal-800">{cleanTitle(p.title, 60)}</Link></th>)}</tr></thead>
                  <tbody className="[&_td]:border-t [&_td]:border-line [&_td]:px-2 [&_td]:py-2 [&_th]:border-t [&_th]:border-line [&_th]:py-2 [&_th]:text-left [&_th]:text-xs [&_th]:font-semibold [&_th]:uppercase [&_th]:tracking-wide [&_th]:text-ink-500">
                    <tr><th scope="row">Price</th>{side.map((p) => <td key={p.id} className={`font-display font-bold tabular ${p.id === cheapest?.id ? 'text-teal-800' : ''}`}>{money(p.price, p.currency_code)}</td>)}</tr>
                    {parsed.maxPrice ? <tr><th scope="row">Budget</th>{side.map((p) => <td key={p.id}>{p.price <= parsed.maxPrice! ? <span className="text-teal-800">Within budget</span> : <span className="text-ink-500">{money(p.price - parsed.maxPrice!, p.currency_code)} over</span>}</td>)}</tr> : null}
                    <tr><th scope="row">Seller</th>{side.map((p) => <td key={p.id}>{lowStore(p.slug)?.store ?? (PARTNER.includes(p.model) ? 'Partner store' : 'BuySense')}{(compare[p.slug]?.length ?? 0) > 1 ? <span className="block text-xs text-ink-500">{compare[p.slug]!.length} stores compared</span> : null}</td>)}</tr>
                    <tr><th scope="row">Delivery</th>{side.map((p) => <td key={p.id}>{p.delivery_info ?? (lowStore(p.slug)?.shipping === 0 ? 'Free delivery' : PARTNER.includes(p.model) ? 'On the store’s site' : 'Shown at checkout')}</td>)}</tr>
                    <tr><th scope="row">Stock</th>{side.map((p) => <td key={p.id}>{p.availability === 'in_stock' ? 'In stock' : 'Not confirmed'}</td>)}</tr>
                    <tr><th scope="row">Price checked</th>{side.map((p) => <td key={p.id} className="text-ink-600">{ago(p.price_observed_at)}</td>)}</tr>
                    <tr><th scope="row"><span className="sr-only">Open</span></th>{side.map((p) => <td key={p.id}><Link href={`/p/${p.slug}`} className="link">View offer</Link></td>)}</tr>
                  </tbody>
                </table>
              </section>
            )}

            {compared.length > 0 && (
              <section className="relative overflow-x-auto rounded-2xl border border-line bg-white p-4 shadow-card md:p-5" aria-labelledby="stores">
                <h2 id="stores" className="text-lg">Prices compared across stores</h2>
                <table className="table-clean mt-3 min-w-[520px]">
                  <thead><tr><th>Product</th><th>Store</th><th>Price</th><th><span className="sr-only">Go</span></th></tr></thead>
                  <tbody>
                    {compared.map((r) => compare[r.slug]!.slice(0, 3).map((o, i) => (
                      <tr key={`${r.slug}-${i}`}>
                        <td>{i === 0 ? <Link href={`/p/${r.slug}`} className="link">{cleanTitle(r.title, 60)}</Link> : null}</td>
                        <td>{o.store}{i === 0 && compare[r.slug]!.length > 1 ? <span className="badge ml-2 bg-teal-50 text-teal-800">lowest</span> : null}</td>
                        <td className="tabular">{money(o.price, o.currency)}{o.shipping ? <span className="text-ink-500"> + {money(o.shipping, o.currency)} delivery</span> : null}</td>
                        <td className="text-right"><a href={o.action.url} rel={o.action.type === 'redirect' ? 'sponsored nofollow' : undefined} className="link">{o.action.type === 'redirect' ? 'Go to store' : 'View'}</a></td>
                      </tr>
                    )))}
                  </tbody>
                </table>
                <p className="mt-2 text-xs text-ink-500">Prices are the latest checked from each store and can change. We may earn a commission; it never changes this order.</p>
              </section>
            )}

            {results.length > side.length && (
              <section aria-labelledby="more">
                <h2 id="more" className="text-lg">More matches</h2>
                <ul className="mt-3 grid grid-cols-2 gap-3 md:grid-cols-4">
                  {results.slice(side.length, side.length + 8).map((p) => (
                    <li key={p.id} className="relative rounded-xl border border-line bg-white p-3 shadow-card">
                      <div className="aspect-square overflow-hidden rounded-lg bg-mist">{p.image ? /* eslint-disable-next-line @next/next/no-img-element */ <img src={p.image} alt="" loading="lazy" referrerPolicy="no-referrer" className="h-full w-full object-contain p-2 mix-blend-multiply" /> : null}</div>
                      <Link href={`/p/${p.slug}`} className="mt-2 line-clamp-2 text-sm font-medium after:absolute after:inset-0 hover:text-teal-800">{cleanTitle(p.title, 60)}</Link>
                      <p className="mt-1 font-bold tabular">{money(p.price, p.currency_code)}</p>
                    </li>))}
                </ul>
                <Link href={`/search?q=${encodeURIComponent(parsed.terms)}`} className="link mt-3 inline-block text-sm">See all results</Link>
              </section>
            )}

            <div id="find-it" className="max-w-xl"><FindForMeForm compact={results.length > 0} initialRequest={parsed.raw} initialBudget={parsed.maxPrice} initialCurrency={parsed.currency ?? (country === 'IN' ? 'INR' : 'USD')} /></div>
            {tool && toolHref(tool) && <p className="text-sm">Related free tool: <Link className="link" href={toolHref(tool)!}>{tool.name}</Link></p>}
          </div>
        </div>

        <div className="mt-10 border-t border-line pt-6"><p className="mb-3 text-sm font-semibold text-ink-700">Ask a follow-up or start a new search</p><AskBox q="" /></div>
        <ul className="mt-3 flex flex-wrap gap-2">{EXAMPLES.slice(0, 3).map((e) => <li key={e}><Link className="chip" href={`/assistant?q=${encodeURIComponent(e)}`}>{e}</Link></li>)}</ul>
      </div>
    </div>
  );
}
