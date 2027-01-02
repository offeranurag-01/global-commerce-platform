'use client';
import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import { AFFILIATE_TERMS } from '@gacp/core';
import { formFetch } from '@/lib/form-errors';
import { AffiliateSteps, rememberOwnCode, sendProgress, type AffiliateProgress } from './AffiliateSteps';
import { BusinessBuyers } from './BusinessBuyers';
import { AffiliateLinks, type AffiliateEarnings } from './AffiliateLinks';

interface Me extends AffiliateEarnings { name: string; code: string; status: string; joined: string; visits: number; progress: AffiliateProgress; visitDays: { day: string; visits: number }[];
  sales: { item: string; sale: number; commission: number | null; currency: string; status: string; received_at: string; due_on: string; paid_at: string | null; payout_reference: string | null }[];
  totals: { currency: string; status: string; sales: number; sale: number; commission: number }[] }
type State = { kind: 'loading' } | { kind: 'error'; message: string } | { kind: 'signedOut' } | { kind: 'notJoined'; email: string } | { kind: 'ok'; me: Me };
const day = (s: string) => new Date(s).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' });
const cash = (n: number, c: string) => new Intl.NumberFormat(c === 'INR' ? 'en-IN' : 'en-US', { style: 'currency', currency: c }).format(n);
const GONE = 'This page is not available right now. Please try again in a minute.';

/** The affiliate's panel (owner 24 Dec 2026): opened by signing in, or with the private link from the welcome email. That link's
 *  key sits after "#", so it never reaches server logs or other sites. */
export function AffiliateResults() {
  const [s, setS] = useState<State>({ kind: 'loading' });
  const load = useCallback(async () => {
    const token = new URLSearchParams(location.hash.slice(1)).get('t');
    try {
      const r = token ? await fetch('/api/affiliates/me', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ token }) })
        : await fetch('/api/affiliates/mine', { credentials: 'same-origin', cache: 'no-store' });
      const d = await r.json().catch(() => null);
      if (!token && r.status === 401) return setS({ kind: 'signedOut' });
      if (!r.ok || !d) return setS({ kind: 'error', message: d?.message ?? GONE });
      setS(!token && !d.isAffiliate ? { kind: 'notJoined', email: d.email } : { kind: 'ok', me: d }); if (d.code) rememberOwnCode(d.code);
    } catch { setS({ kind: 'error', message: GONE }); }
  }, []);
  useEffect(() => { void load(); }, [load]);
  if (s.kind === 'loading') return <p role="status" className="text-ink-600">Loading your results…</p>;
  if (s.kind === 'error') return <p role="alert" className="card">{s.message} <Link href="/affiliates" className="underline">Affiliate page</Link></p>;
  if (s.kind === 'signedOut') return (
    <div className="card max-w-xl space-y-4"><p>Sign in to see your clicks, sales and commission.</p>
      <div className="flex flex-wrap gap-3"><Link href="/account/login?as=affiliate" className="btn-primary">Sign in</Link><Link href="/account/signup?as=affiliate" className="btn-ghost">Join as an affiliate</Link></div>
      <p className="text-sm text-ink-600">Joined earlier without a password? Create an account with the same email. Your code and results stay the same.</p></div>);
  if (s.kind === 'notJoined') return <JoinSignedIn email={s.email} onJoined={load} />;
  return <Panel me={s.me} onChange={load} />;
}

function JoinSignedIn({ email, onJoined }: { email: string; onJoined: () => Promise<void> }) {
  const [busy, setBusy] = useState(false); const [err, setErr] = useState('');
  return (
    <form className="card max-w-xl space-y-4" onSubmit={async (e) => {
      e.preventDefault(); setBusy(true); setErr(''); const f = new FormData(e.currentTarget);
      const r = await formFetch('/api/affiliates/mine', { method: 'POST', credentials: 'same-origin', headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ channel: String(f.get('channel') ?? '').trim() || undefined, acceptTerms: f.get('accept') === 'on', termsVersion: AFFILIATE_TERMS.version }) }).catch(() => null);
      if (r?.ok) return onJoined();
      const d = await r?.json().catch(() => null); setErr(d?.message ?? GONE); setBusy(false);
    }}>
      <h2 className="text-lg">Join as an affiliate</h2>
      <p className="text-sm text-ink-700">You are signed in as {email}, but this account is not an affiliate yet. Joining is free and your link works at once.</p>
      <div><label className="label" htmlFor="j-channel">Where will you share? (optional)</label><input id="j-channel" name="channel" maxLength={300} placeholder="Instagram page, blog, WhatsApp…" className="input" /></div>
      <label className="flex items-start gap-2 text-sm"><input type="checkbox" name="accept" required className="mt-1" /><span>I am 18 or older and accept the <Link href="/affiliates#terms" className="underline">affiliate terms</Link>.</span></label>
      <button className="btn-primary" disabled={busy}>{busy ? 'Joining…' : 'Join free and get my link'}</button>
      {err && <p role="alert" className="text-sm text-danger">{err}</p>}
    </form>
  );
}

const panelToken = () => new URLSearchParams(location.hash.slice(1)).get('t');
function Panel({ me, onChange }: { me: Me; onChange: () => Promise<void> }) {
  const currencies = [...new Set(me.totals.map((t) => t.currency))];
  const sum = (key: 'sales' | 'sale' | 'commission', c?: string, status?: string) => me.totals.filter((t) => (!c || t.currency === c) && (!status || t.status === status)).reduce((n, t) => n + t[key], 0);
  const amounts = (key: 'sale' | 'commission', status?: string) => currencies.map((c) => [c, sum(key, c, status)] as const).filter(([, n]) => n > 0).map(([c, n]) => cash(n, c)).join(' + ') || '0';
  const tiles: [string, string | number, string][] = [
    ['Clicks', me.visits, `on your links, ${me.progress.realVisitors} by real visitors`], ['Sales', sum('sales'), currencies.length ? `worth ${amounts('sale')}` : 'paid by customers'],
    ['Earned to date', amounts('commission'), 'all your commission'], ['In the 30-day wait', amounts('commission', 'waiting'), 'not payable yet'],
    ['Due to you', amounts('commission', 'due'), 'waiting for our payment'], ['Paid to you', amounts('commission', 'paid'), 'already sent']];
  const status = (s: Me['sales'][number]) => s.status === 'paid' && s.paid_at ? `Paid on ${day(s.paid_at)}, ref ${s.payout_reference}` : s.status === 'due' ? 'Due, waiting for our payment' : s.status === 'void' ? 'Cancelled' : `Due after ${day(s.due_on)}`;
  return (
    <div className="space-y-8">
      <section>
        <h2 className="text-lg">{me.name}, code <span className="font-mono">{me.code}</span></h2>
        <p className="text-sm text-ink-600">Affiliate since {day(me.joined)}</p>
        {me.status !== 'active' && <p className="mt-2 text-danger">Your code is {me.status === 'removed' ? 'closed' : 'paused'}, so new sales are not credited. Email info@buysense.online or WhatsApp +91 91515 54418.</p>}
        <dl className="mt-4 grid grid-cols-2 gap-3 lg:grid-cols-3">{tiles.map(([k, v, note]) => (
          <div key={k} className="card py-4"><dt className="text-sm text-ink-600">{k}</dt><dd className="tabular mt-1 text-xl font-bold">{v}<span className="block text-xs font-normal text-ink-600">{note}</span></dd></div>))}</dl>
      </section>
      {me.status === 'active' && <AffiliateSteps code={me.code} progress={me.progress} sales={sum('sales')} token={panelToken()} onChange={onChange} />}
      <section className="card">
        <h2 className="text-lg">Your sales</h2>
        {!me.sales.length ? <p className="mt-2 text-sm text-ink-600">No sales yet. A sale shows here once the customer has paid.</p> :
          <div className="relative mt-3 overflow-x-auto"><table className="w-full min-w-[620px] text-left text-sm">
            <thead><tr className="text-xs text-ink-600">{['Customer paid', 'Item', 'Sale', 'Your commission', 'Status'].map((h) => <th key={h} className="py-1 pr-3 font-semibold">{h}</th>)}</tr></thead>
            <tbody>{me.sales.map((s, i) => <tr key={i} className="border-t border-line align-top"><td className="whitespace-nowrap py-2 pr-3">{day(s.received_at)}</td><td className="py-2 pr-3">{s.item}</td><td className="tabular py-2 pr-3">{cash(s.sale, s.currency)}</td>
              <td className="tabular py-2 pr-3">{s.commission == null ? 'being worked out' : cash(s.commission, s.currency)}</td><td className="py-2">{status(s)}</td></tr>)}</tbody></table></div>}
        <h2 className="mt-6 text-lg">Your clicks</h2>
        <p className="mt-1 text-sm text-ink-600">{me.visitDays.length ? <>Last 30 days: {me.visitDays.map((v) => `${new Date(`${v.day}T12:00:00`).toLocaleDateString(undefined, { day: 'numeric', month: 'short' })}: ${v.visits}`).join(' · ')}</> : 'No clicks in the last 30 days.'}</p>
        <p className="text-xs text-ink-600">We count one click a day per browser, and leave out known bots. A real visitor is someone who scrolled, tapped or stayed on the page for 5 seconds; your own visits don&apos;t count.</p>
      </section>
      <AffiliateLinks code={me.code} products={me.products} country={me.country} mine={me} onShare={() => { if (!me.progress.copiedAt) void sendProgress({ copied: true }, panelToken()); }} />
      <BusinessBuyers />
    </div>
  );
}
