import { notFound } from 'next/navigation';
import { TOOLS, toolHref } from '@/lib/tools';
import { CALCULATORS } from '@/lib/calc';
import { Calculator } from '@/components/Calculator';
import { RenewalReminder } from '@/components/RenewalReminder';
import { ProductGrid } from '@/components/ProductGrid';
import { api, type SearchResult } from '@/lib/api';

export function generateStaticParams() { return TOOLS.filter((t) => toolHref(t) && !t.href).map((t) => ({ slug: t.slug })); }
export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const t = TOOLS.find((x) => x.slug === slug);
  return t ? { title: t.name, description: t.blurb } : {};
}

export default async function Tool({ params, searchParams }: { params: Promise<{ slug: string }>; searchParams: Promise<{ q?: string; max?: string }> }) {
  const { slug } = await params;
  const t = TOOLS.find((x) => x.slug === slug);
  if (!t || !toolHref(t)) notFound();
  const sp = await searchParams;
  let results: SearchResult[] = [];
  if (t.status === 'catalogue') {
    const qs = new URLSearchParams();
    if (sp.q) qs.set('q', sp.q.slice(0, 200));
    if (t.preset?.category) qs.set('category', t.preset.category);
    if (sp.max) qs.set('maxPrice', sp.max);
    results = ((await api<{ results: SearchResult[] }>(`/catalog/search?${qs}`, { revalidate: 300 }))?.results ?? []).sort((a, b) => a.price - b.price);
  }
  return (
    <div className="mx-auto max-w-5xl px-4 py-10">
      <h1 className="text-3xl">{t.name}</h1>
      <p className="mt-2 text-ink-600">{t.blurb}</p>
      <div className="mt-8">
        {CALCULATORS[slug] && <Calculator slug={slug} />}
        {slug === 'renewal-reminder' && <RenewalReminder />}
        {t.status === 'catalogue' && (
          <div className={CALCULATORS[slug] ? 'mt-10' : ''}>
            <form className="mb-6 flex flex-wrap gap-2" method="get">
              <label className="sr-only" htmlFor="tq">What are you looking for?</label>
              <input id="tq" name="q" defaultValue={sp.q} placeholder="What are you looking for?" className="input max-w-md" maxLength={200} />
              <label className="sr-only" htmlFor="tmax">Max price</label>
              <input id="tmax" name="max" defaultValue={sp.max} placeholder="Max price" type="number" min={0} className="input w-32" />
              <button className="btn-primary">Find</button>
            </form>
            <ProductGrid items={results} empty={<>No approved products match yet. Our catalogue only lists products from authorised partners, and it is still growing. Try a broader search or check back soon.</>} />
            <p className="mt-4 text-xs text-ink-500">Sorted by lowest current price. Prices come from partner feeds and show when they were last checked.</p>
          </div>
        )}
      </div>
    </div>
  );
}
