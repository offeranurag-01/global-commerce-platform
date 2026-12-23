'use client';
import { useState } from 'react';
import { FormDraft } from '@/lib/form-draft';
import { formFetch } from '@/lib/form-errors';

export function ContactForm() {
  const [state, setState] = useState<'idle' | 'sending' | 'ok' | 'err'>('idle'); const [err, setErr] = useState('');
  return (
    <form className="card mt-8 space-y-3" onSubmit={async (e) => {
      e.preventDefault(); setState('sending');
      const f = new FormData(e.currentTarget);
      const res = await formFetch('/api/contact', { method: 'POST', headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ email: f.get('email'), subject: String(f.get('subject') ?? '') || undefined, message: f.get('message'), website: String(f.get('website') ?? '') || undefined }) });
      if (res.ok) { setState('ok'); (e.target as HTMLFormElement).reset(); } else { setState('err'); setErr((await res.json().catch(() => null))?.message ?? 'Please check the form and try again.'); }
    }}>
      <h2 className="text-lg">Send us a message</h2>
      <label className="label" htmlFor="c-email">Your email</label>
      <input id="c-email" name="email" type="email" required className="input" maxLength={254} />
      <label className="label" htmlFor="c-subject">Subject (optional)</label>
      <input id="c-subject" name="subject" className="input" maxLength={200} />
      <label className="label" htmlFor="c-message">Message</label>
      <textarea id="c-message" name="message" required minLength={10} maxLength={5000} rows={6} className="input" />
      <div aria-hidden="true" className="hidden"><label htmlFor="c-website">Leave empty</label><input id="c-website" name="website" tabIndex={-1} autoComplete="off" /></div>
      <button className="btn-primary" disabled={state === 'sending'}>{state === 'sending' ? 'Sending…' : 'Send message'}</button>
      {state === 'ok' && <p className="text-sm text-success">Thanks, we have your message and will reply by email.</p>}
      {state === 'err' && <p className="text-sm text-danger">{err}</p>}
      <p className="text-xs text-ink-500">We use your email only to reply to this message.</p>
      <FormDraft id="contact" />
    </form>
  );
}
