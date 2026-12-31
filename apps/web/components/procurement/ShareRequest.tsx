'use client';
import { useState } from 'react';
import { api } from './api';
import { ShareBar } from '../share/ShareBar';

export type Share = { id: string; request_id: string; title: string; details: string | null; status: 'pending' | 'shown' | 'rejected' | 'off' };
/** The buyer decides: show this request to more suppliers, in the buyer's own public words. */
export function ShareRequest({ rfq, share, onDone }: { rfq: { id: string; request_text: string; quantity: number | null }; share?: Share; onDone: () => void }) {
  const [open, setOpen] = useState(false); const [busy, setBusy] = useState(false); const [err, setErr] = useState('');
  const put = async (body: unknown) => { setBusy(true); setErr(''); try { await api(`account/rfqs/${rfq.id}/share`, { method: 'PUT', body }); setOpen(false); onDone(); } catch (e) { setErr((e as Error).message); } finally { setBusy(false); } };
  const live = share && (share.status === 'pending' || share.status === 'shown'); const page = `${typeof window === 'undefined' ? '' : window.location.origin}/requirements/${share?.id}`;
  return (
    <div className="space-y-3 border-t border-ink-100 pt-3 text-sm">
      {live && !open && <>
        <p>{share.status === 'shown' ? <>This request is on our public page: <a className="underline" href={`/requirements/${share.id}`}>{share.title}</a></> : <>We are checking your public text: <strong>{share.title}</strong>. It shows after that.</>}</p>
        {share.status === 'shown' && <ShareBar url={page} text={`Quotes wanted: ${share.title}`} campaign="shared-request" />}
        <div className="flex flex-wrap gap-2"><button type="button" className="btn-ghost" disabled={busy} onClick={() => setOpen(true)}>Change the text</button><button type="button" className="btn-ghost" disabled={busy} onClick={() => void put({ on: false })}>Take it off the public page</button></div>
      </>}
      {!live && !open && <><p className="text-ink-600">{share?.status === 'rejected' ? 'We could not show your last text. Please write it again without names or contacts.' : 'Want more suppliers to see this? You get a link you can share. Your name, company, email and price limit stay private.'}</p><button type="button" className="btn-ghost" onClick={() => setOpen(true)}>Share this request</button></>}
      {open && <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); const f = new FormData(e.currentTarget); void put({ on: true, consent: f.get('consent') === 'on', title: String(f.get('title')), details: String(f.get('details')) }); }}>
        <label className="block">Public title<input name="title" required minLength={5} maxLength={140} defaultValue={share?.title ?? rfq.request_text.replace(/\s*\((?:quantity in [a-z ]+|service)\)$/, '').slice(0, 140)} className="input mt-1" /></label>
        <label className="block">Public details (optional)<textarea name="details" rows={3} maxLength={1000} defaultValue={share?.details ?? ''} className="input mt-1" placeholder="Size, grade, packing, delivery place" /></label>
        <p className="text-ink-600">Also shown: {rfq.quantity ? 'the quantity, ' : ''}the delivery country and the closing date. Leave out names, phone numbers, emails and websites.</p>
        <label className="flex items-start gap-2"><input type="checkbox" name="consent" required className="mt-1" />BuySense may show this text on its public page. I can take it off at any time.</label>
        <div className="flex flex-wrap gap-2"><button className="btn-primary" disabled={busy}>{busy ? 'Sending…' : 'Send for checking'}</button><button type="button" className="btn-ghost" onClick={() => setOpen(false)}>Cancel</button></div>
      </form>}
      {err && <p role="alert" className="text-danger">{err}</p>}
    </div>
  );
}
