'use client';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { AFFILIATE_TERMS, SERVED_COUNTRIES, isServedCountry } from '@gacp/core';
import { formFetch, formErrorMessage } from '@/lib/form-errors';
import { FormDraft } from '@/lib/form-draft';

/** Buyer sign-in, sign-up and forgot-password forms. Every path ends with a 6-digit code emailed to the buyer. */

export async function post(path: string, body: unknown, method = 'POST') {
  const res = await formFetch(`/api/account/${path}`, { method, headers: { 'content-type': 'application/json' }, credentials: 'same-origin', body: JSON.stringify(body) });
  const data = await res.json().catch(() => null);
  if (!res.ok) throw new Error(formErrorMessage(res.status, data));
  return data;
}

/** Only same-site paths, never protocol-relative URLs. */
function safeNext(n: string | null) { return n && n.startsWith('/') && !n.startsWith('//') && !n.startsWith('/\\') ? n : '/account'; }

function Err({ msg }: { msg: string }) { return msg ? <p role="alert" className="text-sm text-danger">{msg}</p> : null; }

function CodeStep({ challengeId, email, verify, extra, submitLabel, intro }: {
  challengeId: string; email: string; submitLabel: string; intro?: React.ReactNode;
  verify: (code: string, form: FormData) => Promise<void>; extra?: React.ReactNode;
}) {
  const [busy, setBusy] = useState(false); const [err, setErr] = useState(''); const [info, setInfo] = useState('');
  const [wait, setWait] = useState(60);
  useEffect(() => { if (wait <= 0) return; const t = setTimeout(() => setWait((w) => w - 1), 1000); return () => clearTimeout(t); }, [wait]);
  return (
    <form className="space-y-3" onSubmit={async (e) => {
      e.preventDefault(); setBusy(true); setErr('');
      const f = new FormData(e.currentTarget);
      try { await verify(String(f.get('code') ?? '').trim(), f); } catch (x) { setErr((x as Error).message); setBusy(false); }
    }}>
      {intro ?? <p className="text-sm text-ink-700">We emailed a 6-digit code to <strong>{email}</strong>. It expires in 10 minutes. Check your spam folder if you don&apos;t see it.</p>}
      <label className="label" htmlFor="code">Email code</label>
      <input id="code" name="code" required inputMode="numeric" autoComplete="one-time-code" pattern="\d{6}" maxLength={6} className="input text-lg tracking-[0.4em]" autoFocus />
      {extra}
      <button className="btn-primary w-full" disabled={busy}>{busy ? 'Checking…' : submitLabel}</button>
      <Err msg={err} />
      {info && <p className="text-sm text-success">{info}</p>}
      <button type="button" className="text-sm text-teal-700 underline disabled:text-ink-400 disabled:no-underline" disabled={wait > 0}
        onClick={async () => { setErr(''); setInfo(''); try { await post('code/resend', { challengeId }); setInfo('We sent a new code.'); setWait(60); } catch (x) { setErr((x as Error).message); } }}>
        {wait > 0 ? `Send a new code in ${wait} s` : 'Send a new code'}
      </button>
    </form>
  );
}

export function LoginForm() {
  const router = useRouter(); const params = useSearchParams(); const explicitNext = params.get('next');
  // Owner 24 Dec 2026: affiliates find their sign-in here too. It is the same account; the choice only decides which page opens.
  const [affiliate, setAffiliate] = useState(params.get('as') === 'affiliate' || explicitNext === '/affiliates/me');
  const next = affiliate ? '/affiliates/me' : safeNext(explicitNext);
  const [step, setStep] = useState<{ challengeId: string; email: string } | null>(null);
  const [busy, setBusy] = useState(false); const [err, setErr] = useState('');
  if (step) return <CodeStep {...step} submitLabel="Sign in" verify={async (code) => { const r = await post('login/verify', { challengeId: step.challengeId, code });
    router.replace(affiliate || explicitNext ? next : safeNext(r?.next ?? null)); router.refresh(); }} />;
  return (
    <form className="space-y-3" onSubmit={async (e) => {
      e.preventDefault(); setBusy(true); setErr('');
      const f = new FormData(e.currentTarget); const email = String(f.get('email') ?? '').trim();
      try { const r = await post('login', { email, password: f.get('password') }); setStep({ challengeId: r.challengeId, email }); }
      catch (x) { setErr((x as Error).message); } finally { setBusy(false); }
    }}>
      <fieldset><legend className="label">I&apos;m signing in as</legend>
        <div className="mt-1 grid grid-cols-2 gap-2">{([[false, 'Customer or business'], [true, 'Affiliate']] as const).map(([v, label]) => (
          <label key={label} className={`flex cursor-pointer items-center gap-2 rounded-lg border px-3 py-2 text-sm ${affiliate === v ? 'border-teal-700 bg-teal-50 font-semibold' : 'border-line'}`}>
            <input type="radio" name="signin-as" checked={affiliate === v} onChange={() => setAffiliate(v)} />{label}</label>))}</div></fieldset>
      {affiliate && <p className="text-xs text-ink-500">Your affiliate panel opens next: clicks, sales, commission and payments. Joined with the short form and have no password? <Link href="/account/signup?as=affiliate" className="underline">Create one with the same email</Link>.</p>}
      <label className="label" htmlFor="email">Email</label>
      <input id="email" name="email" type="email" required autoComplete="email" maxLength={254} className="input" />
      <label className="label" htmlFor="password">Password</label>
      <input id="password" name="password" type="password" required autoComplete="current-password" maxLength={200} className="input" />
      <div className="text-right text-sm"><Link href="/account/forgot" className="text-teal-700 underline">Forgot password?</Link></div>
      <button className="btn-primary w-full" disabled={busy}>{busy ? 'Sending code…' : 'Continue'}</button>
      <Err msg={err} />
      <p className="text-sm text-ink-600">New to BuySense? <Link href={affiliate ? '/account/signup?as=affiliate' : `/account/signup${next !== '/account' ? `?next=${encodeURIComponent(next)}` : ''}`} className="text-teal-700 underline">{affiliate ? 'Join as an affiliate' : 'Create an account'}</Link></p>
    </form>
  );
}

/** Owner 21 Dec 2026: the person picks what they are registering as; each goes to its own next step after sign-up. */
const REGISTERING_AS = [
  ['customer', 'Customer (shopping for myself)'],
  ['business', 'Business buyer (RFQs and bulk purchases)'],
  ['supplier', 'Supplier or service provider'],
  ['consultant', 'Sales or import consultant'],
  ['affiliate', 'Affiliate (share links, earn commission)'],
] as const;
type RegisteringAs = (typeof REGISTERING_AS)[number][0];

export function SignupForm() {
  const params = useSearchParams(); const router = useRouter();
  const explicitNext = params.get('next'); const next = safeNext(explicitNext);
  const asParam = params.get('as');
  const [kind, setKind] = useState<RegisteringAs>(REGISTERING_AS.some(([k]) => k === asParam) ? asParam as RegisteringAs : 'customer');
  const [step, setStep] = useState<{ challengeId: string; email: string } | null>(null);
  const [busy, setBusy] = useState(false); const [err, setErr] = useState('');
  const [country, setCountry] = useState('');
  useEffect(() => { const m = document.cookie.match(/(?:^|; )market=([A-Z]{2})/); if (m && isServedCountry(m[1]!)) setCountry(m[1]!); }, []);
  if (step) return <CodeStep {...step} submitLabel="Create account" verify={async (code) => {
    const r = await post('signup/verify', { challengeId: step.challengeId, code });
    router.replace(explicitNext ? next : safeNext(r?.next ?? null)); router.refresh(); }} />;
  return (
    <form className="space-y-3" onSubmit={async (e) => {
      e.preventDefault(); setErr('');
      const f = new FormData(e.currentTarget); const email = String(f.get('email') ?? '').trim();
      if (f.get('password') !== f.get('password2')) { setErr('The two passwords do not match.'); return; }
      setBusy(true);
      try {
        const r = await post('signup', { name: f.get('name'), email, password: f.get('password'), country: f.get('country'), phone: String(f.get('phone') ?? ''),
          marketing: f.get('marketing') === 'on', website: String(f.get('website') ?? '') || undefined, registeringAs: kind,
          ...(kind === 'affiliate' ? { affiliateChannel: String(f.get('affiliateChannel') ?? '').trim() || undefined, acceptAffiliateTerms: f.get('affiliateTerms') === 'on', affiliateTermsVersion: AFFILIATE_TERMS.version } : {}) });
        setStep({ challengeId: r.challengeId, email });
      } catch (x) { setErr((x as Error).message); } finally { setBusy(false); }
    }}>
      <label className="label" htmlFor="registering-as">I&apos;m registering as</label>
      <select id="registering-as" name="registeringAs" value={kind} onChange={(e) => setKind(e.target.value as RegisteringAs)} className="input">
        {REGISTERING_AS.map(([k, label]) => <option key={k} value={k}>{label}</option>)}
      </select>
      {kind === 'supplier' && <p className="text-xs text-ink-500">After your account is created you&apos;ll go straight to the supplier form to add your company and products.</p>}
      {kind === 'consultant' && <p className="text-xs text-ink-500">After your account is created you&apos;ll go to the consultant page to get your code and send client requirements.</p>}
      {kind === 'affiliate' && <p className="text-xs text-ink-500">Free. After your account is created your affiliate panel opens with your links, clicks, sales and commission. Already joined? Use the same email and you keep your code.</p>}
      {kind === 'business' && <p className="text-xs text-ink-500">After your account is created you can send your first request for quotation.</p>}
      <label className="label" htmlFor="name">Full name</label>
      <input id="name" name="name" required autoComplete="name" maxLength={120} className="input" />
      <label className="label" htmlFor="email">{kind === 'customer' || kind === 'affiliate' ? 'Email' : 'Business email'}</label>
      <input id="email" name="email" type="email" required autoComplete="email" maxLength={254} className="input" />
      <div className="grid gap-3 sm:grid-cols-2">
        <div><label className="label" htmlFor="country">Country</label>
          <select id="country" name="country" required value={country} onChange={(e) => setCountry(e.target.value)} className="input">
            <option value="">Choose…</option>
            {SERVED_COUNTRIES.map(([code, name]) => <option key={code} value={code}>{name}</option>)}
          </select></div>
        <div><label className="label" htmlFor="phone">Phone (optional)</label>
          <input id="phone" name="phone" type="tel" autoComplete="tel" maxLength={20} className="input" placeholder="+1 555 123 4567" /></div>
      </div>
      <label className="label" htmlFor="password">Password</label>
      <input id="password" name="password" type="password" required minLength={8} maxLength={200} autoComplete="new-password" className="input" aria-describedby="pw-hint" />
      <p id="pw-hint" className="text-xs text-ink-500">At least 8 characters. A short sentence is easy to remember and hard to guess.</p>
      <label className="label" htmlFor="password2">Confirm password</label>
      <input id="password2" name="password2" type="password" required minLength={8} maxLength={200} autoComplete="new-password" className="input" />
      {kind === 'affiliate' && <>
        <label className="label" htmlFor="affiliateChannel">Where will you share? (optional)</label>
        <input id="affiliateChannel" name="affiliateChannel" maxLength={300} className="input" placeholder="Instagram page, blog, WhatsApp…" />
        <label className="flex items-start gap-2 text-sm text-ink-700"><input type="checkbox" name="affiliateTerms" required className="mt-1" /><span>I am 18 or older and accept the <Link href="/affiliates#terms" target="_blank" className="underline">affiliate terms</Link>.</span></label>
      </>}
      <label className="flex items-start gap-2 text-sm text-ink-700"><input type="checkbox" name="marketing" className="mt-1" /> Email me weekly deals and price drops (optional, unsubscribe any time).</label>
      <div aria-hidden="true" className="hidden"><label htmlFor="website">Leave empty</label><input id="website" name="website" tabIndex={-1} autoComplete="off" /></div>
      <button className="btn-primary w-full" disabled={busy}>{busy ? 'Sending code…' : 'Create account'}</button>
      <Err msg={err} />
      <p className="text-xs text-ink-500">By creating an account you agree to our <Link href="/legal/terms" className="underline">terms</Link> and <Link href="/legal/privacy" className="underline">privacy policy</Link>.</p>
      <p className="text-sm text-ink-600">Already have an account? <Link href={kind === 'affiliate' ? '/account/login?as=affiliate' : '/account/login'} className="text-teal-700 underline">Sign in</Link></p>
      <FormDraft id="signup" />
    </form>
  );
}

export function ForgotForm() {
  const router = useRouter();
  const [step, setStep] = useState<{ challengeId: string; email: string } | null>(null);
  const [busy, setBusy] = useState(false); const [err, setErr] = useState('');
  if (step) return (
    <CodeStep {...step} submitLabel="Set new password"
      intro={<p className="text-sm text-ink-700">If an account uses <strong>{step.email}</strong>, we have emailed it a <strong>Set a new password</strong> link. Open it on any device; it works for 10 minutes. Check your spam folder if you don&apos;t see it. You can also type the 6-digit code from that email here.</p>}
      extra={<>
        <label className="label" htmlFor="np">New password</label>
        <input id="np" name="password" type="password" required minLength={8} maxLength={200} autoComplete="new-password" className="input" />
        <label className="label" htmlFor="np2">Confirm new password</label>
        <input id="np2" name="password2" type="password" required minLength={8} maxLength={200} autoComplete="new-password" className="input" />
      </>}
      verify={async (code, f) => {
        if (f.get('password') !== f.get('password2')) throw new Error('The two passwords do not match.');
        await post('password/reset', { challengeId: step.challengeId, code, password: f.get('password') });
        router.replace('/account'); router.refresh();
      }} />
  );
  return (
    <form className="space-y-3" onSubmit={async (e) => {
      e.preventDefault(); setBusy(true); setErr('');
      const email = String(new FormData(e.currentTarget).get('email') ?? '').trim();
      try { const r = await post('password/forgot', { email }); setStep({ challengeId: r.challengeId, email }); }
      catch (x) { setErr((x as Error).message); } finally { setBusy(false); }
    }}>
      <p className="text-sm text-ink-700">Enter the email you signed up with. We&apos;ll email you a link to set a new password.</p>
      <label className="label" htmlFor="email">Email</label>
      <input id="email" name="email" type="email" required autoComplete="email" maxLength={254} className="input" />
      <button className="btn-primary w-full" disabled={busy}>{busy ? 'Sending…' : 'Email me a reset link'}</button>
      <Err msg={err} />
      <p className="text-sm text-ink-600"><Link href="/account/login" className="text-teal-700 underline">Back to sign in</Link></p>
    </form>
  );
}

/** Opened from the reset email: /account/reset#c=<challenge>&k=<code>. The fragment never reaches a server. */
export function ResetLinkForm() {
  const router = useRouter();
  const [link, setLink] = useState<{ c: string; k: string } | null | undefined>(undefined);
  const [busy, setBusy] = useState(false); const [err, setErr] = useState('');
  useEffect(() => {
    const h = new URLSearchParams(window.location.hash.slice(1));
    const c = h.get('c') ?? '', k = h.get('k') ?? '';
    setLink(/^[0-9a-f-]{36}$/i.test(c) && /^\d{6}$/.test(k) ? { c, k } : null);
    // Keep the one-time code out of the address bar and browser history.
    if (window.location.hash) window.history.replaceState(null, '', window.location.pathname);
  }, []);
  if (link === undefined) return <p className="text-sm text-ink-600">Loading…</p>;
  if (link === null) return (
    <div className="space-y-3 text-sm text-ink-700">
      <p>This reset link is incomplete or has already been opened. Please ask for a new one.</p>
      <Link href="/account/forgot" className="btn-primary inline-block">Email me a new link</Link>
    </div>
  );
  return (
    <form className="space-y-3" onSubmit={async (e) => {
      e.preventDefault(); setBusy(true); setErr('');
      const f = new FormData(e.currentTarget);
      try {
        if (f.get('password') !== f.get('password2')) throw new Error('The two passwords do not match.');
        await post('password/reset', { challengeId: link.c, code: link.k, password: f.get('password') });
        router.replace('/account'); router.refresh();
      } catch (x) { setErr((x as Error).message); setBusy(false); }
    }}>
      <p className="text-sm text-ink-700">Choose a new password for your BuySense account. At least 8 characters.</p>
      <label className="label" htmlFor="np">New password</label>
      <input id="np" name="password" type="password" required minLength={8} maxLength={200} autoComplete="new-password" className="input" autoFocus />
      <label className="label" htmlFor="np2">Confirm new password</label>
      <input id="np2" name="password2" type="password" required minLength={8} maxLength={200} autoComplete="new-password" className="input" />
      <button className="btn-primary w-full" disabled={busy}>{busy ? 'Saving…' : 'Set new password'}</button>
      <Err msg={err} />
      {err && <p className="text-sm"><Link href="/account/forgot" className="text-teal-700 underline">Email me a new link</Link></p>}
    </form>
  );
}
