'use client';
import { useCallback, useEffect, useState } from 'react';
import { OFFER_KINDS, type OfferKind } from '@gacp/core';
import { api, day } from './api';
import { ShareBar } from '../share/ShareBar';

type Mine = { id: string; kind: OfferKind; title: string; quantity: string | null; status: string; expires_at: string; expired: boolean };
const STATE: Record<string, string> = { pending: 'we are checking it', shown: 'on the public page', rejected: 'not shown: please write it again without names or contacts' };
/** Verified suppliers announce surplus stock, free capacity or a search for distributors. */
export function MyOffers({ canAdd }: { canAdd: boolean }) {
  const [rows, setRows] = useState<Mine[]>([]); const [err, setErr] = useState(''); const [busy, setBusy] = useState(false);
  const load = useCallback(() => { api<Mine[]>('supplier/offers').then(setRows).catch((e) => setErr((e as Error).message)); }, []);
  useEffect(load, [load]);
  async function add(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault(); const el = e.currentTarget; const f = new FormData(el); const s = (k: string) => String(f.get(k) ?? ''); setBusy(true); setErr('');
    try { await api('supplier/offers', { body: { kind: s('kind'), title: s('title'), details: s('details'), quantity: s('quantity'), days: Number(s('days')) } }); el.reset(); load(); } catch (e2) { setErr((e2 as Error).message); } finally { setBusy(false); }
  }
  return (
    <div className="card space-y-3 text-sm">
      <h2 className="text-lg">Your offers</h2>
      <p className="text-ink-600">Surplus stock, free capacity or distributors wanted. We check the text, then it shows at <a className="underline" href="/offers">/offers</a> with your country, without your name. Buyers ask through BuySense.</p>
      {rows.length > 0 && <ul className="divide-y divide-line">{rows.map((o) => <li key={o.id} className="space-y-2 py-2"><p><strong>{o.title}</strong> · {OFFER_KINDS[o.kind]} · {o.expired ? 'ended' : `${STATE[o.status]}, until ${day(o.expires_at)}`}</p>
        {o.status === 'shown' && !o.expired && <ShareBar url={`${window.location.origin}/offers/${o.id}`} text={`${OFFER_KINDS[o.kind]}: ${o.title}`} campaign="offers" />}
        <button type="button" className="btn-ghost" onClick={() => api(`supplier/offers/${o.id}/remove`, { body: {} }).then(load).catch((e) => setErr((e as Error).message))}>Remove</button></li>)}</ul>}
      {!canAdd ? <p>Accept the supplier terms above to add an offer.</p> : <form onSubmit={(e) => void add(e)} className="grid gap-3 sm:grid-cols-2">
        <label>Type<select name="kind" className="input mt-1">{Object.entries(OFFER_KINDS).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></label>
        <label>Show it for<select name="days" className="input mt-1"><option value="30">30 days</option><option value="60">60 days</option><option value="90">90 days</option></select></label>
        <label className="sm:col-span-2">Title<input name="title" required minLength={5} maxLength={140} className="input mt-1" placeholder="For example: cotton canvas, 300 gsm, end of season" /></label>
        <label className="sm:col-span-2">Details<textarea name="details" required minLength={20} maxLength={1000} rows={3} className="input mt-1" placeholder="Grade, condition, packing, where it is, countries you want" /></label>
        <label>Quantity (optional)<input name="quantity" maxLength={80} className="input mt-1" placeholder="2,500 m" /></label>
        <div className="flex items-end"><button className="btn-primary" disabled={busy}>{busy ? 'Sending…' : 'Send for checking'}</button></div>
      </form>}
      {err && <p role="alert" className="text-danger">{err}</p>}
    </div>
  );
}
