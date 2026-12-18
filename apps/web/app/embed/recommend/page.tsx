import { api, money, type SearchResult } from '@/lib/api';
import { EmbedFrame } from '@/components/embed/EmbedFrame';

/**
 * Product recommendation widget: the best matches for a topic from BuySense search (relevance, then price; commission is
 * never an input). Deterministic, so a busy host site cannot run up AI costs; the "Ask our AI" link opens the assistant.
 */
export default async function RecommendWidget({ searchParams }: { searchParams: Promise<{ q?: string; country?: string; max?: string; n?: string }> }) {
  const sp = await searchParams;
  const q = (sp.q ?? '').trim().slice(0, 120);
  const country = /^[A-Z]{2}$/.test(sp.country ?? '') ? sp.country : undefined;
  const max = Number(sp.max); const n = Math.min(Math.max(Number(sp.n) || 4, 1), 8);
  const qs = new URLSearchParams({ q, sort: 'recommended', ...(country ? { country } : {}), ...(Number.isFinite(max) && max > 0 ? { maxPrice: String(max) } : {}) });
  const results = q ? ((await api<{ results: SearchResult[] }>(`/catalog/search?${qs}`, { revalidate: 900 }))?.results ?? []).slice(0, n) : [];
  return (
    <EmbedFrame widget="recommend">
      <p className="font-semibold text-ink-900">{q ? `Top picks: ${q}` : 'Product picks'}</p>
      {!q ? <p className="mt-2 text-ink-600">Set a topic with data-query="…".</p> : !results.length ? <p className="mt-2 text-ink-600">No live offers match right now.</p> : (
        <ul className="mt-2 divide-y divide-line">{results.map((r) => (
          <li key={r.id} className="flex items-center gap-3 py-2">
            {r.image ? <img src={r.image} alt="" width={48} height={48} className="h-12 w-12 shrink-0 rounded object-contain" /> : <span className="h-12 w-12 shrink-0 rounded bg-mist" />}
            <div className="min-w-0 flex-1"><a href={`/p/${r.slug}`} className="line-clamp-2 text-ink-900 hover:underline">{r.title}</a>
              <span className="text-xs font-semibold tabular text-ink-700">from {money(r.price, r.currency_code)}</span></div>
          </li>))}</ul>
      )}
      {q && <a href={`/assistant?q=${encodeURIComponent(q)}`} className="mt-2 inline-block text-xs font-semibold text-teal-700 underline">Ask BuySense AI for more</a>}
    </EmbedFrame>
  );
}
