'use client';
import { useCallback, useEffect, useState } from 'react';

/* Admin → WhatsApp (owner 29 Dec 2026): read messages people sent us, answer within 24 hours, and write first with an approved text. Every message is sent by hand. */
type Json = any; // eslint-disable-line @typescript-eslint/no-explicit-any
const when = (d: string) => new Date(d).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });
const STATUS: Record<string, string> = { sending: 'sending', sent: 'sent', delivered: 'delivered', read: 'read', failed: 'not sent', unknown: 'not known if sent' };

export function Whatsapp() {
  const [d, setD] = useState<Json>(null); const [open, setOpen] = useState<string | null>(null); const [log, setLog] = useState<Json[]>([]);
  const [text, setText] = useState(''); const [ok, setOk] = useState(false); const [msg, setMsg] = useState(''); const [busy, setBusy] = useState(false); const [rid, setRid] = useState(''); const [tab, setTab] = useState<'ours' | 'new' | 'other'>('ours');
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
  const file = async (body: Json) => {
    if (!open) return; setBusy(true);
    const r = await fetch(`/api/admin/whatsapp/chats/${encodeURIComponent(open)}/sort`, { method: 'POST', credentials: 'same-origin', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) }).catch(() => null);
    const x = await r?.json().catch(() => null); setBusy(false); setMsg(r?.ok ? 'Saved.' : x?.message ?? 'No connection. Please try again.'); void load();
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
  const group = (c: Json) => (!c.enquiry ? 'new' : c.enquiry.kind === 'other' ? 'other' : 'ours'); const TABS = { ours: 'BuySense enquiries', new: 'Not sorted', other: 'Not ours' } as const;
  const shown = d.chats.filter((c: Json) => group(c) === tab); const e = chat?.enquiry; const due = (x: Json) => x?.status === 'open' && x.followUpAt && new Date(x.followUpAt) < new Date();
  return (
    <section className="card text-sm">
      <h3 className="text-base">WhatsApp</h3>
      <p className="mt-1 text-xs text-ink-600">Messages people sent to our business number. We can answer for 24 hours after their last message. After that, or to write first, use one of the approved texts.</p>
      {d.problem && <p className="mt-2">{d.problem}.</p>}
      {!d.problem && <p className="mt-1 text-xs text-ink-600">Email about a new message: {d.lastAlert ? `last one ${when(d.lastAlert.at)}, ${d.lastAlert.status === 'sent' ? 'sent' : `not sent (${d.lastAlert.error ?? d.lastAlert.status})`}` : 'none tried yet'}.</p>}
      {msg && <p role="status" className="mt-2">{msg}</p>}
      <button className="btn-ghost mt-2" onClick={() => { void load(); if (open) void show(open); }}>Refresh</button>
      {!d.problem && <button className="btn-ghost ml-2 mt-2" disabled={busy} onClick={() => void finish()}>Finish linking (once, right after the number is linked)</button>}
      {!d.problem && <First templates={d.templates} phone={open && /^\d/.test(open) ? open : ''} key={open ?? ''} done={() => { void load(); if (open) void show(open); }} />}
      {!d.chats.length ? <p className="mt-3 text-ink-600">No messages yet.</p> : <>
      <div className="mt-3 flex flex-wrap gap-2" role="group" aria-label="Which chats">{(Object.keys(TABS) as (keyof typeof TABS)[]).map((k) => <button key={k} aria-pressed={tab === k} onClick={() => { setTab(k); setOpen(null); }} className={`rounded-full border px-3 py-1 ${tab === k ? 'border-ink-900 font-semibold' : 'border-ink-100'}`}>{TABS[k]} ({d.chats.filter((c: Json) => group(c) === k).length})</button>)}</div>
      {!shown.length && <p className="mt-3 text-ink-600">None here.</p>}
      <div className="mt-3 grid grid-cols-1 gap-4 md:grid-cols-[18rem_minmax(0,1fr)]">
        <ul className="space-y-1">{shown.map((c: Json) => <li key={c.contact}><button aria-pressed={open === c.contact} onClick={() => pick(c.contact)} className={`w-full rounded-lg border p-2 text-left ${open === c.contact ? 'border-ink-900' : 'border-ink-100'}`}>
          <b>{c.name || label(c.contact)}</b>{c.waiting && <span className="ml-2 rounded-full bg-amber-100 px-2 text-xs text-amber-900">waiting</span>}{due(c.enquiry) && <span className="ml-2 rounded-full bg-red-100 px-2 text-xs text-red-900">follow-up due</span>}{c.enquiry && group(c) === 'ours' && <span className="block text-xs text-ink-600">{c.enquiry.kind === 'buyer' ? 'Buyer' : 'Supplier'}{c.enquiry.status === 'closed' ? ', closed' : ''}, {c.enquiry.assignedTo}</span>}<span className="block truncate text-ink-600">{c.last}</span><span className="block text-xs text-ink-600">{when(c.at)}</span></button></li>)}</ul>
        {open && <div>
          <p className="font-semibold">{chat?.name ? `${chat.name}, ` : ''}{label(open)}</p>
          <Sorted key={`${open}${e?.kind}${e?.status}${e?.assignedTo}${e?.followUpAt}`} e={e} busy={busy} save={file} draft={inTime && !d.problem ? (t) => setText(t) : null} />
          <ol className="mt-2 max-h-96 space-y-2 overflow-y-auto">{log.map((m) => <li key={m.id} className={`max-w-[85%] rounded-lg p-2 ${m.direction === 'in' ? 'bg-ink-50' : 'ml-auto border border-ink-100'}`}>
            <span className="whitespace-pre-wrap break-words">{m.text}</span><span className="block text-xs text-ink-600">{when(m.at)}{m.direction === 'out' ? ` · ${m.origin === 'phone_app' ? 'from the phone' : STATUS[m.status] ?? m.status}${m.error ? ` (${m.error})` : ''}` : ''}</span></li>)}</ol>
          {inTime ? <form className="mt-3 space-y-2" onSubmit={(e) => { e.preventDefault(); void send(); }}>
            <label className="block" htmlFor="wa-reply">Reply (until {when(chat.canReplyUntil)})</label>
            <textarea id="wa-reply" className="input w-full" rows={3} maxLength={4096} value={text} onChange={(e) => setText(e.target.value)} />
            <label className="flex gap-2"><input type="checkbox" checked={ok} onChange={(e) => setOk(e.target.checked)} />The owner has approved the price, payment or promise in this reply</label>
            <button className="btn-primary" disabled={busy || !text.trim() || !!d.problem}>{busy ? 'Sending…' : 'Send reply'}</button>
          </form> : <p className="mt-3 text-ink-600">The 24 hours to answer have passed. You can answer once they write again, or use an approved text above.</p>}
        </div>}
      </div></>}
    </section>
  );
}

/** Who this person is to us, who follows up and when, and which details are missing. Saving here sends nothing. */
function Sorted({ e, busy, save, draft }: { e: Json; busy: boolean; save: (b: Json) => Promise<void>; draft: ((t: string) => void) | null }) {
  const local = (x: string | null) => (x ? new Date(+new Date(x) - new Date(x).getTimezoneOffset() * 60000).toISOString().slice(0, 16) : '');
  const [kind, setKind] = useState(e?.kind ?? ''); const [team, setTeam] = useState(e?.assignedTo ?? ''); const [at, setAt] = useState(local(e?.followUpAt ?? null));
  const go = (status: string) => void save({ kind, status, ...(team.trim() ? { assignedTo: team } : {}), ...(at ? { followUpAt: new Date(at).toISOString() } : {}) });
  return (
    <div className="mt-2 space-y-2 rounded-lg border border-ink-100 p-3">
      <p className="text-xs text-ink-600">{e ? `Sorted by ${e.by === 'rule' ? 'rule' : 'hand'}: ${e.reason}.` : 'Not sorted yet: choose who this is.'}</p>
      <div className="flex flex-wrap items-end gap-2">
        <label className="block">This is<select className="input" value={kind} onChange={(x) => { setKind(x.target.value); setTeam(''); }}><option value="" disabled>choose</option><option value="buyer">a buyer</option><option value="supplier">a supplier</option><option value="other">not ours</option></select></label>
        {kind !== 'other' && <label className="block">Follow-up by<input className="input" maxLength={60} value={team} onChange={(x) => setTeam(x.target.value)} placeholder={kind === 'supplier' ? 'Supplier team' : 'Buyer team'} /></label>}
        {kind !== 'other' && <label className="block">Follow-up on<input className="input" type="datetime-local" value={at} onChange={(x) => setAt(x.target.value)} /></label>}
        <button className="btn-ghost" disabled={busy || !kind} onClick={() => go('open')}>Save</button>
        {e && e.kind !== 'other' && e.status === 'open' && <button className="btn-ghost" disabled={busy} onClick={() => go('closed')}>Close enquiry</button>}
      </div>
      {e && e.kind !== 'other' && (e.missing.length ? <div><p>Probably still missing:</p><ul className="list-disc pl-5">{e.missing.map((m: string) => <li key={m}>{m}</li>)}</ul>{draft && <button className="btn-ghost mt-1" onClick={() => draft(e.draft)}>Put these questions in the reply box</button>}</div> : <p>No basic detail seems to be missing.</p>)}
    </div>
  );
}

/** Writing first: only to people who agreed to WhatsApp messages. Each one costs money at Meta, so the site allows 5 a day. */
function First({ templates, phone: to, done }: { templates: Json[]; phone: string; done: () => void }) {
  const [phone, setPhone] = useState(to ? `+${to}` : ''); const [key, setKey] = useState(templates[0].key); const [values, setValues] = useState<string[]>([]);
  const [invited, setInvited] = useState(''); const [ok, setOk] = useState(false); const [msg, setMsg] = useState(''); const [busy, setBusy] = useState(false); const [rid, setRid] = useState(() => crypto.randomUUID());
  const t = templates.find((x) => x.key === key); const text = t.text.replace(/\{\{(\d)\}\}/g, (_: string, n: string) => values[Number(n) - 1]?.trim() || `[${t.fields[Number(n) - 1]}]`);
  const send = async () => {
    setBusy(true); setMsg('');
    const r = await fetch('/api/admin/whatsapp/chats/first', { method: 'POST', credentials: 'same-origin', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ phone, template: key, values: t.fields.map((_: string, i: number) => values[i] ?? ''), requestId: rid, ownerApproved: ok, ...(invited.trim() ? { invited } : {}) }) }).catch(() => null);
    const x = await r?.json().catch(() => null); setBusy(false);
    if (r) setRid(crypto.randomUUID());
    if (r?.ok) { setValues([]); setInvited(''); setOk(false); setMsg('Sent.'); done(); } else setMsg(x?.message ?? 'No connection. Check the chat before trying again.');
  };
  return (
    <details className="mt-3 rounded-lg border border-ink-100 p-3">
      <summary className="cursor-pointer font-semibold">Write first (approved texts, 5 a day)</summary>
      <form className="mt-3 max-w-xl space-y-2" onSubmit={(e) => { e.preventDefault(); void send(); }}>
        <label className="block">WhatsApp number with country code<input className="input w-full" required value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="+91 98765 43210" /></label>
        <label className="block">Text<select className="input w-full" value={key} onChange={(e) => { setKey(e.target.value); setValues([]); }}>{templates.map((x) => <option key={x.key} value={x.key}>{x.label}</option>)}</select></label>
        {t.fields.map((f: string, i: number) => <label key={`${key}${f}`} className="block">{f[0].toUpperCase() + f.slice(1)}<input className="input w-full" required maxLength={200} value={values[i] ?? ''} onChange={(e) => setValues((v) => { const n = [...v]; n[i] = e.target.value; return n; })} /></label>)}
        <p className="whitespace-pre-wrap break-words rounded-lg bg-ink-50 p-2">{text}</p>
        <label className="block">If they asked for WhatsApp in writing: where and when (leave empty if they ticked the box on our form)<input className="input w-full" maxLength={500} value={invited} onChange={(e) => setInvited(e.target.value)} placeholder="Their email of 31 December to info@" /></label>
        <label className="flex gap-2"><input type="checkbox" checked={ok} onChange={(e) => setOk(e.target.checked)} />The owner has approved any price, payment or promise in this message</label>
        <button className="btn-primary" disabled={busy}>{busy ? 'Sending…' : 'Send message'}</button>
        {msg && <p role="status">{msg}</p>}
      </form>
    </details>
  );
}
