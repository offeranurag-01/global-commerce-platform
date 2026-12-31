'use client';
import { useMemo, useState } from 'react';
import { WIDGETS } from '@gacp/core';

/** Snippet builder on /widgets: pick a widget, fill what it needs, copy two lines of HTML, see the live preview. */
export function WidgetBuilder({ site }: { site: string }) {
  const [id, setId] = useState<string>('price');
  const [product, setProduct] = useState(''); const [products, setProducts] = useState(''); const [query, setQuery] = useState('');
  const [currency, setCurrency] = useState('USD'); const [country, setCountry] = useState('US'); const [copied, setCopied] = useState(false);
  const w = WIDGETS.find((x) => x.id === id)!;
  const slug = (s: string) => { try { const u = new URL(s); const m = u.pathname.match(/^\/p\/([a-z0-9-]{1,200})/); return m ? m[1]! : ''; } catch { return /^[a-z0-9-]{1,200}$/.test(s.trim()) ? s.trim() : ''; } };
  const attrs = useMemo(() => {
    const a: string[] = [`data-buysense-widget="${id}"`];
    if (w.needs === 'product') a.push(`data-product="${slug(product)}"`);
    if (w.needs === 'products') a.push(`data-products="${products.split(/[\s,]+/).map(slug).filter(Boolean).slice(0, 4).join(',')}"`);
    if (w.needs === 'query' || id === 'watch') a.push(`data-query="${query.replace(/["<>]/g, '').slice(0, 120)}"`);
    if (id !== 'compare' && id !== 'price' && id !== 'sourcing') a.push(`data-currency="${currency}"`, `data-country="${country}"`);
    return a;
  }, [id, w.needs, product, products, query, currency, country]);
  const code = `<div ${attrs.join(' ')}></div>\n<script async src="${site}/widget.js"></script>`;
  const preview = useMemo(() => {
    const q = new URLSearchParams();
    const get = (k: string) => attrs.find((x) => x.startsWith(`data-${k}=`))?.split('"')[1] ?? '';
    if (get('currency')) q.set('currency', get('currency')); if (get('country')) q.set('country', get('country'));
    if (id === 'price') return get('product') ? `/embed/price/${get('product')}` : null;
    if (id === 'compare') { if (get('products').split(',').filter(Boolean).length < 2) return null; q.set('p', get('products')); }
    if (id === 'recommend') { if (!get('query')) return null; q.set('q', get('query')); }
    if (id === 'watch' && get('query')) q.set('q', get('query'));
    return `/embed/${id}?${q}`;
  }, [attrs, id]);
  return (
    <div className="grid gap-8 lg:grid-cols-2">
      <div className="space-y-3">
        <label className="label" htmlFor="wb-type">Widget</label>
        <select id="wb-type" className="input" value={id} onChange={(e) => setId(e.target.value)}>{WIDGETS.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}<option value="watch">Price Watch sign-up</option></select>
        <p className="text-sm text-ink-600">{id === 'watch' ? 'Your visitors set up a BuySense Price Watch and get emailed when a matching offer appears.' : w.about}</p>
        {w.needs === 'product' && <><label className="label" htmlFor="wb-p">BuySense product link</label><input id="wb-p" className="input" value={product} onChange={(e) => setProduct(e.target.value)} placeholder={`${site}/p/…`} /></>}
        {w.needs === 'products' && <><label className="label" htmlFor="wb-ps">2 to 4 BuySense product links (one per line)</label><textarea id="wb-ps" className="input min-h-24" value={products} onChange={(e) => setProducts(e.target.value)} /></>}
        {(w.needs === 'query' || id === 'watch') && <><label className="label" htmlFor="wb-q">Topic or product</label><input id="wb-q" className="input" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="e.g. standing desk" maxLength={120} /></>}
        {id !== 'compare' && id !== 'price' && id !== 'sourcing' && <div className="grid grid-cols-2 gap-2">
          <div><label className="label" htmlFor="wb-c">Currency</label><select id="wb-c" className="input" value={currency} onChange={(e) => setCurrency(e.target.value)}>{['USD', 'INR', 'GBP', 'EUR', 'CAD', 'AUD', 'SGD', 'AED'].map((c) => <option key={c}>{c}</option>)}</select></div>
          <div><label className="label" htmlFor="wb-co">Country</label><select id="wb-co" className="input" value={country} onChange={(e) => setCountry(e.target.value)}>{['US', 'IN', 'GB', 'CA', 'AU', 'SG', 'AE', 'DE', 'FR'].map((c) => <option key={c}>{c}</option>)}</select></div>
        </div>}
        <label className="label" htmlFor="wb-code">Paste this into your page</label>
        <textarea id="wb-code" readOnly className="input min-h-28 font-mono text-xs" value={code} />
        <button type="button" className="btn-primary" onClick={async () => { try { await navigator.clipboard.writeText(code); setCopied(true); setTimeout(() => setCopied(false), 2000); } catch { /* select manually */ } }}>{copied ? 'Copied' : 'Copy code'}</button>
      </div>
      <div><p className="label">Live preview</p>
        {preview ? <iframe key={preview} src={preview} title="Widget preview" className="h-[520px] w-full rounded-xl border border-line bg-white" /> : <p className="rounded-xl bg-mist p-4 text-sm text-ink-600">Fill in the details to see the preview.</p>}
      </div>
    </div>
  );
}
