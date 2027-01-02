'use client';
import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import { ApiError, api, day, money } from './api';
import { ShareRequest, type Share } from './ShareRequest';

/** Buyer's own RFQs with BuySense's quotations (owner-approved prices, no supplier details), ranked by total cost on the server. */

type Quote = { id: string; label: string; status: string; shipsFrom: string | null; company: string | null; unitPrice: number; quantity: number; currency: string;
  shipping: number; tax: number; fees: number; leadDays: number; validUntil: string; notes: string | null };
type Comparison = { currency: string | null; bestIndex: number | null; reasons: string[]; warnings: string[]; quotes: { supplier: string; total: number | null }[] };
type Rfq = { id: string; request_text: string; quantity: number | null; max_price: number | null; currency_code: string; needed_by: string | null; active: boolean; confirmed_at: string | null;
  expires_at: string; created_at: string; quotes: Quote[]; comparison: Comparison | null };

export function BuyerRfqs() {
  const [rfqs, setRfqs] = useState<Rfq[] | null>(null); const [shares, setShares] = useState<Share[]>([]); const [signedOut, setSignedOut] = useState(false); const [err, setErr] = useState(''); const [done, setDone] = useState('');
  const load = useCallback(async () => {
    try { setRfqs(await api<Rfq[]>('account/rfqs')); setShares(await api<Share[]>('account/rfq-shares')); } catch (e) { if ((e as ApiError).status === 401) setSignedOut(true); else setErr((e as Error).message); }
  }, []);
  useEffect(() => { void load(); }, [load]);

  if (signedOut) return (
    <div className="card space-y-3"><p className="text-sm text-ink-600">Sign in with the email you used for your request to see its quotes.</p>
      <Link href="/account/login?next=/account/rfqs" className="btn-primary">Sign in</Link></div>
  );
  if (err) return <p role="alert" className="text-danger">{err}</p>;
  if (!rfqs) return <p className="text-ink-500">Loading…</p>;
  if (rfqs.length === 0) return (
    <div className="card space-y-3"><p className="text-sm text-ink-600">You have no requests for quotation yet.</p>
      <Link href="/rfq/new" className="btn-primary">Post a request</Link></div>
  );
  async function proceed(r: Rfq, q: Quote) {
    if (!confirm(`Proceed with ${q.label}? We will confirm the order and email you a PayPal payment request. Nothing is charged now.`)) return;
    try { const res = await api<{ message: string }>(`account/rfqs/${r.id}/quotes/${q.id}/proceed`, { body: {} }); setDone(res.message); void load(); }
    catch (e) { setErr((e as Error).message); }
  }
  return (
    <div className="space-y-6">
      {done && <p className="text-success">{done}</p>}
      {rfqs.map((r) => {
        const best = r.comparison?.bestIndex ?? null;
        return (
          <div key={r.id} className="card space-y-3">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <h2 className="text-lg">{r.quantity ? `${r.quantity} × ` : ''}{r.request_text}</h2>
              <p className="text-xs text-ink-500">{!r.confirmed_at ? 'Not confirmed: check your email' : r.active ? `Open until ${day(r.expires_at)}` : 'Closed'}
                {r.needed_by ? ` · needed by ${day(r.needed_by)}` : ''}{r.max_price ? ` · max ${money(r.max_price, r.currency_code)} per unit` : ''}</p>
            </div>
            {r.quotes.length === 0 ? <p className="text-sm text-ink-500">No quotation yet. We email you when ours is ready.</p> : (
              <div className="overflow-x-auto"><table className="w-full text-left text-sm">
                <thead className="text-ink-500"><tr><th className="py-1 pr-3">Quotation</th><th className="pr-3">Unit</th><th className="pr-3">Shipping + tax + fees</th>
                  <th className="pr-3">Total</th><th className="pr-3">Lead time</th><th className="pr-3">Valid to</th><th /></tr></thead>
                <tbody>{r.quotes.map((q, i) => {
                  const total = r.comparison?.quotes[i]?.total;
                  return (
                    <tr key={q.id} className={`border-t border-ink-100 ${best === i ? 'bg-teal-50' : ''}`}>
                      <td className="py-2 pr-3">{q.company ?? q.label}{q.shipsFrom ? <span className="text-ink-500"> · {q.shipsFrom}</span> : null}{best === i && <span className="ml-2 text-xs font-semibold text-teal-800">Best total</span>}
                        {q.notes && <div className="text-xs text-ink-500">{q.notes}</div>}</td>
                      <td className="pr-3">{money(q.unitPrice, q.currency)} × {q.quantity}</td>
                      <td className="pr-3">{money(q.shipping + q.tax + q.fees, q.currency)}</td>
                      <td className="pr-3 font-semibold">{total != null ? money(total, q.currency) : '—'}</td>
                      <td className="pr-3">{q.leadDays} days</td>
                      <td className="pr-3">{day(q.validUntil)}</td>
                      <td>{q.status === 'accepted' ? <span className="text-xs font-semibold">You chose this</span>
                        : r.active && <button onClick={() => proceed(r, q)} className="btn-ghost">Proceed</button>}</td>
                    </tr>
                  );
                })}</tbody>
              </table></div>
            )}
            <a className="btn-ghost inline-block text-sm" href={`/rfq/new?${new URLSearchParams({ product: r.request_text /* keeps its unit note, so 600 kg stays kg */, ...(r.quantity ? { qty: String(r.quantity) } : {}), utm_source: 'account', utm_campaign: 'repeat-request' })}`}>Ask again for the same item</a>
            {r.active && r.confirmed_at && new Date(r.expires_at) > new Date() && <ShareRequest rfq={r} share={shares.find((s) => s.request_id === r.id)} onDone={() => void load()} />}
            {r.comparison && (r.comparison.reasons.length > 0 || r.comparison.warnings.length > 0) && (
              <ul className="list-disc pl-5 text-xs text-ink-600">{[...r.comparison.reasons, ...r.comparison.warnings].map((x) => <li key={x}>{x}</li>)}</ul>
            )}
          </div>
        );
      })}
      <p className="text-xs text-ink-500">Each quotation comes from BuySense, based on offers from suppliers we have verified. "Proceed" does not place an order or charge you: we confirm the order first and then send a PayPal payment request.</p>
    </div>
  );
}
