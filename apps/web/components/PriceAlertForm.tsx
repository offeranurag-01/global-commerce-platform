'use client';
import { useState } from 'react';

export function PriceAlertForm({ slug }: { slug: string }) {
  const [state, setState] = useState<'idle' | 'ok' | 'err'>('idle');
  return (
    <form className="card space-y-3" onSubmit={async (e) => {
      e.preventDefault();
      const f = new FormData(e.currentTarget);
      const res = await fetch('/api/alerts', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ email: f.get('email'), productSlug: slug, kind: 'price_drop', targetPrice: Number(f.get('target')) || undefined }) });
      setState(res.ok ? 'ok' : 'err');
    }}>
      <h2 className="text-lg">Price-drop alert</h2>
      <label className="label" htmlFor="alert-email">Email</label>
      <input id="alert-email" name="email" type="email" required className="input" />
      <label className="label" htmlFor="alert-target">Alert me below</label>
      <input id="alert-target" name="target" type="number" min={0} step="any" required className="input" />
      <button className="btn-ghost w-full">Create alert</button>
      {state === 'ok' && <p className="text-sm text-success">Alert saved. We’ll only email you about this product.</p>}
      {state === 'err' && <p className="text-sm text-danger">Couldn’t save the alert. Please check the email and price.</p>}
    </form>
  );
}
