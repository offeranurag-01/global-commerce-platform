'use client';
import { useState } from 'react';
import { FormDraft } from '@/lib/form-draft';
import { formFetch } from '@/lib/form-errors';

export function SellerApplyForm() {
  const [state, setState] = useState<'idle' | 'sending' | 'ok' | 'err'>('idle'); const [err, setErr] = useState('');
  return (
    <form className="card space-y-3" onSubmit={async (e) => {
      e.preventDefault(); setState('sending');
      const f = new FormData(e.currentTarget); const s = (k: string) => String(f.get(k) ?? '').trim() || undefined;
      const res = await formFetch('/api/sellers/apply', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({
        email: s('email'), business: s('business'), website: s('website'), country: s('country'), products: s('products'), company: s('company') }) });
      if (res.ok) { setState('ok'); (e.target as HTMLFormElement).reset(); } else { setState('err'); setErr((await res.json().catch(() => null))?.message ?? 'Please check the form and try again.'); }
    }}>
      <h2 className="text-lg">Apply to sell on BuySense</h2>
      <label className="label" htmlFor="sa-business">Business name</label>
      <input id="sa-business" name="business" required minLength={2} maxLength={200} className="input" />
      <label className="label" htmlFor="sa-email">Email</label>
      <input id="sa-email" name="email" type="email" required maxLength={254} className="input" />
      <label className="label" htmlFor="sa-website">Website or marketplace store link (optional)</label>
      <input id="sa-website" name="website" maxLength={300} className="input" />
      <label className="label" htmlFor="sa-country">Country you ship from (optional)</label>
      <input id="sa-country" name="country" maxLength={60} className="input" />
      <label className="label" htmlFor="sa-products">What do you sell? (products, price range, where you deliver)</label>
      <textarea id="sa-products" name="products" required minLength={10} maxLength={3000} rows={4} className="input" />
      <div aria-hidden="true" className="hidden"><label htmlFor="sa-company">Leave empty</label><input id="sa-company" name="company" tabIndex={-1} autoComplete="off" /></div>
      <button className="btn-primary" disabled={state === 'sending'}>{state === 'sending' ? 'Sending…' : 'Send application'}</button>
      {state === 'ok' && <p className="text-sm text-success">Thanks. Our team reads every application and replies by email.</p>}
      {state === 'err' && <p className="text-sm text-danger">{err}</p>}
      <FormDraft id="seller-apply" />
    </form>
  );
}
