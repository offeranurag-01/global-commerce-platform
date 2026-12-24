'use client';
import { Fragment, useCallback, useEffect, useState } from 'react';

/* Admin → Affiliates (owner 24 Dec 2026): affiliates' details, clicks and payouts, WhatsApp sales to record, commissions to approve. Nothing here moves money. */
type Json = any; // eslint-disable-line @typescript-eslint/no-explicit-any
const day = (d: string) => new Date(d).toLocaleDateString('en-IN', { timeZone: 'Asia/Kolkata', day: 'numeric', month: 'short', year: 'numeric' });
const LABEL: Record<string, string> = { waiting: 'in the 30-day wait', due: 'due to pay', paid: 'paid out', void: 'cancelled' };
const cash = (n: number | null, c: string) => (n == null ? 'not set' : `${c} ${n.toFixed(2)}`);

export function Affiliates() {
  const [d, setD] = useState<Json>(null); const [msg, setMsg] = useState(''); const [q, setQ] = useState(''); const [page, setPage] = useState(1); const [open, setOpen] = useState<Json>(null);
  const load = useCallback(() => { void fetch(`/api/admin/affiliates?q=${encodeURIComponent(q)}&page=${page}`, { credentials: 'same-origin' }).then((r) => (r.ok ? r.json() : null)).then((x) => x && setD(x)).catch(() => {}); }, [q, page]);
  useEffect(load, [load]);
  const post = async (path: string, body: Json) => {
    const r = await fetch(`/api/admin/affiliates/${path}`, { method: 'POST', credentials: 'same-origin', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) }).catch(() => null);
    const x = await r?.json().catch(() => null);
    setMsg(r?.ok ? 'Done.' : `Not done: ${x?.message ?? 'no connection'}`); if (r?.ok) { load(); setOpen(null); } return !!r?.ok;
  };
  const show = async (id: string) => { if (open?.id === id) return setOpen(null); const r = await fetch(`/api/admin/affiliates/${id}`, { credentials: 'same-origin' }).catch(() => null); if (r?.ok) setOpen(await r.json()); else setMsg('Could not open this affiliate. Please try again.'); };
  if (!d) return <section className="card"><h3 className="text-base">Affiliates</h3><p className="mt-1 text-ink-600">Loading…</p></section>;
  const due = d.sales.filter((s: Json) => s.status === 'due').length;
  return (
    <section className="card text-sm">
      <h3 className="text-base">Affiliates{due ? <span className="ml-2 rounded-full bg-amber-100 px-2 py-0.5 text-xs text-amber-900">{due} waiting for your approval</span> : null}</h3>
      <p className="mt-1 text-xs text-ink-500">People who joined at /affiliates. Each commission waits 30 days after the customer paid. You pay the affiliate yourself, then press Paid.</p>
      {d.rates && <p className="mt-1 text-xs text-ink-500">What they earn (shown only to affiliates, never on public pages): {d.rates.join(' ')}</p>}
      {msg && <p role="status" className="mt-2">{msg}</p>}
      <p className="mt-3"><b>{d.counts.total}</b> joined · {d.counts.last_24h} in the last 24 hours · {d.counts.with_visits} brought at least one click · {d.counts.visits} clicks ({d.counts.visits_today} today){d.counts.suspended ? ` · ${d.counts.suspended} suspended` : ''}</p>
      <p className="text-xs text-ink-600">Commission: {d.money.length ? d.money.map((m: Json) => `${LABEL[m.status]} ${cash(m.commission, m.currency)} (${m.sales})`).join(' · ') : 'none yet'}. A click is one visit a day per browser from an affiliate link; known bots are left out.</p>
      {d.byDay.length > 0 && <p className="text-xs text-ink-600">Joined per day (IST): {d.byDay.map((x: Json) => `${x.day.slice(5)}: ${x.joined}`).join(' · ')}</p>}

      <form className="mt-4 flex flex-wrap items-end gap-2 border-t border-ink-100 pt-3" onSubmit={async (e) => { e.preventDefault(); const el = e.currentTarget; const f = new FormData(el); const s = (k: string) => String(f.get(k) ?? '').trim();
        if (await post('sales', { code: s('code'), item: s('item'), amount: Number(s('amount')), kind: s('kind'), currency: s('currency'), reference: s('reference'), receivedOn: s('receivedOn') })) el.reset(); }}>
        <p className="w-full font-semibold">Record a paid WhatsApp order</p>
        <select name="kind" className="input w-48 py-1" aria-label="Kind of item"><option value="studio">Petite Forest Studio</option><option value="jar">Powder jar</option><option value="bulk">Bulk powder</option></select>
        <input name="code" required className="input w-32 py-1" placeholder="Affiliate code" aria-label="Affiliate code" maxLength={8} />
        <input name="item" required className="input w-56 py-1" placeholder="Item" aria-label="Item" maxLength={300} />
        <input name="amount" required type="number" min="1" step="0.01" className="input w-36 py-1" placeholder="Item price paid" aria-label="Item price paid, without delivery" />
        <select name="currency" className="input w-24 py-1" aria-label="Currency"><option>INR</option><option>USD</option></select>
        <input name="reference" required className="input w-44 py-1" placeholder="Payment reference" aria-label="Payment reference" minLength={4} maxLength={120} />
        <input name="receivedOn" required type="date" className="input w-40 py-1" aria-label="Date the money arrived" />
        <button className="btn-ghost">Record sale</button>
        <p className="w-full text-xs text-ink-500">Only after the customer&apos;s money has arrived. Enter the item price without delivery or tax; the commission is worked out for you.</p>
      </form>

      <form className="mt-4 flex flex-wrap items-end gap-2 border-t border-ink-100 pt-3" onSubmit={(e) => { e.preventDefault(); const f = new FormData(e.currentTarget); void post('powder-rates', { jar: Number(f.get('jar')), bulk: Number(f.get('bulk')) }); }}>
        <p className="w-full font-semibold">Powder commission, in % of the selling price {!d.powderRates && <span className="font-normal text-danger">not set yet: powder commissions stay empty</span>}</p>
        {(['jar', 'bulk'] as const).map((k) => <label key={k} className="text-xs text-ink-600">{k === 'jar' ? 'Jars' : 'Bulk'}<input key={d.powderRates?.[k]} name={k} required type="number" min="0" max="30" step="0.01" defaultValue={d.powderRates ? +(d.powderRates[k] * 100).toFixed(2) : undefined} className="input ml-2 w-24 py-1" /></label>)}
        <button className="btn-ghost">Save rates</button>
        <p className="w-full text-xs text-ink-500">Shown only to affiliates who joined. Sales already recorded keep their amount.</p>
      </form>

      <h4 className="mt-4 text-sm font-semibold">Commissions</h4>
      {!d.sales.length ? <p className="text-ink-600">No sales from affiliates yet.</p> : <ul className="mt-2 space-y-3">{d.sales.map((s: Json) => (
        <li key={s.id} className="border-t border-ink-100 pt-3">
          <div className="flex flex-wrap justify-between gap-2"><b>{s.name} <span className="font-normal text-ink-500">{s.code}</span> · {s.item}</b><span>{LABEL[s.status]}</span></div>
          <p className="text-xs text-ink-600">{s.email} · sale {cash(s.sale, s.currency)} · commission <b>{cash(s.commission, s.currency)}</b> · customer paid {day(s.received_at)} · {s.source === 'order' ? `order ${String(s.order_id).slice(0, 8).toUpperCase()}` : `WhatsApp, ref ${s.reference}`}{s.payout_reference ? ` · you paid ${day(s.paid_at)}, ref ${s.payout_reference}` : ''}{s.note ? ` · ${s.note}` : ''}</p>
          {(s.status === 'waiting' || s.status === 'due') && <div className="mt-1 flex flex-wrap gap-2">
            {s.commission == null && <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); void post(`sales/${s.id}/amount`, { amount: Number(new FormData(e.currentTarget).get('amount')) }); }}>
              <input name="amount" required type="number" min="0" step="0.01" className="input w-32 py-1" placeholder="Commission" aria-label="Commission" /><button className="btn-ghost">Set</button></form>}
            {s.status === 'due' && s.commission > 0 && <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); void post(`sales/${s.id}/paid`, { reference: String(new FormData(e.currentTarget).get('reference')) }); }}>
              <input name="reference" required minLength={4} className="input w-48 py-1" placeholder="Your payment reference" aria-label="Your payment reference" /><button className="btn-ghost">Paid</button></form>}
            <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); void post(`sales/${s.id}/void`, { note: String(new FormData(e.currentTarget).get('note')) }); }}>
              <input name="note" required minLength={5} className="input w-48 py-1" placeholder="Why it is cancelled" aria-label="Why it is cancelled" /><button className="btn-ghost">Cancel commission</button></form>
          </div>}
        </li>))}</ul>}

      <h4 className="mt-6 text-sm font-semibold">All affiliates</h4>
      <form className="mt-2 flex flex-wrap gap-2" role="search" onSubmit={(e) => { e.preventDefault(); setPage(1); setOpen(null); setQ(String(new FormData(e.currentTarget).get('q') ?? '').trim()); }}>
        <input name="q" className="input w-64 py-1" placeholder="Name, email, code or channel" aria-label="Search affiliates" maxLength={100} /><button className="btn-ghost">Search</button></form>
      {!d.accounts.length ? <p className="mt-2 text-ink-600">{q ? 'No affiliate matches this search.' : 'Nobody has joined yet.'}</p> : <>
        <div className="relative mt-2 overflow-x-auto"><table className="w-full min-w-[820px] text-left">
          <thead><tr className="text-xs text-ink-600">{['Affiliate', 'Joined', 'Clicks', 'Last 7 days', 'Last click', 'Sales', 'Waiting', 'Due to pay', 'Paid out', ''].map((h, i) => <th key={i} className="py-1 pr-3 font-semibold">{h || <span className="sr-only">Open</span>}</th>)}</tr></thead>
          <tbody>{d.accounts.map((a: Json) => (<Fragment key={a.id}>
            <tr className="border-t border-ink-100 align-top">
              <td className="py-2 pr-3"><b>{a.name}</b>{a.status !== 'active' ? <span className="text-danger"> {a.status}</span> : null}<span className="block text-xs text-ink-600">{a.code} · {a.country_code ?? 'country not given'}</span></td>
              <td className="py-2 pr-3">{day(a.created_at)}</td><td className="tabular py-2 pr-3">{a.visits}</td><td className="tabular py-2 pr-3">{a.visits_7d}</td><td className="py-2 pr-3">{a.last_visit ? day(a.last_visit) : 'none'}</td><td className="tabular py-2 pr-3">{a.sales}</td>
              {['waiting', 'due', 'paid'].map((k) => <td key={k} className="tabular py-2 pr-3">{a.money.filter((m: Json) => m[k] > 0).map((m: Json) => cash(m[k], m.currency)).join(', ') || '0'}</td>)}
              <td className="py-2"><button className="btn-ghost" aria-expanded={open?.id === a.id} onClick={() => void show(a.id)}>{open?.id === a.id ? 'Close' : 'Details'}</button></td>
            </tr>
            {open?.id === a.id && <tr><td colSpan={10} className="space-y-2 bg-ink-50 p-3">
              <p>{open.email} · promotes on: {open.channel ?? 'not given'} · accepted terms {open.terms_version} on {day(open.terms_accepted_at)}{open.status_note ? ` · note: ${open.status_note}` : ''}</p>
              <p><b>Clicks per day (IST, last 30 days):</b> {open.visitDays.length ? open.visitDays.map((v: Json) => `${v.day.slice(5)}: ${v.visits}`).join(' · ') : 'none'}</p>
              <div><b>Sales and payouts</b>{!open.sales.length ? <p>None yet.</p> : <ul>{open.sales.map((s: Json, i: number) => <li key={i}>{day(s.received_at)} · {s.item} · sale {cash(s.sale, s.currency)} · commission {cash(s.commission, s.currency)} · {LABEL[s.status]}{s.paid_at ? ` on ${day(s.paid_at)}, ref ${s.payout_reference}` : ''}{s.note ? ` · ${s.note}` : ''}</li>)}</ul>}</div>
              {a.status === 'removed' ? <p><b>Removed.</b> Their link no longer counts or earns. Sales already recorded stay, and what is due can still be paid.</p> : <div className="flex flex-wrap gap-2">
              <button className="btn-ghost" onClick={() => void post(`${a.id}/${a.status === 'active' ? 'suspend' : 'activate'}`, {})}>{a.status === 'active' ? 'Pause (suspend) this affiliate' : 'Activate this affiliate'}</button>
              <button className="btn-ghost text-danger" onClick={() => { const note = window.prompt(`Remove ${a.name} for good? Their link stops counting and earning; recorded sales and commission stay. Why are they removed?`);
                if (note && note.trim().length >= 5) void post(`${a.id}/remove`, { note: note.trim() }); }}>Remove for good</button></div>}
            </td></tr>}
          </Fragment>))}</tbody></table></div>
        <p className="mt-2 flex flex-wrap items-center gap-2 text-xs text-ink-600">{d.matching} affiliates, page {d.page} of {Math.max(1, Math.ceil(d.matching / d.pageSize))}
          <button className="btn-ghost" disabled={page <= 1} onClick={() => setPage(page - 1)}>Previous</button><button className="btn-ghost" disabled={page * d.pageSize >= d.matching} onClick={() => setPage(page + 1)}>Next</button></p></>}
    </section>
  );
}
