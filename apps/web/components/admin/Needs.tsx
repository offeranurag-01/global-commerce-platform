'use client';
import { useCallback, useEffect, useState } from 'react';

/* Admin → Needs (owner 28 Dec 2026: "First put all agents at website"). Buyer needs with item, spec, quantity, place and date,
   each matched to suppliers in our own book by plain rules. Imports take the threads' CSV files; nothing is emailed from here. */
type Json = any; // eslint-disable-line @typescript-eslint/no-explicit-any
const FIELDS = ['item', 'spec', 'quantity', 'place', 'date'] as const;

export function Needs() {
  const [d, setD] = useState<Json>(null); const [err, setErr] = useState(''); const [msg, setMsg] = useState('');
  const [f, setF] = useState({ country: '', missing: '', state: '', matched: '' }); const [busy, setBusy] = useState(false);
  const load = useCallback(async () => {
    const q = new URLSearchParams(Object.entries(f).filter(([, v]) => v)); setErr('');
    const r = await fetch(`/api/admin/needs?${q}`, { credentials: 'same-origin' }).catch(() => null);
    if (!r?.ok) { setErr(`Could not load needs (${r?.status ?? 'offline'}).`); return; }
    setD(await r.json());
  }, [f]);
  useEffect(() => { void load(); }, [load]);

  const upload = async (kind: 'requirements' | 'suppliers', file: File | undefined) => {
    if (!file) return; setBusy(true); setMsg('');
    const r = await fetch(`/api/admin/needs/import/${kind}`, { method: 'POST', credentials: 'same-origin', headers: { 'content-type': 'text/csv' }, body: await file.text() }).catch(() => null);
    const j = r ? await r.json().catch(() => null) : null; setBusy(false);
    setMsg(r?.ok ? `${file.name}: ${j.added} added, ${j.updated} updated, ${j.skipped.length} skipped${j.skipped.length ? ` (${j.skipped.slice(0, 5).map((s: Json) => `row ${s.row}: ${s.reason}`).join('; ')})` : ''}. Matched: ${j.match.matched} of ${j.match.needs} needs (${j.match.takenOnly ?? 0} more only with a taken supplier).` : `Import failed (${r?.status ?? 'offline'}): ${j?.message ?? ''}`);
    void load();
  };
  const rematch = async () => {
    setBusy(true); const r = await fetch('/api/admin/needs/rematch', { method: 'POST', credentials: 'same-origin' }).catch(() => null); setBusy(false);
    const j = r ? await r.json().catch(() => null) : null;
    setMsg(r?.ok ? `Tenders read: ${j.tenders.upserted}, closed: ${j.tenders.closed}. Matched: ${j.match.matched} of ${j.match.needs} needs (${j.match.takenOnly ?? 0} more only with a taken supplier).` : `Rematch failed (${r?.status ?? 'offline'}).`); void load();
  };
  const [pg, setPg] = useState<Json>(null);
  const loadPages = useCallback(async () => {
    const r = await fetch('/api/admin/needs/pages', { credentials: 'same-origin' }).catch(() => null); if (r?.ok) setPg(await r.json());
  }, []);
  useEffect(() => { void loadPages(); }, [loadPages]);
  const uploadPages = async (file: File | undefined) => {
    if (!file) return; setBusy(true); setMsg('');
    const r = await fetch('/api/admin/needs/pages/import', { method: 'POST', credentials: 'same-origin', headers: { 'content-type': 'text/csv' }, body: await file.text() }).catch(() => null);
    const j = r ? await r.json().catch(() => null) : null; setBusy(false);
    setMsg(r?.ok ? `${file.name}: ${j.added} pages added, ${j.updated} updated, ${j.skipped.length} skipped${j.skipped.length ? ` (${j.skipped.slice(0, 5).map((x: Json) => `row ${x.row}: ${x.reason}`).join('; ')})` : ''}. A64 reads them on its next run.` : `Import failed (${r?.status ?? 'offline'}): ${j?.message ?? ''}`);
    void loadPages();
  };
  const s = d?.summary;
  return (
    <section className="space-y-4">
      <p className="text-sm text-ink-600">Buyer needs from the requirement list and open tenders, each with up to 3 suppliers from our own book (matched by trade, country rules and item words; no AI). Nothing is emailed from this page.</p>
      {s && <div className="flex flex-wrap gap-3 text-sm">
        {[['Open needs', s.open_or_complete], ['Complete (all 5 fields)', s.complete], ['With a free supplier', s.with_supplier], ['Only a taken supplier', s.with_taken_supplier], ['From the list', s.from_list], ['From tenders', s.from_tenders], ['From company pages', s.from_pages ?? 0], ['Suppliers in book', s.suppliers]].map(([k, v]) =>
          <div key={k} className="rounded-lg bg-ink-50 px-3 py-2"><div className="text-xs text-ink-500">{k}</div><div className="text-lg font-semibold">{v}</div></div>)}
      </div>}
      {s && <p className="text-xs text-ink-500">By country: {s.byCountry.map((c: Json) => `${c.country} ${c.n}`).join(', ') || 'none'}. By trade: {s.byTrade.slice(0, 10).map((t: Json) => `${t.trade} ${t.n}`).join('; ') || 'none'}.</p>}
      <div className="flex flex-wrap items-end gap-3 text-sm">
        <label>Requirement list CSV <input type="file" accept=".csv,text/csv" disabled={busy} onChange={(e) => upload('requirements', e.target.files?.[0])} className="block" /></label>
        <label>Supplier book CSV <input type="file" accept=".csv,text/csv" disabled={busy} onChange={(e) => upload('suppliers', e.target.files?.[0])} className="block" /></label>
        <button disabled={busy} onClick={rematch} className="rounded-full bg-ink-900 px-3 py-1 text-white disabled:opacity-50">Read tenders and match again</button>
      </div>
      <div className="rounded-lg border p-3 text-sm space-y-1">
        <div className="font-semibold">Company purchasing pages (A64, read once a week each, within robots.txt; Claude Haiku reads changed pages)</div>
        <p className="text-xs text-ink-500">A need is saved only with a sentence that is on the page. CSV columns: URL, Company, Country, Trade, Source, Thread.</p>
        <p>{pg?.byState?.length ? pg.byState.map((x: Json) => `${x.state}: ${x.n} pages, ${x.needs ?? 0} needs, ${x.read_24h} read in 24 h`).join(' · ') : 'No pages yet.'}</p>
        <label>Page list CSV <input type="file" accept=".csv,text/csv" disabled={busy} onChange={(e) => uploadPages(e.target.files?.[0])} className="block" /></label>
        {pg?.compareWaiting && <p>Quality test waiting: {pg.compareWaiting.urls.length} pages (runs on A64's next run).</p>}
        {pg?.compareResult && <p>Last quality test ({String(pg.compareResult.at).slice(0, 16)} UTC): {pg.compareResult.pages} pages, {pg.compareResult.items} needs; Haiku and Opus agree on {pg.compareResult.agreeItem} items and {pg.compareResult.agreeQuantity} quantities; only Haiku {pg.compareResult.haikuOnly}, only Opus {pg.compareResult.opusOnly}; cost USD {pg.compareResult.costUsd}.</p>}
      </div>
      {msg && <p className="text-sm" role="status">{msg}</p>}
      <div className="flex flex-wrap gap-2 text-sm">
        <input placeholder="Country (IN)" maxLength={2} value={f.country} onChange={(e) => setF({ ...f, country: e.target.value })} className="w-28 rounded border px-2 py-1" />
        <select value={f.missing} onChange={(e) => setF({ ...f, missing: e.target.value })} className="rounded border px-2 py-1"><option value="">Any gaps</option>{FIELDS.map((x) => <option key={x} value={x}>Missing {x}</option>)}</select>
        <select value={f.state} onChange={(e) => setF({ ...f, state: e.target.value })} className="rounded border px-2 py-1"><option value="">Open and complete</option><option value="complete">Complete only</option><option value="closed">Closed</option></select>
        <select value={f.matched} onChange={(e) => setF({ ...f, matched: e.target.value })} className="rounded border px-2 py-1"><option value="">With or without supplier</option><option value="yes">With a supplier</option><option value="no">No supplier yet</option></select>
      </div>
      {err && <p className="text-sm text-red-700">{err}</p>}
      <div className="overflow-x-auto"><table className="w-full text-left text-sm">
        <thead><tr className="text-xs text-ink-500"><th>Record</th><th>Country</th><th>Item</th><th>Spec</th><th>Qty</th><th>Place</th><th>Date</th><th>Missing</th><th>Thread</th><th>Suppliers (our book)</th></tr></thead>
        <tbody>{(d?.needs ?? []).map((n: Json) => <tr key={n.id} className="border-t align-top">
          <td>{n.notice_url ? <a className="text-teal-700 underline" href={n.notice_url} target="_blank" rel="noreferrer noopener nofollow">{n.record}</a> : n.record}</td>
          <td>{n.country_code ?? '—'}</td><td>{n.item}{n.evidence ? <div className="text-xs text-ink-500">“{n.evidence}”</div> : null}</td><td>{n.spec ?? '—'}</td><td>{n.quantity ?? '—'}</td><td>{n.place ?? '—'}</td><td>{n.needed_by ?? '—'}</td>
          <td>{n.missing.length ? n.missing.join(', ') : 'complete'}</td><td>{n.owner_thread ?? n.source}</td>
          <td>{n.suppliers.length ? n.suppliers.map((x: Json) => <div key={x.bookNo} className={x.takenBy ? 'text-ink-500' : ''}>{x.company} ({x.country ?? '?'}, #{x.bookNo}): {x.reason}{x.takenBy ? <strong> · taken by a team, don't email ({x.takenBy})</strong> : null}</div>) : <span className="text-ink-400">none yet</span>}</td>
        </tr>)}</tbody>
      </table></div>
      {d && !d.needs.length && <p className="text-sm text-ink-500">No needs match these filters. Upload the requirement list CSV to start.</p>}
    </section>
  );
}
