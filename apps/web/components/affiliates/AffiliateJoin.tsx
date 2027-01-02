'use client';
import { useState } from 'react';
import { AFFILIATE_TERMS, SERVED_COUNTRIES } from '@gacp/core';
import { Icon } from '@/components/ui/Icon';
import { formFetch } from '@/lib/form-errors';
import { rememberOwnCode, sendProgress } from './AffiliateSteps';
import { AffiliateLinks, type AffiliateEarnings, type AffiliateProduct } from './AffiliateLinks';

/** Free affiliate sign-up (POST /api/affiliates): the code, links and commission details appear at once and are emailed too. */
export function AffiliateJoin({ products, country }: { products: AffiliateProduct[]; country: string }) {
  const [state, setState] = useState<'idle' | 'sending' | 'ok' | 'err'>('idle'); const [msg, setMsg] = useState('');
  const [joined, setJoined] = useState<{ code?: string; token?: string; emailed?: boolean } | null>(null);
  const [mine, setMine] = useState<AffiliateEarnings | null>(null);
  return (
    <div className="space-y-8">
      {state === 'ok' ? (
        <div className="card" role="status">
          <h2 className="flex items-center gap-2 text-xl"><Icon name="checkCircle" className="text-teal-700" />{joined?.code ? 'You’re in' : 'You already joined'}</h2>
          {joined?.code ? <>
            <p className="mt-2">Your affiliate code is <strong className="font-mono text-lg">{joined.code}</strong>. Your links are below.{!mine && ' Your commission details are on your private results page.'}</p>
            <p className="mt-2 text-sm text-ink-600"><a className="underline" href={`/affiliates/me#t=${joined.token}`}>Open your private results page</a> and save its address. {joined.emailed ? 'We’ve emailed it to you too.' : 'We couldn’t email it just now, so please save it before you leave.'}</p>
          </> : <p className="mt-2">This email is already registered. We send your links to that mailbox, at most once an hour. If nothing arrives, email info@buysense.online or WhatsApp +91 91515 54418.</p>}
        </div>
      ) : (
        <form className="card space-y-4 p-6" onSubmit={async (e) => {
          e.preventDefault(); setState('sending');
          const f = new FormData(e.currentTarget); const s = (k: string) => String(f.get(k) ?? '').trim() || undefined;
          const res = await formFetch('/api/affiliates', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({
            name: s('name'), email: s('email'), country: s('country'), channel: s('channel'), acceptTerms: f.get('accept') === 'on', termsVersion: AFFILIATE_TERMS.version, hp: s('hp') }) });
          const d = await res.json().catch(() => null);
          if (res.ok) {
            setJoined(d); setState('ok'); if (d?.code) rememberOwnCode(d.code);
            if (d?.token) void fetch('/api/affiliates/me', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ token: d.token }) }).then((r) => (r.ok ? r.json() : null)).then((m) => m && setMine(m)).catch(() => {});
          } else { setState('err'); setMsg(d?.message ?? 'Please check the form and try again.'); }
        }}>
          <h2 className="text-xl">Get your link</h2>
          <p className="text-sm text-ink-600">Already joined? <a href="/account/login?as=affiliate" className="underline">Sign in to your affiliate panel</a>. Want a password from the start? <a href="/account/signup?as=affiliate" className="underline">Join with an account</a>.</p>
          <div className="grid gap-4 sm:grid-cols-2">
            <div><label className="label" htmlFor="a-name">Your name</label><input id="a-name" name="name" autoComplete="name" required minLength={2} maxLength={120} className="input" /></div>
            <div><label className="label" htmlFor="a-email">Email</label><input id="a-email" name="email" type="email" autoComplete="email" required className="input" /></div>
            <div><label className="label" htmlFor="a-country">Country (optional)</label><select id="a-country" name="country" className="input" defaultValue=""><option value="">Choose…</option>{SERVED_COUNTRIES.map(([c, n]) => <option key={c} value={c}>{n}</option>)}</select></div>
            <div><label className="label" htmlFor="a-channel">Where will you share? (optional)</label><input id="a-channel" name="channel" maxLength={300} placeholder="Instagram page, blog, WhatsApp…" className="input" /></div>
          </div>
          <input name="hp" tabIndex={-1} autoComplete="off" className="hidden" aria-hidden="true" />
          <label className="flex items-start gap-2 text-sm"><input type="checkbox" name="accept" required className="mt-1" /><span>I am 18 or older and accept the <a href="#terms" className="underline">affiliate terms</a>.</span></label>
          <button className="btn-primary" disabled={state === 'sending'}>{state === 'sending' ? 'Joining…' : 'Join free and get my link'}</button>
          {state === 'err' && <p role="alert" className="text-sm text-danger">{msg}</p>}
        </form>
      )}
      <AffiliateLinks code={joined?.code ?? null} products={mine?.products ?? products} country={mine?.country ?? country} mine={mine} onShare={joined?.token ? () => void sendProgress({ copied: true }, joined.token ?? null) : undefined} />
    </div>
  );
}
