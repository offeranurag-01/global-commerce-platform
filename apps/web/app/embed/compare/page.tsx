import { api, money } from '@/lib/api';
import { parseCompareSlugs, compareRows, type CompareProduct } from '@/lib/compare';
import { EmbedFrame } from '@/components/embed/EmbedFrame';

/** Product comparison widget: 2-4 products, lowest live price and the specifications partner feeds list (gaps never guessed). */
export default async function CompareWidget({ searchParams }: { searchParams: Promise<{ p?: string }> }) {
  const slugs = parseCompareSlugs((await searchParams).p);
  const items = (await Promise.all(slugs.map((s) => api<CompareProduct>(`/catalog/products/${s}`, { revalidate: 300 })))).filter((x): x is CompareProduct => !!x);
  const rows = compareRows(items).slice(0, 12);
  return (
    <EmbedFrame widget="compare">
      {items.length < 2 ? <p className="text-ink-600">Add two to four product links to compare (data-products="slug-a,slug-b").</p> : (
        <div className="overflow-x-auto"><table className="w-full min-w-[420px] text-left text-xs">
          <thead><tr><th className="py-1"><span className="sr-only">Attribute</span></th>{items.map((i) => <th key={i.product.slug} className="py-1 pr-2 align-top"><a href={`/p/${i.product.slug}`} className="line-clamp-3 font-semibold text-teal-700 hover:underline">{i.product.title}</a></th>)}</tr></thead>
          <tbody>
            <tr className="border-t border-line"><th className="py-1.5 pr-2 font-medium text-ink-600">Lowest price</th>{items.map((i) => <td key={i.product.slug} className="py-1.5 pr-2 tabular font-semibold">{i.offers[0] ? money(i.offers[0].price, i.offers[0].currency_code) : <span className="font-normal text-ink-500">no offer</span>}</td>)}</tr>
            {rows.map((r) => <tr key={r.key} className="border-t border-line"><th className="py-1.5 pr-2 font-medium text-ink-600">{r.key}</th>{r.values.map((v, k) => <td key={k} className={`py-1.5 pr-2 ${r.differs ? 'font-medium' : ''}`}>{v ?? <span className="text-ink-400">not listed</span>}</td>)}</tr>)}
          </tbody></table></div>
      )}
      {items.length >= 2 && <a href={`/compare?p=${items.map((i) => i.product.slug).join(',')}`} className="mt-3 inline-block text-xs font-semibold text-teal-700 underline">Full comparison on BuySense</a>}
    </EmbedFrame>
  );
}
