'use client';
import { useCallback, useEffect, useState } from 'react';

/* Admin → WhatsApp (owner 29 Dec 2026): read messages people sent us and answer within 24 hours. Every reply is sent by hand. */
type Json = any; // eslint-disable-line @typescript-eslint/no-explicit-any
const when = (d: string) => new Date(d).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });
const STATUS: Record<string, string> = { sending: 'sending', sent: 'sent', delivered: 'delivered', read: 'read', failed: 'not sent', unknown: 'not known if sent' };

export function Whatsapp() {
  const [d, setD] = useState<Json>(null); const [open, setOpen] = useState<string | null>(null); const [log, setLog] = useState<Json[]>([]);
  const [text, setText] = useState(''); const [ok, setOk] = useState(false); const [msg, setMsg] = useState(''); const [busy, setBusy] = useState(false); const [rid, setRid] = useState('');
  const load = useCallback(async () => { const r = await fetch('/api/admin/whatsapp/chats', { credentials: 'same-origin' }).catch(() => null); if (r?.ok) setD(await r.json()); else setMsg('Could not load the messages. Please try again.'); }, []);
  const show = useCallback(async (c: string) => { const r = await fetch(`/api/admin/whatsapp/chats/${c}`, { credentials: 'same-origin' }).catch(() => null); if (r?.ok) setLog((await r.json()).messages); else setMsg('Could not open this chat. Please try again.'); }, []);
  useEffect(() => { void load(); }, [load]);
  const pick = (c: string) => { setOpen(c); setLog([]); setText(''); setOk(false); setMsg(''); setRid(crypto.randomUUID()); void show(c); };
  const send = async () => {
    if (!open) return; setBusy(true);
    const r = await fetch(`/api/admin/whatsapp/chats/${encodeURIComponent(open)}/reply`, { method: 'POST', credentials: 'same-origin', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ text, requestId: rid, ownerApproved: ok }) }).catch(() => null);
    const x = await r?.json().catch(() => null); setBusy(false);
    if (r?.ok) { setText(''); setOk(false); setMsg('Sent.'); setRid(crypto.randomUUID()); }
    else { setMsg(x?.message ?? 'No connection. Check below whether it was sent before trying again.'); if (r && r.status !== 409) setRid(crypto.randomUUID()); }
    void show(open); void load();
  };
  const finish = async () => {
    setBusy(true); setMsg('');
    const r = await fetch('/api/admin/whatsapp/chats/finish-linking', { method: 'POST', credentials: 'same-origin' }).catch(() => null);
    const x = await r?.json().catch(() => null); setBusy(false);
    setMsg(r?.ok ? `New messages will now arrive here. Older chats: ${x.oldChats === 'asked' ? 'asked for, they can take a few minutes' : x.oldChats}.` : x?.message ?? 'No connection. Please try again.');
  };
  const label = (c: string) => (/^\d/.test(c) ? `+${c}` : 'number hidden by WhatsApp');
  if (!d) return <section className="card"><h3 className="text-base">WhatsApp</h3><p className="mt-1 text-ink-600">{msg || 'Loading…'}</p></section>;
  const chat = d.chats.find((c: Json) => c.contact === open); const inTime = chat?.canReplyUntil && new Date(chat.canReplyUntil) > new Date();
  return (
    <section className="card text-sm">
      <h3 className="text-base">WhatsApp</h3>
      <p className="mt-1 text-xs text-ink-600">Messages people sent to our business number. We can answer for 24 hours after their last message.</p>
      {d.problem && <p className="mt-2">{d.problem}.</p>}
      {msg && <p role="status" className="mt-2">{msg}</p>}
      <button className="btn-ghost mt-2" onClick={() => { void load(); if (open) void show(open); }}>Refresh</button>
      {!d.problem && <button className="btn-ghost ml-2 mt-2" disabled={busy} onClick={() => void finish()}>Finish linking (once, right after the number is linked)</button>}
      {!d.chats.length ? <p className="mt-3 text-ink-600">No messages yet.</p> : <div className="mt-3 grid gap-4 md:grid-cols-[18rem_1fr]">
        <ul className="space-y-1">{d.chats.map((c: Json) => <li key={c.contact}><button aria-pressed={open === c.contact} onClick={() => pick(c.contact)} className={`w-full rounded-lg border p-2 text-left ${open === c.contact ? 'border-ink-900' : 'border-ink-100'}`}>
          <b>{c.name || label(c.contact)}</b>{c.waiting && <span className="ml-2 rounded-full bg-amber-100 px-2 text-xs text-amber-900">waiting</span>}<span className="block truncate text-ink-600">{c.last}</span><span className="block text-xs text-ink-600">{when(c.at)}</span></button></li>)}</ul>
        {open && <div>
          <p className="font-semibold">{chat?.name ? `${chat.name}, ` : ''}{label(open)}</p>
          <ol className="mt-2 max-h-96 space-y-2 overflow-y-auto">{log.map((m) => <li key={m.id} className={`max-w-[85%] rounded-lg p-2 ${m.direction === 'in' ? 'bg-ink-50' : 'ml-auto border border-ink-100'}`}>
            <span className="whitespace-pre-wrap break-words">{m.text}</span><span className="block text-xs text-ink-600">{when(m.at)}{m.direction === 'out' ? ` · ${m.origin === 'phone_app' ? 'from the phone' : STATUS[m.status] ?? m.status}${m.error ? ` (${m.error})` : ''}` : ''}</span></li>)}</ol>
          {inTime ? <form className="mt-3 space-y-2" onSubmit={(e) => { e.preventDefault(); void send(); }}>
            <label className="block" htmlFor="wa-reply">Reply (until {when(chat.canReplyUntil)})</label>
            <textarea id="wa-reply" className="input w-full" rows={3} maxLength={4096} value={text} onChange={(e) => setText(e.target.value)} />
            <label className="flex gap-2"><input type="checkbox" checked={ok} onChange={(e) => setOk(e.target.checked)} />The owner has approved the price, payment or promise in this reply</label>
            <button className="btn-primary" disabled={busy || !text.trim() || !!d.problem}>{busy ? 'Sending…' : 'Send reply'}</button>
          </form> : <p className="mt-3 text-ink-600">The 24 hours to answer have passed. You can answer once they write again.</p>}
        </div>}
      </div>}
    </section>
  );
}
