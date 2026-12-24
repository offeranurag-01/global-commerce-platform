'use client';
import { useEffect, useState } from 'react';
import { AffiliateLinks, type AffiliateProduct } from './AffiliateLinks';

interface Me { name: string; code: string; status: string; visits: number; visitDays: { day: string; visits: number }[];
  sales: { item: string; sale: number; commission: number | null; currency: string; status: string; received_at: string; paid_at: string | null }[];
  totals: { currency: string; status: string; sales: number; commission: number }[] }
const LABEL: Record<string, string> = { waiting: 'In the 30-day wait', due: 'Due, waiting for approval', paid: 'Paid', void: 'Cancelled' };

/** The affiliate's private page. The key sits after "#", so it never reaches server logs or other sites. */
export function AffiliateResults() {
  const [me, setMe] = useState<Me | null>(null); const [err, setErr] = useState(''); const [list, setList] = useState<{ country: string; products: AffiliateProduct[] }>({ country: 'US', products: [] });
  useEffect(() => {
    const token = new URLSearchParams(location.hash.slice(1)).get('t') ?? '';
    void fetch('/api/affiliates/me', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ token }) })
      .then(async (r) => { const d = await r.json().catch(() => null); if (r.ok) setMe(d); else setErr(d?.message ?? 'This page is not available right now.'); }).catch(() => setErr('This page is not available right now. Please try again in a minute.'));
    void fetch('/api/affiliates/products').then((r) => (r.ok ? r.json() : null)).then((d) => d && setList(d)).catch(() => {});
  }, []);
  if (err) return <p role="alert" className="card">{err} <a href="/affiliates" className="underline">Affiliate page</a></p>;
  if (!me) return <p role="status" className="text-ink-600">Loading your results…</p>;
  const cash = (n: number, c: string) => new Intl.NumberFormat(c === 'INR' ? 'en-IN' : 'en-US', { style: 'currency', currency: c }).format(n);
  return (
    <div className="space-y-8">
      <section className="card">
        <h2 className="text-lg">{me.name}, code <span className="font-mono">{me.code}</span></h2>
        {me.status !== 'active' && <p className="mt-2 text-danger">Your code is suspended, so new sales are not credited. Write to info@buysense.online.</p>}
        <dl className="mt-3 flex flex-wrap gap-8 text-sm">
          <div><dt className="text-ink-600">Clicks on your links</dt><dd className="text-2xl font-bold">{me.visits}</dd></div>
          {me.totals.map((t) => <div key={t.currency + t.status}><dt className="text-ink-600">{LABEL[t.status]} ({t.sales} {t.sales === 1 ? 'sale' : 'sales'})</dt><dd className="text-2xl font-bold">{cash(t.commission, t.currency)}</dd></div>)}
        </dl>
        <p className="mt-4 text-sm text-ink-600">{me.visitDays.length ? <>Clicks per day, last 30 days: {me.visitDays.map((v) => `${new Date(`${v.day}T12:00:00`).toLocaleDateString(undefined, { day: 'numeric', month: 'short' })}: ${v.visits}`).join(' · ')}</> : 'No clicks in the last 30 days.'}</p>
        <p className="text-xs text-ink-600">We count one click a day per browser, and leave out known bots.</p>
        {!me.sales.length ? <p className="mt-4 text-sm text-ink-600">No sales yet. A sale shows here once the customer has paid.</p> :
          <ul className="mt-4 text-sm">{me.sales.map((s, i) => <li key={i} className="border-t border-line py-2"><strong>{s.item}</strong><span className="block text-ink-600">{new Date(s.received_at).toLocaleDateString()} · sale {cash(s.sale, s.currency)} · commission {s.commission == null ? 'being worked out' : cash(s.commission, s.currency)} · {LABEL[s.status]}{s.paid_at ? ` on ${new Date(s.paid_at).toLocaleDateString()}` : ''}</span></li>)}</ul>}
      </section>
      <AffiliateLinks code={me.code} products={list.products} country={list.country} />
    </div>
  );
}
