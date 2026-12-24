'use client';
import { useCallback, useEffect, useState } from 'react';

/* Admin → Procurement → Affiliates (owner 24 Dec 2026): real sign-ups, WhatsApp sales to record, commissions to approve. Nothing here moves money. */
type Json = any; // eslint-disable-line @typescript-eslint/no-explicit-any
const day = (d: string) => new Date(d).toLocaleDateString('en-IN', { timeZone: 'Asia/Kolkata', day: 'numeric', month: 'short', year: 'numeric' });
const cash = (n: number | null, c: string) => (n == null ? 'not set' : `${c} ${n.toFixed(2)}`);

export function Affiliates() {
  const [d, setD] = useState<Json>(null); const [msg, setMsg] = useState('');
  const load = useCallback(() => { void fetch('/api/admin/affiliates', { credentials: 'same-origin' }).then((r) => (r.ok ? r.json() : null)).then((x) => x && setD(x)).catch(() => {}); }, []);
  useEffect(load, [load]);
  const post = async (path: string, body: Json) => {
    const r = await fetch(`/api/admin/affiliates/${path}`, { method: 'POST', credentials: 'same-origin', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) }).catch(() => null);
    const x = await r?.json().catch(() => null);
    setMsg(r?.ok ? 'Done.' : `Not done: ${x?.message ?? 'no connection'}`); if (r?.ok) load(); return !!r?.ok;
  };
  if (!d) return <section className="card"><h3 className="text-base">Affiliates</h3><p className="mt-1 text-ink-600">Loading…</p></section>;
  const due = d.sales.filter((s: Json) => s.status === 'due').length;
  return (
    <section className="card">
      <h3 className="text-base">Affiliates{due ? <span className="ml-2 rounded-full bg-amber-100 px-2 py-0.5 text-xs text-amber-900">{due} waiting for your approval</span> : null}</h3>
      <p className="mt-1 text-xs text-ink-500">People who joined at /affiliates. They earn half of our margin on items we sell ourselves, and 5% of the item price on Petite Forest Studio items. Each commission waits 30 days after the customer paid. You pay the affiliate yourself, then press Paid.</p>
      {msg && <p role="status" className="mt-2">{msg}</p>}
      <p className="mt-3"><b>{d.counts.total}</b> joined · {d.counts.last_24h} in the last 24 hours · {d.counts.with_visits} sent at least one visitor · {d.counts.visits} visits{d.counts.suspended ? ` · ${d.counts.suspended} suspended` : ''}</p>
      {d.byDay.length > 0 && <p className="text-xs text-ink-600">Joined per day (IST): {d.byDay.map((x: Json) => `${x.day.slice(5)}: ${x.joined}`).join(' · ')}</p>}

      <form className="mt-4 flex flex-wrap items-end gap-2 border-t border-ink-100 pt-3" onSubmit={async (e) => { e.preventDefault(); const el = e.currentTarget; const f = new FormData(el); const s = (k: string) => String(f.get(k) ?? '').trim();
        if (await post('sales', { code: s('code'), item: s('item'), amount: Number(s('amount')), currency: s('currency'), reference: s('reference'), receivedOn: s('receivedOn') })) el.reset(); }}>
        <p className="w-full font-semibold">Record a paid WhatsApp order (Petite Forest Studio)</p>
        <input name="code" required className="input w-32 py-1" placeholder="Affiliate code" aria-label="Affiliate code" maxLength={8} />
        <input name="item" required className="input w-56 py-1" placeholder="Item" aria-label="Item" maxLength={300} />
        <input name="amount" required type="number" min="1" step="0.01" className="input w-36 py-1" placeholder="Item price paid" aria-label="Item price paid, without delivery" />
        <select name="currency" className="input w-24 py-1" aria-label="Currency"><option>INR</option><option>USD</option></select>
        <input name="reference" required className="input w-44 py-1" placeholder="Payment reference" aria-label="Payment reference" minLength={4} maxLength={120} />
        <input name="receivedOn" required type="date" className="input w-40 py-1" aria-label="Date the money arrived" />
        <button className="btn-ghost">Record sale</button>
        <p className="w-full text-xs text-ink-500">Only after the customer&apos;s money has arrived. Enter the item price without delivery; 5% is worked out for you.</p>
      </form>

      <h4 className="mt-4 text-sm font-semibold">Commissions</h4>
      {!d.sales.length ? <p className="text-ink-600">No sales from affiliates yet.</p> : <ul className="mt-2 space-y-3">{d.sales.map((s: Json) => (
        <li key={s.id} className="border-t border-ink-100 pt-3">
          <div className="flex flex-wrap justify-between gap-2"><b>{s.name} <span className="font-normal text-ink-500">{s.code}</span> · {s.item}</b><span>{s.status}</span></div>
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

      <details className="mt-4"><summary className="cursor-pointer font-semibold">Affiliates (up to 200, most sales first)</summary>
        <ul className="mt-2 space-y-2">{d.accounts.map((a: Json) => (
          <li key={a.id} className="flex flex-wrap items-center justify-between gap-2 border-t border-ink-100 pt-2">
            <span><b>{a.name}</b> {a.code} · {a.email} · {a.country_code ?? '-'} · {a.visits} visits · {a.sales} sales{a.channel ? ` · ${a.channel}` : ''}{a.status === 'suspended' ? ' · suspended' : ''}</span>
            <button className="btn-ghost" onClick={() => void post(`${a.id}/${a.status === 'active' ? 'suspend' : 'activate'}`, {})}>{a.status === 'active' ? 'Suspend' : 'Activate'}</button>
          </li>))}</ul></details>
    </section>
  );
}
