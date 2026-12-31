'use client';
import { useCallback, useEffect, useState } from 'react';

type Row = { id: string; table: 'request' | 'offer'; label: string; title: string; details: string | null; seen: string; status: 'pending' | 'shown'; quantity: string | null; country: string | null; company: string | null; ref?: string };
/** Admin → Procurement: texts buyers and suppliers want to show in public. Nothing shows before "Show". */
export function PublicListings() {
  const [rows, setRows] = useState<Row[] | null>(null); const [msg, setMsg] = useState('');
  const load = useCallback(async () => { const r = await fetch('/api/admin/listings', { credentials: 'same-origin' }).catch(() => null); if (r?.ok) setRows(await r.json() as Row[]); else setMsg('The public listings could not be loaded.'); }, []);
  useEffect(() => { void load(); }, [load]);
  async function decide(x: Row, d: 'show' | 'reject') {
    const r = await fetch(`/api/admin/listings/${x.table}/${x.id}/${d}`, { method: 'POST', credentials: 'same-origin', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ seen: x.seen }) }).catch(() => null);
    setMsg(r?.ok ? 'Done.' : `Not done: ${(await r?.json().catch(() => null))?.message ?? 'no answer from the server'}`); void load();
  }
  const waiting = rows?.filter((x) => x.status === 'pending').length ?? 0;
  return (
    <section className="card">
      <h3 className="text-base">Public listings{waiting ? <span className="ml-2 rounded-full bg-amber-100 px-2 py-0.5 text-xs text-amber-900">{waiting} waiting</span> : null}</h3>
      <p className="mt-1 text-xs text-ink-500">Requests a buyer agreed to show and offers of verified suppliers. Check that the text is real, lawful and names nobody. The company here is for you only.</p>
      {msg && <p role="status" className="mt-2">{msg}</p>}
      {rows && !rows.length && <p className="mt-3 text-ink-600">None yet.</p>}
      <ul className="mt-3 space-y-3">{rows?.map((x) => <li key={x.id} className="border-t border-ink-100 pt-3">
        <div className="flex flex-wrap justify-between gap-2"><b>{x.title}</b><span>{x.status === 'shown' ? 'on the site' : 'waiting'}</span></div>
        <p className="text-xs text-ink-600">{x.label}{x.ref ? ` ${x.ref}` : ''} · {x.company ?? 'no company given'} · {x.country ?? '-'}{x.quantity ? ` · ${x.quantity}` : ''}</p>
        {x.details && <p className="whitespace-pre-line">{x.details}</p>}
        <div className="mt-1 flex gap-2">{x.status === 'pending' && <button className="btn-ghost" onClick={() => void decide(x, 'show')}>Show</button>}<button className="btn-ghost" onClick={() => void decide(x, 'reject')}>{x.status === 'shown' ? 'Take off the site' : 'Reject'}</button></div>
      </li>)}</ul>
    </section>
  );
}
