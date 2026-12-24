'use client';
import { Fragment, useCallback, useEffect, useState, type ReactNode } from 'react';

/* Admin → Directory (owner 18 Dec 2026): every supplier, customer, business and lead across Shop, Business, AI, RFQ and API,
   with full details per record. Read-only; every figure and row comes from the database. */
type Json = any; // eslint-disable-line @typescript-eslint/no-explicit-any
async function call(path: string, init?: RequestInit): Promise<{ ok: boolean; status: number; data: Json }> {
  let res: Response;
  try { res = await fetch(`/api${path}`, { credentials: 'same-origin', headers: { 'content-type': 'application/json' }, ...init }); } catch { return { ok: false, status: 0, data: null }; }
  let data: Json = null; try { data = await res.json(); } catch { /* empty */ }
  return { ok: res.ok, status: res.status, data };
}

/** Columns shown in the table for each list; the record view shows every field. */
const COLUMNS: Record<string, string[]> = {
  customers: ['email', 'name', 'country_code', 'status', 'paid_orders', 'spent', 'last_order_at', 'requests', 'created_at'],
  newsletter: ['email', 'status', 'confirmed_at', 'created_at'],
  programmes: ['name', 'network', 'country_code', 'commission', 'status', 'discovered_by', 'created_at'],
  rfqs: ['company', 'email', 'request_text', 'quantity', 'max_price', 'currency_code', 'country_code', 'status', 'utm_source', 'utm_campaign', 'supplier_quotes', 'created_at'],
  buyer_leads: ['name', 'website', 'country_code', 'segment', 'contact_email', 'status', 'emails_sent', 'replies', 'last_contacted_at'],
  ai_requests: ['email', 'request_text', 'max_price', 'currency_code', 'source', 'status', 'matches_emailed', 'created_at'],
  suppliers: ['company', 'email', 'contact_name', 'phone', 'country_code', 'kind', 'status', 'catalogue_items', 'quotes', 'created_at'],
  supplier_leads: ['name', 'website', 'kind', 'country_code', 'contact_email', 'status', 'emails_sent', 'replies', 'registered', 'last_contacted_at'],
  companies: ['name', 'website', 'country_code', 'role', 'industry', 'source', 'status', 'contact_email', 'checked_at'],
  developers: ['email', 'name', 'prefix', 'status', 'calls_30d', 'last_used_at', 'created_at'],
  waitlist: ['division', 'feature', 'email', 'company', 'note', 'created_at'],
};
const LABEL: Record<string, string> = { country_code: 'Country', currency_code: 'Currency', contact_email: 'Email', created_at: 'Added', last_contacted_at: 'Last contacted', last_order_at: 'Last order', checked_at: 'Checked', paid_orders: 'Paid orders', emails_sent: 'Emails sent', request_text: 'Request', max_price: 'Max price', supplier_quotes: 'Quotes', matches_emailed: 'Matches sent', catalogue_items: 'Items', calls_30d: 'Calls (30d)', last_used_at: 'Last used', confirmed_at: 'Confirmed', discovered_by: 'Found by' };
const label = (k: string) => LABEL[k] ?? (k.charAt(0).toUpperCase() + k.slice(1)).replace(/_/g, ' ');

function show(k: string, v: unknown): ReactNode {
  if (v == null || v === '') return <span className="text-ink-400">—</span>;
  if (Array.isArray(v)) return v.length ? v.join(', ') : <span className="text-ink-400">—</span>;
  if (typeof v === 'boolean') return v ? 'yes' : 'no';
  if (typeof v === 'object') return <code className="text-xs">{JSON.stringify(v)}</code>;
  const s = String(v);
  if (/_at$|^needed_by$|^valid_until$|^expires_at$/.test(k) && /^\d{4}-\d{2}-\d{2}/.test(s)) return s.slice(0, 16).replace('T', ' ');
  if ((k === 'website' || k === 'url' || k === 'source_url' || k === 'catalog_feed_url') && /^https?:\/\//.test(s)) return <a className="text-teal-700 underline" href={s} target="_blank" rel="noreferrer noopener nofollow">{s.replace(/^https?:\/\/(www\.)?/, '').slice(0, 40)}</a>;
  if (/email$/.test(k) && s.includes('@')) return <a className="text-teal-700 underline" href={`mailto:${s}`}>{s}</a>;
  return s.length > 120 ? `${s.slice(0, 120)}…` : s;
}

function Table({ rows, cols, onOpen }: { rows: Json[]; cols?: string[]; onOpen?: (r: Json) => void }) {
  if (!rows?.length) return <p className="text-ink-600">None.</p>;
  const c = cols ?? Object.keys(rows[0]).filter((k) => k !== 'id');
  return (
    <div className="overflow-x-auto"><table className="w-full text-sm">
      <thead><tr className="text-left text-xs text-ink-500">{c.map((k) => <th key={k} className="whitespace-nowrap p-2">{label(k)}</th>)}</tr></thead>
      <tbody>{rows.map((r, i) => (
        <tr key={r.id ?? i} className={`border-t border-ink-100 align-top ${onOpen ? 'cursor-pointer hover:bg-ink-50' : ''}`} onClick={onOpen ? () => onOpen(r) : undefined}>
          {c.map((k) => <td key={k} className="max-w-xs p-2">{show(k, r[k])}</td>)}
        </tr>))}</tbody>
    </table></div>
  );
}

function Detail({ type, id, onClose }: { type: string; id: string; onClose: () => void }) {
  const [d, setD] = useState<Json>(null); const [err, setErr] = useState(''); const [done, setDone] = useState('');
  useEffect(() => { void call(`/admin/directory/${type}/${encodeURIComponent(id)}`).then((r) => r.ok ? setD(r.data) : setErr(`Could not open this record (HTTP ${r.status}).`)); }, [type, id]);
  return (
    <section className="card mt-4" aria-label="Record details" ref={(el) => { if (el && !d) el.scrollIntoView({ behavior: 'smooth', block: 'start' }); }}>
      <div className="flex items-center justify-between gap-2"><h3 className="text-base">{d?.label ?? 'Record'}: {d ? String(d.record.company ?? d.record.name ?? d.record.email ?? id) : '…'}</h3><button className="btn-ghost" onClick={onClose}>Close</button></div>
      {err && <p className="mt-2 text-danger">{err}</p>}
      {d?.action && <form className="mt-3 flex flex-wrap items-center gap-2 rounded border border-ink-100 p-2" onSubmit={async (e) => {
        e.preventDefault(); const reason = String(new FormData(e.currentTarget).get('reason') ?? '').trim();
        if (!window.confirm(`${d.action.label}? ${d.action.explain}`)) return;
        const r = await call(`/admin/directory/${type}/${encodeURIComponent(id)}/action`, { method: 'POST', body: JSON.stringify({ action: d.action.action, reason }) });
        setDone(r.ok ? 'Done.' : `Not done: ${r.data?.message ?? `HTTP ${r.status}`}`); }}>
        <input name="reason" required minLength={3} maxLength={300} placeholder="Reason (spam, test, not a fit...)" className="input w-64 py-1" aria-label="Reason" />
        <button className="btn-ghost text-danger">{d.action.label}</button>
        <span className="text-xs text-ink-500">{d.action.explain}</span>{done && <span className="text-xs" role="status">{done}</span>}
      </form>}
      {d && <>
        <dl className="mt-3 grid gap-x-4 gap-y-1 text-sm sm:grid-cols-[200px_1fr]">
          {Object.entries(d.record).filter(([k]) => k !== 'id').map(([k, v]) => <Fragment key={k}><dt className="text-ink-500">{label(k)}</dt><dd className="break-words">{show(k, v)}</dd></Fragment>)}
        </dl>
        {Object.entries(d.related as Record<string, Json>).map(([k, v]) => (
          <div key={k} className="mt-4"><h4 className="text-sm font-semibold">{label(k.replace(/([A-Z])/g, '_$1').toLowerCase())}</h4>
            {Array.isArray(v) ? (k === 'outreach' && v.length
              ? <ul className="mt-1 space-y-2 text-sm">{v.map((m: Json, i: number) => <li key={i} className="border-t border-ink-100 pt-2"><p className="text-xs text-ink-500">{String(m.at).slice(0, 16).replace('T', ' ')} · {m.direction === 'in' ? 'reply received' : m.step ? `follow-up ${m.step}` : 'first email'} · {m.to_email ?? ''} · {m.status}{m.campaign ? ` · ${m.campaign}` : ''}</p><p className="font-medium">{m.subject}</p>{m.body && <details><summary className="cursor-pointer text-xs text-teal-700">Show email</summary><pre className="mt-1 whitespace-pre-wrap text-xs">{m.body}</pre></details>}</li>)}</ul>
              : <Table rows={v} />) : <p className="text-ink-600">—</p>}
          </div>))}
      </>}
    </section>
  );
}

export function Directory() {
  const [sum, setSum] = useState<Json>(null); const [type, setType] = useState('suppliers');
  const [filter, setFilter] = useState<Record<string, string>>({}); const [q, setQ] = useState(''); const [page, setPage] = useState(1);
  const [list, setList] = useState<Json>(null); const [err, setErr] = useState(''); const [open, setOpen] = useState<string | null>(null);
  useEffect(() => { void call('/admin/directory/summary').then((r) => r.ok && setSum(r.data)); }, []);
  const qs = useCallback((p?: number) => { const s = new URLSearchParams(); if (q.trim()) s.set('q', q.trim()); for (const [k, v] of Object.entries(filter)) if (v) s.set(k, v); if (p) s.set('page', String(p)); return s.toString(); }, [q, filter]);
  useEffect(() => { const t = setTimeout(() => { void call(`/admin/directory/${type}?${qs(page)}`).then((r) => { if (r.ok) { setList(r.data); setErr(''); } else setErr(r.data?.message ?? `HTTP ${r.status}`); }); }, 250); return () => clearTimeout(t); }, [type, page, qs]);
  const pick = (t: string, f: Record<string, string> = {}) => { setType(t); setFilter(f); setQ(''); setPage(1); setOpen(null); };
  const meta = sum?.lists?.find((l: Json) => l.key === type);
  const pages = list ? Math.max(1, Math.ceil(list.total / list.pageSize)) : 1;
  return (
    <div className="space-y-6 text-sm">
      <p className="text-xs text-ink-500">Everyone BuySense has found or served, by division. Click a figure to see the records behind it, then a row for full details (emails sent, quotes, orders). Opening a record or exporting is logged.</p>
      {!sum ? <p>Loading…</p> : <div className="grid gap-3 lg:grid-cols-5">{sum.divisions.map((d: Json) => (
        <section key={d.code} className="card py-3"><h3 className="text-base">{d.name}</h3>
          <ul className="mt-2 space-y-1">{d.tiles.map((t: Json) => (
            <li key={t.label}><button className="flex w-full justify-between gap-2 rounded px-1 text-left hover:bg-ink-50" onClick={() => pick(t.list, t.filter ?? {})}>
              <span className="text-ink-600">{t.label}</span><b className="tabular">{t.value.toLocaleString()}</b></button></li>))}</ul>
        </section>))}</div>}
      {sum && <nav className="flex flex-wrap gap-2" aria-label="Lists">{sum.lists.map((l: Json) => (
        <button key={l.key} onClick={() => pick(l.key)} className={`rounded-full px-3 py-1 ${type === l.key ? 'bg-ink-900 text-white' : 'bg-ink-50'}`}>{l.label} <span className="text-xs opacity-70">{l.division.toUpperCase()}</span></button>))}</nav>}
      <section className="card">
        <div className="flex flex-wrap items-end gap-2">
          <h3 className="mr-auto text-base">{meta?.label ?? type}{list ? ` · ${list.total.toLocaleString()}` : ''}</h3>
          <input className="input w-56 py-1" placeholder="Search name, email, website…" value={q} onChange={(e) => { setQ(e.target.value); setPage(1); }} aria-label="Search" />
          {meta?.filters.map((f: Json) => f.name === 'country'
            ? <input key={f.name} className="input w-24 py-1" placeholder="Country" maxLength={2} value={filter.country ?? ''} aria-label="Country code" onChange={(e) => { const v = e.target.value.toUpperCase(); setFilter({ ...filter, country: /^[A-Z]{2}$/.test(v) ? v : '' }); setPage(1); }} />
            : <select key={f.name} className="input w-auto py-1" aria-label={f.name} value={filter[f.name] ?? ''} onChange={(e) => { setFilter({ ...filter, [f.name]: e.target.value }); setPage(1); }}>
                <option value="">All {f.name === 'status' ? 'statuses' : `${f.name}s`}</option>{(f.options ?? []).map((o: string) => <option key={o} value={o}>{o.replace(/_/g, ' ')}</option>)}</select>)}
          <a className="btn-ghost py-1" href={`/api/admin/directory/${type}/export.csv?${qs()}`}>Export CSV</a>
        </div>
        {meta && <p className="mt-1 text-xs text-ink-500">{meta.description}</p>}
        {err && <p className="mt-2 text-danger">{err}</p>}
        <div className="mt-3">{list ? <Table rows={list.rows} cols={COLUMNS[type]} onOpen={(r) => setOpen(r.id)} /> : <p>Loading…</p>}</div>
        {list && pages > 1 && <div className="mt-3 flex items-center gap-2"><button className="btn-ghost" disabled={page <= 1} onClick={() => setPage(page - 1)}>Previous</button><span>Page {page} of {pages.toLocaleString()}</span><button className="btn-ghost" disabled={page >= pages} onClick={() => setPage(page + 1)}>Next</button></div>}
      </section>
      {open && <Detail type={type} id={open} onClose={() => setOpen(null)} />}
    </div>
  );
}
