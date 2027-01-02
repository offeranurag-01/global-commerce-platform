'use client';
import { Fragment, useCallback, useEffect, useState } from 'react';
import { Procurement } from './Procurement';
import { Affiliates } from './Affiliates';
import { Whatsapp } from './Whatsapp';
import { Directory } from './Directory';
import { Needs } from './Needs';
import { markOurTeam } from '@/lib/funnel';

/* Admin control centre (S21). Every figure is read from the API, which reads the DB.
   Buttons call real endpoints; nothing here is decorative. */

type Json = any; // eslint-disable-line @typescript-eslint/no-explicit-any
async function call(path: string, init?: RequestInit): Promise<{ ok: boolean; status: number; data: Json }> {
  let res: Response;
  try { res = await fetch(`/api${path}`, { credentials: 'same-origin', headers: { 'content-type': 'application/json' }, ...init }); }
  catch { return { ok: false, status: 0, data: null }; } // network error, e.g. the server is restarting after a deploy
  let data: Json = null; try { data = await res.json(); } catch { /* empty */ }
  return { ok: res.ok, status: res.status, data };
}
const fmtMap = (m: Record<string, number> | undefined) => (m && Object.keys(m).length ? Object.entries(m).map(([c, v]) => `${c} ${v.toFixed(2)}`).join(' · ') : '0');

const STATE_STYLE: Record<string, string> = { running: 'bg-teal-100 text-teal-900', scheduled: 'bg-ink-100 text-ink-800', idle: 'bg-ink-50 text-ink-700', waiting_dependency: 'bg-amber-100 text-ink-900', failed: 'bg-red-100 text-red-800', paused: 'bg-ink-200 text-ink-800', disabled: 'bg-ink-50 text-ink-400' };

function Login({ onDone }: { onDone: () => void }) {
  const [step, setStep] = useState<'pw' | 'enrol' | 'code'>('pw');
  const [err, setErr] = useState(''); const [otpauth, setOtpauth] = useState('');
  return (
    <div className="mx-auto max-w-sm px-4 py-16">
      <h1 className="text-2xl">Control centre sign-in</h1>
      {err && <p className="mt-3 text-sm text-danger" role="alert">{err}</p>}
      {step === 'pw' && (
        <form className="mt-6 space-y-3" onSubmit={async (e) => { e.preventDefault(); const f = new FormData(e.currentTarget);
          const r = await call('/auth/login', { method: 'POST', body: JSON.stringify({ email: f.get('email'), password: f.get('password') }) });
          if (!r.ok) return setErr(r.status === 401 ? 'Sign-in failed: email or password not recognised.' : r.status === 429 ? 'Too many attempts. Wait a minute and try again.' : r.status === 503 || !r.status ? 'The site is restarting after a deploy. Try again in a minute.' : `Sign-in failed (HTTP ${r.status}). Try again.`);
          setErr('');
          if (r.data.mfaEnrolmentRequired) { const e2 = await call('/auth/mfa/enrol', { method: 'POST' }); setOtpauth(e2.data?.otpauth ?? ''); setStep('enrol'); } else setStep('code'); }}>
          <label className="label" htmlFor="em">Email</label><input id="em" name="email" type="email" autoComplete="username" className="input" required />
          <label className="label" htmlFor="pw">Password</label><input id="pw" name="password" type="password" autoComplete="current-password" className="input" required />
          <button className="btn-primary w-full">Continue</button>
        </form>)}
      {step !== 'pw' && (
        <form className="mt-6 space-y-3" onSubmit={async (e) => { e.preventDefault(); const f = new FormData(e.currentTarget);
          const r = await call('/auth/mfa/verify', { method: 'POST', body: JSON.stringify({ code: f.get('code') }) });
          if (!r.ok) return setErr('That code did not work.'); onDone(); }}>
          {step === 'enrol' && <div className="text-sm"><p>Two-factor authentication is required for administrators. Add this key to an authenticator app (Google Authenticator, 1Password, Authy):</p><code className="mt-2 block break-all rounded bg-ink-50 p-2 text-xs">{otpauth}</code></div>}
          <label className="label" htmlFor="code">6-digit code</label><input id="code" name="code" inputMode="numeric" pattern="\d{6}" autoComplete="one-time-code" className="input" required />
          <button className="btn-primary w-full">Verify</button>
        </form>)}
    </div>
  );
}

function Overview({ d }: { d: Json }) {
  const c = d.catalogue, t = d.finance.today, m = d.finance.monthToDate;
  const tiles: [string, string | number][] = [
    ['Unique products', c.unique_products], ['Active offers', c.active_offers], ['New products today', c.new_products_today], ['Pending approvals', d.partners.pendingApprovals],
    ['Registered networks', d.partners.networksRegistered], ['Active merchants', d.partners.activeMerchants], ['Visits today', d.traffic.today.visits ?? 0], ['Visits this month', d.traffic.monthToDate.visits ?? 0], ['Page views this month', d.traffic.monthToDate.pageViews ?? 0], ['Top sources (month)', (d.traffic.monthToDate.visitSources ?? []).map((x: Json) => `${x.source} ${x.visits}`).join(' · ') || '—'],
    ['Our affiliates joined', d.affiliates?.joined ?? 0], ['Affiliates to pay now', fmtMap(d.affiliates?.due)], ['Partner store clicks (month)', d.traffic.monthToDate.affiliateClicks], ['Partner store conversion', d.traffic.monthToDate.affiliateConversionRate == null ? '—' : `${(d.traffic.monthToDate.affiliateConversionRate * 100).toFixed(1)}%`],
    ['Pending commissions (month)', fmtMap(m.commissionsPending)], ['Approved commissions (month)', fmtMap(m.commissionsApproved)], ['Received (verified)', fmtMap(m.verifiedCashReceived)],
    ['Direct sales (month)', fmtMap(m.directRevenue)], ['Digital sales (month)', fmtMap(m.digitalRevenue)], ['Expenses (month)', fmtMap(m.totalExpenses)], ['Refunds (month)', fmtMap(m.refunds)],
    ['Reversals (month)', fmtMap(m.commissionsReversed)], ['Operating profit (month)', fmtMap(m.operatingProfit)], ['AI spend today', `$${t.aiCostUsd.toFixed(2)}`],
    ['Agents', d.agents.totalAgents], ['Automation success (today)', d.agents.automationSuccessRate == null ? '—' : `${(d.agents.automationSuccessRate * 100).toFixed(0)}%`], ['Outstanding owner actions', d.ownerActions.outstanding],
  ];
  return (
    <div>
      <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">{tiles.map(([k, v]) => <li key={k} className="card py-3"><p className="text-xs text-ink-500">{k}</p><p className="mt-1 text-lg font-semibold tabular">{v}</p></li>)}</ul>
      <p className="mt-3 text-xs text-ink-500">{m.note} Synthetic test records excluded: {c.synthetic_products_excluded}.</p>
    </div>
  );
}

function Agents() {
  const [rows, setRows] = useState<Json[]>([]); const [logs, setLogs] = useState<{ code: string; data: Json } | null>(null); const [msg, setMsg] = useState('');
  const load = useCallback(async () => { const r = await call('/admin/agents'); if (r.ok) setRows(r.data); }, []);
  useEffect(() => { void load(); }, [load]);
  const act = async (code: string, path: string, body?: unknown, method = 'POST') => { const r = await call(`/admin/agents/${code}${path}`, { method, body: body ? JSON.stringify(body) : undefined }); setMsg(r.ok ? `${code}: done` : `${code}: ${r.data?.message ?? r.status}`); void load(); };
  return (
    <div>
      {msg && <p className="mb-2 text-sm" role="status">{msg}</p>}
      <div className="overflow-x-auto"><table className="w-full text-sm">
        <thead><tr className="text-left text-ink-500"><th className="p-2">Agent</th><th>State</th><th>Schedule</th><th>Last success</th><th>7d ok/fail</th><th>Cost today / limit</th><th>Actions</th></tr></thead>
        <tbody>{rows.map((a) => (
          <tr key={a.code} className="border-t border-ink-100 align-top">
            <td className="p-2"><strong>{a.code}</strong> {a.name}<p className="text-xs text-ink-500">{a.purpose}</p>{a.unmet_requirements?.length > 0 && <p className="text-xs text-ink-600">Waiting for: {a.unmet_requirements.join('; ')}</p>}</td>
            <td><span className={`rounded px-2 py-0.5 text-xs ${STATE_STYLE[a.state] ?? ''}`}>{a.state.replace('_', ' ')}</span></td>
            <td className="font-mono text-xs">{a.schedule}{a.timezone !== 'UTC' ? ` (${a.timezone})` : ''}</td>
            <td className="text-xs">{a.last_success_at ? new Date(a.last_success_at).toLocaleString() : '—'}</td>
            <td className="tabular">{a.ok_7d}/{a.failed_7d}</td>
            <td className="tabular text-xs">${a.cost_today_usd.toFixed(3)} / ${a.daily_cost_limit_usd.toFixed(2)}</td>
            <td className="space-x-1 whitespace-nowrap text-xs">
              {a.state !== 'disabled' && <button className="underline" onClick={() => act(a.code, '/run')}>Run now</button>}
              {a.state !== 'disabled' && (a.paused ? <button className="underline" onClick={() => act(a.code, '/resume')}>Resume</button> : <button className="underline" onClick={() => act(a.code, '/pause')}>Pause</button>)}
              <button className="underline" onClick={async () => { const r = await call(`/admin/agents/${a.code}/logs?limit=30`); setLogs({ code: a.code, data: r.data }); }}>Logs</button>
              <button className="underline" onClick={() => { const s = prompt(`Cron schedule for ${a.code}`, a.schedule); if (s) void act(a.code, '', { schedule: s }, 'PATCH'); }}>Schedule</button>
              <button className="underline" onClick={() => { const s = prompt(`Daily cost limit (USD) for ${a.code}`, String(a.daily_cost_limit_usd)); if (s != null && s !== '') void act(a.code, '', { dailyCostLimitUsd: Number(s) }, 'PATCH'); }}>Budget</button>
              <button className="underline" onClick={() => { const s = prompt(`Permissions for ${a.code} (comma-separated; you can only remove)`, a.permissions.join(',')); if (s != null) void act(a.code, '', { permissions: s.split(',').map((x) => x.trim()).filter(Boolean) }, 'PATCH'); }}>Permissions</button>
            </td>
          </tr>))}</tbody>
      </table></div>
      {logs && <div className="card mt-4"><h3 className="text-base">Logs: {logs.code}</h3><pre className="mt-2 max-h-96 overflow-auto text-xs">{JSON.stringify(logs.data, null, 2)}</pre></div>}
    </div>
  );
}

function OwnerActions() {
  const [rows, setRows] = useState<Json[]>([]);
  const load = useCallback(async () => { const r = await call('/admin/owner-actions?status=open'); if (r.ok) setRows(r.data); }, []);
  useEffect(() => { void load(); }, [load]);
  const set = async (id: string, status: string) => { await call(`/admin/owner-actions/${id}`, { method: 'PATCH', body: JSON.stringify({ status }) }); void load(); };
  if (!rows.length) return <p className="text-sm text-ink-600">Nothing needs you right now.</p>;
  return (
    <ul className="space-y-3">{rows.map((a) => (
      <li key={a.id} className="card">
        <div className="flex justify-between gap-4"><h3 className="text-base">{a.title}</h3><span className={`rounded px-2 py-0.5 text-xs ${a.urgency === 'normal' ? 'bg-ink-50' : 'bg-amber-100'}`}>{a.urgency}</span></div>
        <dl className="mt-2 grid gap-1 text-sm sm:grid-cols-[180px_1fr]">
          <dt className="text-ink-500">Why</dt><dd>{a.reason}</dd>
          <dt className="text-ink-500">Service</dt><dd>{a.service}</dd>
          {a.official_link && <><dt className="text-ink-500">Official link</dt><dd><a className="text-teal-700 underline" href={a.official_link} target="_blank" rel="noopener noreferrer">{a.official_link}</a></dd></>}
          {a.information_needed && <><dt className="text-ink-500">Information needed</dt><dd>{a.information_needed}</dd></>}
          {a.commercial_consequence && <><dt className="text-ink-500">If not done</dt><dd>{a.commercial_consequence}</dd></>}
          {a.recommended_response && <><dt className="text-ink-500">Recommended</dt><dd>{a.recommended_response}</dd></>}
          {a.continuation?.agent && <><dt className="text-ink-500">After you finish</dt><dd>Agent {a.continuation.agent} resumes automatically</dd></>}
        </dl>
        <div className="mt-3 flex gap-2"><button className="btn-primary" onClick={() => set(a.id, 'done')}>Mark done</button><button className="btn-ghost" onClick={() => set(a.id, 'dismissed')}>Dismiss</button></div>
      </li>))}</ul>
  );
}

function Failed() {
  const [rows, setRows] = useState<Json[]>([]); const [msg, setMsg] = useState('');
  const load = useCallback(async () => { const r = await call('/admin/runs/failed'); if (r.ok) setRows(r.data); }, []);
  useEffect(() => { void load(); }, [load]);
  if (!rows.length) return <p className="text-sm text-ink-600">No failed tasks.</p>;
  return (<div>{msg && <p className="text-sm" role="status">{msg}</p>}<table className="w-full text-sm"><tbody>{rows.map((r) => (
    <tr key={r.id} className="border-t border-ink-100"><td className="p-2">{r.agent_code} {r.name}</td><td className="text-xs">{new Date(r.started_at).toLocaleString()}</td><td className="text-xs text-danger">{r.error}</td>
      <td><button className="underline text-xs" onClick={async () => { const x = await call(`/admin/runs/${r.id}/retry`, { method: 'POST' }); setMsg(x.ok ? 'Retry queued' : 'Retry failed'); }}>Retry</button></td></tr>))}</tbody></table></div>);
}

function Reports() {
  const [rows, setRows] = useState<Json[]>([]);
  useEffect(() => { void call('/admin/reports/daily?limit=14').then((r) => r.ok && setRows(r.data)); }, []);
  if (!rows.length) return <p className="text-sm text-ink-600">The first daily report is generated at 08:00 IST.</p>;
  return <ul className="space-y-3">{rows.map((r) => <li key={r.period_start} className="card"><h3 className="text-base">Daily report {r.period_start.slice(0, 10)}</h3><pre className="mt-2 max-h-80 overflow-auto text-xs">{JSON.stringify(r.report, null, 2)}</pre></li>)}</ul>;
}

const READINESS: [string, string][] = [
  ['supplierOrderingVerified', 'Supplier ordering tested end to end'],
  ['returnResponsibilityEstablished', 'Returns and refunds responsibility agreed'],
  ['taxRequirementsAddressed', 'Tax / GST requirements handled'],
  ['fundingLimitsConfigured', 'Funding limits set'],
];
/** S7.6 direct-sale gate: items only the owner can confirm. Saved through PATCH /admin/settings/direct_sale_readiness. */
function DirectSaleReadiness({ initial }: { initial: Json }) {
  const [v, setV] = useState<Json>({ supplierOrderingVerified: false, returnResponsibilityEstablished: false, taxRequirementsAddressed: false, fundingLimitsConfigured: false, maxOrderValueUsd: 0, ...(initial ?? {}) });
  const [msg, setMsg] = useState('');
  return (<form className="card space-y-2" onSubmit={async (e) => { e.preventDefault(); const r = await call('/admin/settings/direct_sale_readiness', { method: 'PATCH', body: JSON.stringify({ ...v, maxOrderValueUsd: Number(v.maxOrderValueUsd) }) }); setMsg(r.ok ? 'Saved' : `Not saved (${r.status})`); }}>
    <h3 className="text-base">Direct sales readiness (dropshipping)</h3>
    <p className="text-xs text-ink-600">Checkout opens only when all of these are confirmed, DROPSHIPPING_ENABLED is on, PayPal keys are set and the country is enabled.</p>
    {READINESS.map(([k, label]) => <label key={k} className="flex items-center gap-2 text-sm"><input type="checkbox" checked={!!v[k]} onChange={(e) => setV({ ...v, [k]: e.target.checked })} />{label}</label>)}
    <label className="label" htmlFor="maxo">Maximum order value (USD)</label>
    <input id="maxo" type="number" min={0} max={100000} className="input" value={v.maxOrderValueUsd} onChange={(e) => setV({ ...v, maxOrderValueUsd: e.target.value })} />
    <button className="btn-primary">Save</button>{msg && <span className="ml-2 text-sm">{msg}</span>}
  </form>);
}

function Countries() {
  const [rows, setRows] = useState<Json[]>([]);
  const load = useCallback(() => void call('/admin/countries').then((r) => r.ok && setRows(r.data)), []);
  useEffect(load, [load]);
  return (<div className="card"><h3 className="text-base">Direct sales by country</h3>
    <p className="text-xs text-ink-600">India uses BillDesk (not built until approval); PayPal serves buyers outside India.</p>
    <ul className="mt-2 max-h-72 overflow-auto text-sm">{rows.map((c) => <li key={c.code} className="flex items-center justify-between py-1"><span>{c.name} ({c.currency_code})</span>
      <input type="checkbox" aria-label={`Direct sales in ${c.name}`} checked={c.direct_sales_enabled} onChange={async (e) => { await call(`/admin/countries/${c.code}`, { method: 'PATCH', body: JSON.stringify({ directSalesEnabled: e.target.checked }) }); load(); }} /></li>)}</ul>
  </div>);
}

/** Runs the PayPal sandbox self-test on the server (AC23). Shows each step's real result. */
function PayPalTest() {
  const [r, setR] = useState<Json>(null); const [busy, setBusy] = useState(false);
  return (<div className="card space-y-2"><h3 className="text-base">PayPal sandbox</h3>
    <p className="text-xs text-ink-600">Checks the keys, creates an unapproved USD 1.00 sandbox order, and checks the webhook. No money moves.</p>
    <button className="btn-primary" disabled={busy} onClick={async () => { setBusy(true); const x = await call('/admin/payments/paypal/selftest', { method: 'POST' }); setR(x.data ?? { ok: false, steps: [{ step: 'request', ok: false, detail: `HTTP ${x.status}` }] }); setBusy(false); }}>{busy ? 'Testing…' : 'Test PayPal sandbox'}</button>
    {r && <ul className="text-sm">{r.steps?.map((s: Json) => <li key={s.step}>{s.ok ? '✓' : '✗'} {s.step}{s.detail ? `: ${s.detail}` : ''}</li>)}</ul>}
  </div>);
}

function EmailTest() {
  const [r, setR] = useState<Json>(null); const [busy, setBusy] = useState(false);
  return (<div className="card space-y-2"><h3 className="text-base">Email (Hostinger SMTP)</h3>
    <p className="text-xs text-ink-600">Signs in to the mailbox, sends one test message to it, and checks the SPF, DKIM and DMARC records that keep mail out of spam.</p>
    <button className="btn-primary" disabled={busy} onClick={async () => { setBusy(true); const x = await call('/admin/email/selftest', { method: 'POST' }); setR(x.data ?? { ok: false, steps: [{ step: 'request', ok: false, detail: `HTTP ${x.status}` }] }); setBusy(false); }}>{busy ? 'Testing…' : 'Test email'}</button>
    {r && <ul className="text-sm">{r.steps?.map((s: Json) => <li key={s.step} className="break-all">{s.ok ? '✓' : '✗'} {s.step}{s.detail ? `: ${s.detail}` : ''}</li>)}</ul>}
  </div>);
}

function SupplierTest({ code, name, env, hint }: { code: string; name: string; env: string; hint: string }) {
  const [r, setR] = useState<Json>(null); const [busy, setBusy] = useState(false);
  return (<div className="card space-y-2"><h3 className="text-base">{name} (supplier)</h3>
    <p className="text-xs text-ink-600">Signs in with {env}, reads your products with our cost and delivery cost, then saves the supplier and its product feed. {hint} Products import only while DROPSHIPPING_ENABLED=true; no orders are placed.</p>
    <button className="btn-primary" disabled={busy} onClick={async () => { setBusy(true); const x = await call(`/admin/suppliers/${code}/selftest`, { method: 'POST' }); setR(x.data ?? { ok: false, steps: [{ step: 'request', ok: false, detail: `HTTP ${x.status}` }] }); setBusy(false); }}>{busy ? 'Testing…' : `Test ${name}`}</button>
    {r && <ul className="text-sm">{r.steps?.map((s: Json) => <li key={s.step} className="break-all">{s.ok ? '✓' : '✗'} {s.step}{s.detail ? `: ${s.detail}` : ''}</li>)}</ul>}
  </div>);
}

function AdmitadTest() {
  const [r, setR] = useState<Json>(null); const [busy, setBusy] = useState(false);
  return (<div className="card space-y-2"><h3 className="text-base">Admitad (affiliate network)</h3>
    <p className="text-xs text-ink-600">Signs in with the API credentials, finds the BuySense ad space, saves every connected programme with its tracking-link template, and reads recent actions. Also runs every 6 hours.</p>
    <button className="btn-primary" disabled={busy} onClick={async () => { setBusy(true); const x = await call('/admin/affiliate/admitad/selftest', { method: 'POST' }); setR(x.data ?? { ok: false, steps: [{ step: 'request', ok: false, detail: `HTTP ${x.status}` }] }); setBusy(false); }}>{busy ? 'Testing…' : 'Test and sync Admitad'}</button>
    {r && <ul className="text-sm">{r.steps?.map((s: Json) => <li key={s.step} className="break-all">{s.ok ? '✓' : '✗'} {s.step}{s.detail ? `: ${s.detail}` : ''}</li>)}</ul>}
  </div>);
}

function AwinTest() {
  const [r, setR] = useState<Json>(null); const [busy, setBusy] = useState(false);
  return (<div className="card space-y-2"><h3 className="text-base">Awin (affiliate network)</h3>
    <p className="text-xs text-ink-600">Reads your joined advertisers and saves each as a programme with its tracking-link template, checks transactions, and registers joined advertisers' product feeds. Also runs every 6 hours.</p>
    <button className="btn-primary" disabled={busy} onClick={async () => { setBusy(true); const x = await call('/admin/affiliate/awin/selftest', { method: 'POST' }); setR(x.data ?? { ok: false, steps: [{ step: 'request', ok: false, detail: `HTTP ${x.status}` }] }); setBusy(false); }}>{busy ? 'Testing…' : 'Test and sync Awin'}</button>
    {r && <ul className="text-sm">{r.steps?.map((s: Json) => <li key={s.step} className="break-all">{s.ok ? '✓' : '✗'} {s.step}{s.detail ? `: ${s.detail}` : ''}</li>)}</ul>}
  </div>);
}

function CuelinksTest() {
  const [r, setR] = useState<Json>(null); const [busy, setBusy] = useState(false);
  return (<div className="card space-y-2"><h3 className="text-base">Cuelinks (affiliate network)</h3>
    <p className="text-xs text-ink-600">Signs in with the API key, searches campaigns, converts one sample link and reads recent transactions. On success the Cuelinks programme is marked integrated, so product links and commission sync start.</p>
    <button className="btn-primary" disabled={busy} onClick={async () => { setBusy(true); const x = await call('/admin/affiliate/cuelinks/selftest', { method: 'POST' }); setR(x.data ?? { ok: false, steps: [{ step: 'request', ok: false, detail: `HTTP ${x.status}` }] }); setBusy(false); }}>{busy ? 'Testing…' : 'Test Cuelinks'}</button>
    {r && <ul className="text-sm">{r.steps?.map((s: Json) => <li key={s.step} className="break-all">{s.ok ? '✓' : '✗'} {s.step}{s.detail ? `: ${s.detail}` : ''}</li>)}</ul>}
  </div>);
}

function alertText(form: HTMLFormElement, t: string) { const el = form.querySelector('[data-msg]'); if (el) el.textContent = t; }

function LaunchStatus() {
  const [d, setD] = useState<Json>(null);
  useEffect(() => { void call('/admin/launch-status').then((r) => r.ok && setD(r.data)); }, []);
  if (!d) return null;
  return (<div className="card space-y-2 md:col-span-2"><h3 className="text-base">Launch status (this deploy)</h3>
    <ul className="grid gap-1 text-sm md:grid-cols-2">{d.checks.map((c: Json) => <li key={c.item}>{c.ok ? '✓' : '✗'} {c.item}{c.note ? <span className="text-xs text-ink-600"> ({c.note})</span> : null}</li>)}</ul>
    <p className="text-xs text-ink-600">Live offers: {d.offers.live_affiliate_offers} affiliate, {d.offers.live_direct_offers} direct ({d.offers.unpriced_direct_offers} supplier offers waiting for a price). Feeds: {d.feeds.total - d.feeds.never_run} of {d.feeds.total} have run.</p>
  </div>);
}

function Settings() {
  const [d, setD] = useState<Json>(null); const [err, setErr] = useState<string | null>(null);
  const load = useCallback(() => { setErr(null); void call('/admin/settings').then((r) => r.ok ? setD(r.data) : setErr(r.status ? `HTTP ${r.status}` : 'server not reachable (it may be restarting after a deploy)')); }, []);
  useEffect(load, [load]);
  if (err) return (<div className="card space-y-2" role="alert"><p className="text-sm">Settings could not load: {err}.</p><button className="btn-primary" onClick={load}>Try again</button></div>);
  if (!d) return <p className="text-sm text-ink-600">Loading settings…</p>;
  return (<div className="grid gap-4 md:grid-cols-2">
    <div className="card"><h3 className="text-base">Budgets</h3><ul className="mt-2 text-sm">{d.budgets.map((b: Json) => <li key={b.key} className="flex justify-between py-1"><span>{b.key}</span><span className="tabular">{b.currency_code} {b.amount}</span></li>)}</ul></div>
    <LaunchStatus />
    <EmailTest /><PayPalTest /><CuelinksTest /><AwinTest /><AdmitadTest />
    <SupplierTest code="cj" name="CJdropshipping" env="CJ_API_KEY" hint={'Only products you added to "My Products" in CJ are imported.'} />
    <SupplierTest code="printful" name="Printful" env="PRINTFUL_API_TOKEN" hint="Imports the products in the store the token belongs to." />
    <SupplierTest code="printify" name="Printify" env="PRINTIFY_API_TOKEN" hint="Imports the products in your API shop (set PRINTIFY_SHOP_ID if you have several shops)." />
    <Countries />
    <DirectSaleReadiness initial={d.settings.find((x: Json) => x.key === 'direct_sale_readiness')?.value} />
    <div className="card"><h3 className="text-base">Targets (objectives, not guarantees)</h3><ul className="mt-2 text-sm">{d.targets.map((b: Json) => <li key={b.key} className="flex items-center justify-between gap-2 py-1"><span>{b.key}{b.key === 'publish_threshold' ? ' (products scoring at least this go live)' : ''}</span>
      <form className="flex items-center gap-1" onSubmit={async (e) => { e.preventDefault(); const v = Number(new FormData(e.currentTarget).get('v')); const r = await call(`/admin/targets/${b.key}`, { method: 'PATCH', body: JSON.stringify({ value: v }) }); if (!r.ok) alertText(e.currentTarget, `Not saved (HTTP ${r.status})`); else alertText(e.currentTarget, 'Saved'); }}>
        <input name="v" type="number" step="any" min="0" defaultValue={b.value} className="input w-28 tabular" aria-label={b.key} /><span className="text-xs">{b.unit}</span><button className="btn-secondary text-xs">Save</button><span className="text-xs" data-msg /></form></li>)}</ul></div>
  </div>);
}

/** S8 product feeds: register owner-authorised feeds; the Product Discovery agent (A06) imports them. */
function Orders() {
  const [rows, setRows] = useState<Json[] | null>(null); const [err, setErr] = useState('');
  const [suppliers, setSuppliers] = useState<Json[]>([]); const [addr, setAddr] = useState<Record<string, Json>>({}); const [msg, setMsg] = useState<Record<string, string>>({});
  const load = useCallback(() => { void call('/admin/orders').then((r) => r.ok ? setRows(r.data) : setErr(`HTTP ${r.status}`)); void call('/admin/partners/suppliers').then((r) => r.ok && setSuppliers(r.data.filter((s: Json) => s.api_available || s.status === 'verified' || s.status === 'active'))); }, []);
  useEffect(load, [load]);
  if (err) return <p className="text-sm">Orders could not load: {err}</p>;
  if (!rows) return <p className="text-sm text-ink-600">Loading orders…</p>;
  const testBox = (<form className="card flex flex-wrap items-end gap-2 text-sm" onSubmit={(e) => { e.preventDefault(); const v = String(new FormData(e.currentTarget).get('offer') ?? '').trim(); const id = v.match(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/)?.[0]; if (id) window.open(`/checkout?offer=${id}&test=1`, '_blank'); }}>
    <label className="text-xs">Sandbox test purchase (checklist 1): offer ID or a /checkout?offer= link<input name="offer" className="input" required placeholder="offer id" /></label>
    <button className="btn-secondary">Open test checkout</button>
    <p className="w-full text-xs text-ink-600">Works only while PayPal is in sandbox mode and only for you. The order is marked TEST: confirmation email is sent, nothing is fulfilled or counted as revenue.</p></form>);
  if (!rows.length) return <div className="space-y-4">{testBox}<div className="card text-sm">No paid orders yet. Each paid order appears here and in Owner actions. Automatic supplier ordering is off: you place the order with the supplier, then record it here.</div></div>;
  const post = async (id: string, path: string, body: Json) => { const r = await call(`/admin/orders/${id}/${path}`, { method: 'POST', body: JSON.stringify(body) }); setMsg((m) => ({ ...m, [id]: r.ok ? `Saved${r.data?.email ? ` (customer email: ${r.data.email})` : ''}${r.data?.note ? `. ${r.data.note}` : ''}` : `Failed: ${r.data?.message ?? `HTTP ${r.status}`}` })); if (r.ok) load(); };
  return (<div className="space-y-4">{testBox}{rows.map((o) => {
    const ref = o.id.slice(0, 8).toUpperCase();
    return (<div key={o.id} className="card space-y-2 text-sm">
      <div className="flex flex-wrap justify-between gap-2"><strong>Order {ref}</strong><span>{o.status.replace(/_/g, ' ')} · {o.currency_code} {o.total.toFixed(2)} · {o.payment_mode}{o.is_synthetic ? ' · TEST' : ''}</span></div>
      <p className="text-xs text-ink-600">{o.email} · ship to {o.country_code} · paid {o.paid_at ? new Date(o.paid_at).toLocaleString() : '—'}</p>
      <ul className="list-disc pl-5">{o.lines.map((l: Json) => <li key={l.id}>{l.title} × {l.quantity} — sold {o.currency_code} {l.unit_price.toFixed(2)}; supplier {l.supplier_name ?? '—'} item {l.source_product_id}{l.supplier_cost != null ? `, our cost $${l.supplier_cost.toFixed(2)} + delivery $${(l.supplier_shipping ?? 0).toFixed(2)}` : ''} {l.destination_url && <a className="underline" href={l.destination_url} target="_blank" rel="noreferrer">open at supplier</a>}</li>)}</ul>
      {addr[o.id] ? <pre className="whitespace-pre-wrap rounded bg-ink-50 p-2 text-xs">{[addr[o.id].name, addr[o.id].line1, addr[o.id].line2, `${addr[o.id].city} ${addr[o.id].region ?? ''} ${addr[o.id].postalCode}`, addr[o.id].country].filter(Boolean).join('\n')}</pre>
        : <button className="btn-secondary" onClick={async () => { const r = await call(`/admin/orders/${o.id}/address`); if (r.ok) setAddr((a) => ({ ...a, [o.id]: r.data })); }}>Show shipping address</button>}
      {o.supplier_orders.map((so: Json) => <p key={so.id} className="text-xs">Supplier order at {so.supplier}: {so.reference} ({so.status}{so.cost != null ? `, cost ${so.currency} ${Number(so.cost).toFixed(2)}` : ''}){(so.tracking ?? []).map((t: Json) => ` · ${t.carrier} ${t.number}`).join('')}</p>)}
      {['paid', 'fulfilment_pending', 'forwarded'].includes(o.status) && <form className="flex flex-wrap items-end gap-2" onSubmit={(e) => { e.preventDefault(); const f = new FormData(e.currentTarget); void post(o.id, 'supplier-order', { supplierId: f.get('supplier'), reference: String(f.get('reference')), cost: Number(f.get('cost')), currency: 'USD' }); }}>
        <label className="text-xs">Supplier<select name="supplier" className="input" required>{suppliers.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</select></label>
        <label className="text-xs">Supplier order no.<input name="reference" className="input" required minLength={2} /></label>
        <label className="text-xs">Paid to supplier (USD)<input name="cost" type="number" step="0.01" min="0" className="input" required /></label>
        <button className="btn-primary">Record supplier order</button></form>}
      {o.supplier_orders.length > 0 && ['forwarded', 'shipped'].includes(o.status) && <form className="flex flex-wrap items-end gap-2" onSubmit={(e) => { e.preventDefault(); const f = new FormData(e.currentTarget); const url = String(f.get('url') || ''); void post(o.id, 'tracking', { supplierOrderId: f.get('so'), carrier: String(f.get('carrier')), trackingNumber: String(f.get('number')), ...(url ? { trackingUrl: url } : {}) }); }}>
        <select name="so" className="input">{o.supplier_orders.map((so: Json) => <option key={so.id} value={so.id}>{so.supplier} {so.reference}</option>)}</select>
        <label className="text-xs">Carrier<input name="carrier" className="input" required placeholder="USPS, YunExpress…" /></label>
        <label className="text-xs">Tracking no.<input name="number" className="input" required /></label>
        <label className="text-xs">Tracking link (optional)<input name="url" type="url" className="input" placeholder="https://…" /></label>
        <button className="btn-primary">Add tracking and email customer</button></form>}
      <div className="flex flex-wrap gap-2">
        {['shipped', 'forwarded'].includes(o.status) && <button className="btn-secondary" onClick={() => void post(o.id, 'status', { status: 'delivered' })}>Mark delivered</button>}
        {['paid', 'fulfilment_pending', 'forwarded', 'shipped', 'delivered'].includes(o.status) && <button className="btn-secondary" onClick={() => void post(o.id, 'status', { status: 'refund_pending' })}>Start refund</button>}
      </div>
      {msg[o.id] && <p className="text-xs" role="status">{msg[o.id]}</p>}
    </div>);
  })}</div>);
}

function Feeds() {
  const [rows, setRows] = useState<Json[]>([]); const [msg, setMsg] = useState(''); const [progs, setProgs] = useState<Json[]>([]);
  useEffect(() => void call('/admin/partners/programmes').then((r) => r.ok && setProgs(r.data.filter((p: Json) => p.status !== 'research_candidate'))), []);
  const load = useCallback(() => void call('/admin/feeds').then((r) => r.ok && setRows(r.data)), []);
  useEffect(load, [load]);
  return (<div className="space-y-4">
    <div className="card overflow-x-auto"><h3 className="text-base">Registered feeds</h3>
      {!rows.length ? <p className="text-sm text-ink-600">No feeds yet. Add one below once a programme or supplier gives you a feed URL.</p> :
      <table className="mt-2 w-full text-sm"><thead><tr className="text-left"><th>Name</th><th>Model</th><th>Market</th><th>Last run</th><th>Last batch</th><th>On</th></tr></thead><tbody>
        {rows.map((f) => <tr key={f.id} className="border-t border-ink-100"><td>{f.name}<div className="text-xs text-ink-500">{f.merchant_name}</div></td><td>{f.model}</td><td>{f.country_code} {f.default_currency}</td>
          <td className="text-xs">{f.last_run_at ? new Date(f.last_run_at).toLocaleString() : 'never'}<div>{f.last_status}</div></td>
          <td className="text-xs">{f.rows_seen != null ? `${f.rows_seen} seen · ${f.rows_created} new · ${f.rows_updated} updated · ${f.rows_rejected} rejected` : '—'}</td>
          <td><input type="checkbox" aria-label={`Enable ${f.name}`} checked={f.enabled} onChange={async (e) => { await call(`/admin/feeds/${f.id}`, { method: 'PATCH', body: JSON.stringify({ enabled: e.target.checked }) }); load(); }} /></td></tr>)}
      </tbody></table>}
      <button className="btn-ghost mt-3" onClick={async () => { const r = await call('/admin/agents/A06/run', { method: 'POST' }); setMsg(r.ok ? 'Import queued; it runs on the next agent tick.' : `Not queued (${r.status})`); }}>Import all feeds now</button>
      {msg && <span className="ml-2 text-sm">{msg}</span>}
    </div>
    <form className="card grid gap-2 md:grid-cols-2" onSubmit={async (e) => {
      e.preventDefault(); const f = new FormData(e.currentTarget); const g = (k: string) => String(f.get(k) ?? '').trim();
      const body: Json = { name: g('name'), merchantName: g('merchant'), model: g('model'), format: g('format'), url: g('url'), country: g('country').toUpperCase(), currency: g('currency').toUpperCase(),
        linksAreTracked: f.get('tracked') === 'on', usageAuthorisation: g('auth'), maxRowsPerRun: Number(g('max') || 2000) };
      if (g('authEnv')) body.authHeaderEnv = g('authEnv'); if (g('images')) body.imageUsageRights = g('images'); if (g('commission')) body.defaultCommissionRate = Number(g('commission')) / 100; if (g('jsonPath')) body.jsonPath = g('jsonPath'); if (g('programme')) body.programmeId = g('programme');
      const r = await call('/admin/feeds', { method: 'POST', body: JSON.stringify(body) });
      setMsg(r.ok ? 'Feed added.' : `Not added: ${r.data?.message ?? r.status}`); if (r.ok) { (e.target as HTMLFormElement).reset(); load(); }
    }}>
      <h3 className="text-base md:col-span-2">Add a feed</h3>
      <input name="name" required placeholder="Name (e.g. awin-acme-uk)" className="input" />
      <input name="merchant" required placeholder="Merchant or supplier name" className="input" />
      <select name="model" className="input" defaultValue="affiliate">{['affiliate', 'software_affiliate', 'dropship', 'print_on_demand', 'digital', 'lead_gen'].map((m) => <option key={m}>{m}</option>)}</select>
      <select name="format" className="input" defaultValue="csv">{['csv', 'xml', 'json'].map((m) => <option key={m}>{m}</option>)}</select>
      <input name="url" required type="url" placeholder="https://… feed URL" className="input md:col-span-2" />
      <input name="country" required maxLength={2} placeholder="Market (GB, US…)" className="input" />
      <input name="currency" required maxLength={3} placeholder="Currency (GBP, USD…)" className="input" />
      <input name="authEnv" placeholder="Auth header env var (FEED_…), optional" className="input" />
      <input name="jsonPath" placeholder="JSON path to items, optional" className="input" />
      <input name="commission" type="number" step="0.1" min={0} max={99} placeholder="Commission %, optional" className="input" />
      <input name="max" type="number" min={1} max={100000} placeholder="Rows per run (2000)" className="input" />
      <textarea name="auth" required minLength={10} placeholder="What authorises us to use this feed? (programme or contract terms)" className="input md:col-span-2" />
      <input name="images" placeholder="Image usage rights (leave empty to skip images)" className="input md:col-span-2" />
      <select name="programme" className="input md:col-span-2" defaultValue=""><option value="">Affiliate programme (optional; links offers to its status and link template)</option>{progs.map((p) => <option key={p.id} value={p.id}>{p.name} ({p.status})</option>)}</select>
      <label className="flex items-center gap-2 text-sm md:col-span-2"><input name="tracked" type="checkbox" /> Product links in this feed already carry our affiliate tracking</label>
      <button className="btn-primary md:col-span-2">Add feed</button>
    </form>
  </div>);
}

const PROGRAMME_STATUSES = ['research_candidate', 'verifying', 'eligible', 'ineligible', 'ready_to_apply', 'awaiting_owner', 'applied', 'pending', 'provisional', 'approved', 'rejected', 'integrated', 'suspended'];

function ProgrammeTools({ p, onChange }: { p: Json; onChange: () => void }) {
  const [tpls, setTpls] = useState<Json[]>([]); const [msg, setMsg] = useState('');
  const load = useCallback(() => void call(`/admin/partners/programmes/${p.id}/templates`).then((r) => r.ok && setTpls(r.data)), [p.id]);
  useEffect(load, [load]);
  const live = ['approved', 'integrated', 'provisional'].includes(p.status);
  return (<div className="mt-2 grid gap-3 rounded bg-ink-50 p-3 text-sm md:grid-cols-2">
    <div>
      <h4 className="font-medium">Link templates</h4>
      {!tpls.length ? <p className="text-ink-600">None yet. Offers without tracked links stay hidden.</p> :
        <ul className="mt-1 space-y-1">{tpls.map((t) => <li key={t.id} className="break-all"><b>{t.country_code ?? 'All markets'}</b>: {t.template} <span className="text-ink-500">· hosts {t.allowed_hosts.join(', ')}{t.publisher_id_ref ? ` · id from ${t.publisher_id_ref}` : ''}{Object.keys(t.append_params ?? {}).length ? ` · adds ${Object.keys(t.append_params).join(', ')}` : ''}</span></li>)}</ul>}
      <form className="mt-2 grid gap-1" onSubmit={async (e) => {
        e.preventDefault(); const f = new FormData(e.currentTarget); const g = (k: string) => String(f.get(k) ?? '').trim();
        const body: Json = { template: g('template'), allowedHosts: g('hosts').split(/[\s,]+/).filter(Boolean).map((h) => h.toLowerCase()) };
        if (g('country')) body.country = g('country').toUpperCase(); if (g('ref')) body.publisherIdRef = g('ref');
        if (g('tagParam')) body.appendParams = { [g('tagParam')]: '{publisherId}' };
        const r = await call(`/admin/partners/programmes/${p.id}/templates`, { method: 'POST', body: JSON.stringify(body) });
        setMsg(r.ok ? 'Template saved. Links are built on the next Affiliate Link Management run.' : `Not saved: ${r.data?.message ?? r.status}`); if (r.ok) load();
      }}>
        <input name="template" required placeholder="https://network…?id={publisherId}&url={encodedUrl}" className="input" />
        <input name="hosts" required placeholder="Merchant hosts (acme.com, shop.acme.com)" className="input" />
        <div className="flex gap-1"><input name="country" maxLength={2} placeholder="Market (blank = all)" className="input" /><input name="ref" placeholder="Publisher id env var (AFF_…)" className="input" /></div>
        <input name="tagParam" pattern="[A-Za-z0-9_.-]{1,40}" placeholder="Id parameter added to the product URL (e.g. tag for Amazon; leave blank for network templates)" className="input" />
        <button className="btn-ghost">Save template</button>
      </form>
    </div>
    <div>
      <h4 className="font-medium">Commission report</h4>
      <p className="text-ink-600">{p.checks?.last_report_import_at ? `Last imported ${new Date(p.checks.last_report_import_at).toLocaleString()}` : 'Never imported.'} Export transactions as CSV from the network dashboard and upload it here. Network figures are the source of truth.</p>
      {live ? <input type="file" accept=".csv,text/csv" aria-label={`Commission report for ${p.name}`} className="mt-2 text-sm" onChange={async (e) => {
        const file = e.target.files?.[0]; if (!file) return;
        const res = await fetch(`/api/admin/partners/programmes/${p.id}/commissions`, { method: 'POST', credentials: 'same-origin', headers: { 'content-type': 'text/csv' }, body: await file.text() });
        const d = await res.json().catch(() => null);
        setMsg(res.ok ? `Imported ${d.rows} rows: ${d.inserted} new, ${d.updated} updated, ${d.unchanged} unchanged${d.refused ? `, ${d.refused} refused (already paid)` : ''}${d.errorCount ? `; ${d.errorCount} lines skipped (${d.errors.slice(0, 2).join('; ')})` : ''}.` : `Not imported: ${d?.message ?? res.status}`);
        e.target.value = ''; onChange();
      }} /> : <p className="mt-2 text-ink-500">Available once the programme is approved.</p>}
    </div>
    {msg && <p className="md:col-span-2">{msg}</p>}
  </div>);
}

function Programmes() {
  const [rows, setRows] = useState<Json[]>([]); const [msg, setMsg] = useState(''); const [open, setOpen] = useState<string | null>(null); const [all, setAll] = useState(false);
  const load = useCallback(() => void call('/admin/partners/programmes').then((r) => r.ok && setRows(r.data)), []);
  useEffect(load, [load]);
  const shown = all ? rows : rows.filter((p) => p.status !== 'research_candidate');
  return (<div className="space-y-4">
    <div className="card overflow-x-auto">
      <div className="flex items-center justify-between"><h3 className="text-base">Affiliate programmes</h3>
        <label className="text-sm"><input type="checkbox" checked={all} onChange={(e) => setAll(e.target.checked)} /> Show research candidates ({rows.filter((p) => p.status === 'research_candidate').length})</label></div>
      {!shown.length ? <p className="text-sm text-ink-600">No programmes you have applied to yet. Add one below when you apply, and set it to approved when the network approves you.</p> :
      <table className="mt-2 w-full text-sm"><thead><tr className="text-left"><th>Programme</th><th>Status</th><th>Commission</th><th></th></tr></thead><tbody>
        {shown.map((p) => <Fragment key={p.id}><tr className="border-t border-ink-100"><td>{p.name}<div className="text-xs text-ink-500">{p.kind}{p.countries?.length ? ` · ${p.countries.join(', ')}` : ''}</div></td>
          <td><select aria-label={`Status of ${p.name}`} className="input py-1" value={p.status} onChange={async (e) => { const r = await call(`/admin/partners/programmes/${p.id}`, { method: 'PATCH', body: JSON.stringify({ status: e.target.value }) }); setMsg(r.ok ? `${p.name}: ${e.target.value}` : `Not changed (${r.status})`); load(); }}>
            {PROGRAMME_STATUSES.map((s) => <option key={s}>{s}</option>)}</select></td>
          <td className="text-xs">{p.commission_desc ?? (p.commission_rate != null ? `${(Number(p.commission_rate) * 100).toFixed(1)}%` : '—')}</td>
          <td><button className="text-sm text-teal-700 underline" onClick={() => setOpen(open === p.id ? null : p.id)}>{open === p.id ? 'Close' : 'Links & reports'}</button></td></tr>
          {open === p.id && <tr><td colSpan={4}><ProgrammeTools p={p} onChange={load} /></td></tr>}</Fragment>)}
      </tbody></table>}
      {msg && <p className="mt-2 text-sm">{msg}</p>}
    </div>
    <form className="card grid gap-2 md:grid-cols-2" onSubmit={async (e) => {
      e.preventDefault(); const f = new FormData(e.currentTarget); const g = (k: string) => String(f.get(k) ?? '').trim();
      const body: Json = { name: g('name'), kind: g('kind'), status: g('status') };
      if (g('url')) body.programmeUrl = g('url'); if (g('countries')) body.countries = g('countries').toUpperCase().split(/[\s,]+/).filter(Boolean);
      if (g('commission')) body.commissionDesc = g('commission'); if (g('currency')) body.payoutCurrency = g('currency').toUpperCase();
      if (g('window')) body.attributionWindowDays = Number(g('window')); if (g('threshold')) body.payoutThreshold = Number(g('threshold'));
      const r = await call('/admin/partners/programmes', { method: 'POST', body: JSON.stringify(body) });
      setMsg(r.ok ? 'Programme added.' : `Not added: ${r.data?.message ?? r.status}`); if (r.ok) { (e.target as HTMLFormElement).reset(); load(); }
    }}>
      <h3 className="text-base md:col-span-2">Add a programme</h3>
      <input name="name" required placeholder="Name (e.g. Awin – Acme UK)" className="input" />
      <input name="url" type="url" placeholder="https://… programme page" className="input" />
      <select name="kind" className="input" defaultValue="network">{['network', 'software', 'digital', 'travel', 'direct'].map((m) => <option key={m}>{m}</option>)}</select>
      <select name="status" className="input" defaultValue="applied">{PROGRAMME_STATUSES.map((m) => <option key={m}>{m}</option>)}</select>
      <input name="countries" placeholder="Markets (GB, US, IN…)" className="input" />
      <input name="commission" placeholder="Commission terms (e.g. 5% on sales)" className="input" />
      <input name="window" type="number" min={0} max={365} placeholder="Cookie window (days)" className="input" />
      <div className="flex gap-1"><input name="threshold" type="number" min={0} placeholder="Payout threshold" className="input" /><input name="currency" maxLength={3} placeholder="Currency" className="input w-24" /></div>
      <button className="btn-primary md:col-span-2">Add programme</button>
    </form>
  </div>);
}

function Support() {
  const [status, setStatus] = useState('open'); const [rows, setRows] = useState<Json[]>([]); const [note, alertMsg] = useState('');
  const load = useCallback(() => void call(`/admin/support?status=${status}`).then((r) => r.ok && setRows(r.data)), [status]);
  useEffect(load, [load]);
  return (<div className="card">
    <div className="flex items-center justify-between"><h3 className="text-base">Customer enquiries</h3>
      <select aria-label="Show" className="input w-40 py-1" value={status} onChange={(e) => setStatus(e.target.value)}>{['open', 'escalated', 'answered', 'closed'].map((s) => <option key={s}>{s}</option>)}</select></div>
    <p className="mt-1 text-xs text-ink-500">Replies are sent from the business mailbox once email is set up (Settings → Test email). Drafts are built only from published policy; check them before sending.</p>
    {note && <p className="mt-1 text-sm text-danger">{note}</p>}
    {!rows.length ? <p className="mt-3 text-sm text-ink-600">Nothing here.</p> : <ul className="mt-3 space-y-4">{rows.map((e) => (
      <li key={e.id} className="border-t border-ink-100 pt-3 text-sm">
        <div className="flex flex-wrap justify-between gap-2"><b>{e.subject || '(no subject)'}</b><span className="text-xs text-ink-500">{e.email} · {new Date(e.created_at).toLocaleString()}{e.category ? ` · ${e.category}` : ''}</span></div>
        <p className="mt-1 whitespace-pre-line">{e.body}</p>
        {e.reply_draft && <div className="mt-2 rounded bg-ink-50 p-2"><div className="text-xs text-ink-500">Suggested reply</div>{e.reply_draft}</div>}
        {e.status !== 'answered' && <form className="mt-2 space-y-2" onSubmit={async (ev) => {
          ev.preventDefault(); const text = String(new FormData(ev.currentTarget).get('reply') ?? '');
          const r = await call(`/admin/support/${e.id}/reply`, { method: 'POST', body: JSON.stringify({ text }) });
          if (r.ok) load(); else alertMsg(r.data?.message ?? `Not sent (${r.status})`);
        }}><textarea name="reply" defaultValue={e.reply_draft ?? ''} rows={4} minLength={10} required className="input" aria-label={`Reply to ${e.email}`} /><button className="btn-primary">Send reply</button></form>}
        <div className="mt-2 flex flex-wrap gap-2">
          <a className="btn-ghost" href={`mailto:${e.email}?subject=${encodeURIComponent('Re: ' + (e.subject || 'your message'))}&body=${encodeURIComponent(e.reply_draft ?? '')}`}>Reply from my own mail app</a>
          {['answered', 'escalated', 'closed'].filter((s) => s !== e.status).map((s) => <button key={s} className="btn-ghost" onClick={async () => { await call(`/admin/support/${e.id}`, { method: 'PATCH', body: JSON.stringify({ status: s }) }); load(); }}>Mark {s}</button>)}
        </div>
      </li>))}</ul>}
  </div>);
}

const METRIC_LABEL: Record<string, string> = { sessions: 'Visits (cookie-free count)', product_views: 'Product page views', outbound_clicks: 'Clicks to shops', paid_orders: 'Paid orders', live_products: 'Live products' };
/** A61 Growth Agent: weekly targets set from real data (never typed in), progress, homepage picks and today's suggestions. */
function Growth() {
  const [d, setD] = useState<Json>(null); const [msg, setMsg] = useState('');
  const load = useCallback(() => void call('/admin/growth').then((r) => r.ok && setD(r.data)), []);
  useEffect(load, [load]);
  if (!d) return <p className="text-sm text-ink-600">Loading growth…</p>;
  const s = d.agent?.s ?? {};
  const rev = (d.monthly ?? []).find((m: Json) => m.metric === 'revenue_usd');
  return (<div className="space-y-4">
    {rev && (() => { const x = rev.detail ?? {}; const pct = rev.target ? Math.min(100, (100 * rev.actual) / rev.target) : 0; return <div className="card">
      <h3 className="text-base">Revenue target, {String(rev.month).slice(0, 7)}: ${rev.actual.toFixed(2)} of ${rev.target.toFixed(0)} ({pct.toFixed(1)}%)</h3>
      <div className="mt-2 h-2 w-full rounded bg-ink-100"><div className="h-2 rounded bg-teal-500" style={{ width: `${Math.max(pct, 0.5)}%` }} /></div>
      <p className="mt-2 text-sm">Commission approved ${Number(x.approvedCommissionUsd ?? 0).toFixed(2)} · pending ${Number(x.pendingCommissionUsd ?? 0).toFixed(2)} · direct-sale margin ${Number(x.directMarginUsd ?? 0).toFixed(2)} ({x.paidOrders ?? 0} paid orders)</p>
      <p className="text-sm">{x.daysLeft} days left: <b>${Number(x.neededPerDay ?? 0).toFixed(0)}/day needed</b>. Last 7 days: ${Number(x.runRatePerDay ?? 0).toFixed(2)}/day commission, {x.clicksLast7d ?? 0} clicks to shops. Projection at this pace: ${Number(x.projectedUsd ?? 0).toFixed(0)}.</p>
      <p className="mt-1 text-xs text-ink-500">Revenue = commission (pending + approved, not reversed) + margin on paid direct orders. Shop sales (GMV) are never counted. Updated {new Date(rev.updated_at).toLocaleString()}.{x.ordersWithoutCost ? ` ${x.ordersWithoutCost} orders lack a supplier cost and count as 0.` : ''}</p></div>; })()}
    <div className="card"><div className="flex flex-wrap items-center justify-between gap-2"><h3 className="text-base">This week’s targets {d.targets[0] ? `(week of ${String(d.targets[0].period_start).slice(0, 10)})` : ''}</h3>
      <button className="btn-ghost text-xs" onClick={async () => { const r = await call('/admin/agents/A61/run', { method: 'POST' }); setMsg(r.ok ? 'Growth Agent queued; refresh in a minute.' : `Not queued (${r.status})`); }}>Run Growth Agent now</button></div>
      {msg && <p className="text-xs">{msg}</p>}
      {!d.targets.length ? <p className="mt-2 text-sm text-ink-600">No targets yet. The Growth Agent sets them on its first run (every 6 hours) from last week’s real numbers.</p> :
      <table className="mt-2 w-full text-sm"><thead><tr className="text-left"><th>Metric</th><th>Last week</th><th>Target</th><th>So far</th><th>How the target was set</th></tr></thead><tbody>
        {d.targets.map((t: Json) => { const pct = t.target ? Math.min(100, Math.round((100 * t.actual) / t.target)) : 0; return <tr key={t.metric} className="border-t border-ink-100">
          <td>{METRIC_LABEL[t.metric] ?? t.metric}</td><td className="tabular">{t.baseline}</td><td className="tabular">{t.target}</td>
          <td><div className="tabular">{t.actual} ({pct}%)</div><div className="h-1.5 w-28 rounded bg-ink-100"><div className="h-1.5 rounded bg-teal-500" style={{ width: `${pct}%` }} /></div></td><td className="text-xs text-ink-600">{t.basis}</td></tr>; })}
      </tbody></table>}
    </div>
    <div className="card"><h3 className="text-base">Today’s suggestions for you</h3>
      {s.suggestions?.length ? <ol className="mt-2 list-decimal space-y-1 pl-5 text-sm">{s.suggestions.map((x: string, i: number) => <li key={i}>{x}</li>)}</ol> : <p className="text-sm text-ink-600">None yet.</p>}
      <p className="mt-2 text-xs text-ink-500">Last run {d.agent?.last_run_at ? new Date(d.agent.last_run_at).toLocaleString() : 'never'}{s.queued?.length ? ` · queued: ${s.queued.join(', ')}` : ''}{s.weakListings != null ? ` · weak listings: ${s.weakListings}` : ''}</p></div>
    <div className="card"><h3 className="text-base">Featured on the homepage ({d.featured.length})</h3>
      <p className="text-xs text-ink-500">Chosen on real price drops, availability, listing quality and shopper interest. Commission is never used.</p>
      <ol className="mt-2 list-decimal pl-5 text-sm">{d.featured.map((f: Json) => <li key={f.slug}><a className="underline" href={`/p/${f.slug}`} target="_blank" rel="noreferrer">{f.title}</a>{f.deal_pct ? ` · ${f.deal_pct}% below 30-day high` : ''}</li>)}</ol></div>
    <ShopFunnel />
    <OwnProductPages />
    <ProductReview />
  </div>);
}

/** Shop funnel (23 Dec): where shoppers stop between the product page and payment, with countries and searches. */
function ShopFunnel() {
  const [d, setD] = useState<Json>(null); const [days, setDays] = useState(30);
  useEffect(() => { setD(null); void call(`/admin/funnel?days=${days}`).then((r) => r.ok && setD(r.data)); }, [days]);
  if (!d) return <div className="card"><p className="text-sm text-ink-600">Loading shop funnel…</p></div>;
  const steps: [string, number][] = [['Product page views', d.productViews], ['Buy now clicks', d.buyNowClicks], ['Checkout opened', d.checkoutOpens],
    ['Checkout closed for their country', d.checkoutBlocked], ['Chat on WhatsApp clicks (all pages)', d.whatsappClicks ?? 0], ['Orders created (real)', d.orders.created], ['Paid', d.orders.paid]];
  const list = (rows: Json[], k: string, v: string) => rows.length ? <ol className="mt-1 list-decimal pl-5 text-sm">{rows.map((r: Json, i: number) => <li key={i}>{r[k]} <span className="text-ink-500">({r[v]})</span></li>)}</ol> : <p className="text-sm text-ink-600">None.</p>;
  return (<div className="card space-y-3">
    <div className="flex flex-wrap items-center justify-between gap-2"><h3 className="text-base">Shop funnel, last {d.days} days</h3>
      <select className="rounded border px-2 py-1 text-sm" value={days} onChange={(e) => setDays(Number(e.target.value))}>{[7, 14, 30, 90].map((n) => <option key={n} value={n}>{n} days</option>)}</select></div>
    <table className="w-full text-sm"><tbody>{steps.map(([k, v]) => <tr key={k} className="border-t border-ink-100"><td>{k}</td><td className="tabular text-right">{v}</td></tr>)}</tbody></table>
    <p className="text-xs text-ink-500">{d.note} Our own test orders left out: {d.orders.ourOwnTestsLeftOut}. Unpaid real orders: {d.orders.unpaid}.</p>
    <div className="grid gap-4 md:grid-cols-2">
      <div><h4 className="text-sm font-semibold">Checkout closed, by country</h4>{list(d.checkoutBlockedByCountry, 'country_code', 'n')}</div>
      <div><h4 className="text-sm font-semibold">Visits by country</h4>{list(d.visitsByCountry, 'country', 'visits')}</div>
      <div><h4 className="text-sm font-semibold">Top searches</h4>{list(d.topSearches, 'query', 'n')}</div>
      <div><h4 className="text-sm font-semibold">Searches with no results</h4>{list(d.zeroResultSearches, 'query', 'n')}</div>
    </div>
    <div><h4 className="text-sm font-semibold">Most viewed product pages</h4>
      {d.topProducts.length ? <table className="mt-1 w-full text-sm"><thead><tr className="text-left"><th>Product</th><th>Views</th><th>Type</th><th>Price</th><th>Viewers’ countries</th></tr></thead><tbody>
        {d.topProducts.map((p: Json) => <tr key={p.slug} className="border-t border-ink-100"><td><a className="underline" href={`/p/${p.slug}`} target="_blank" rel="noreferrer">{p.title ?? p.slug}</a></td>
          <td className="tabular">{p.views}</td><td>{p.model === 'affiliate' ? 'partner' : p.model ?? '-'}</td><td className="tabular">{p.price != null ? `${p.currency} ${Number(p.price).toFixed(2)}` : '-'}</td>
          <td className="text-xs">{Object.entries(p.countries ?? {}).map(([c, n]) => `${c} ${n}`).join(', ')}</td></tr>)}</tbody></table> : <p className="text-sm text-ink-600">None.</p>}</div>
  </div>);
}

/** Our own product pages (24 Dec): visits and requests per /our-products/<slug> page. */
function OwnProductPages() {
  const [d, setD] = useState<Json>(null); const [days, setDays] = useState(30);
  useEffect(() => { setD(null); void call(`/admin/own-product-pages?days=${days}`).then((r) => r.ok && setD(r.data)); }, [days]);
  if (!d) return <div className="card"><p className="text-sm text-ink-600">Loading our product pages…</p></div>;
  const req = new Map<string, Json>(d.requests.map((r: Json) => [r.slug ?? '', r]));
  const slugs = Array.from(new Set<string>([...d.views.map((v: Json) => v.slug), ...d.requests.map((r: Json) => r.slug ?? '')]));
  return (<div className="card space-y-2">
    <div className="flex flex-wrap items-center justify-between gap-2"><h3 className="text-base">Our product pages, last {d.days} days</h3>
      <select className="rounded border px-2 py-1 text-sm" value={days} onChange={(e) => setDays(Number(e.target.value))}>{[7, 30, 90].map((n) => <option key={n} value={n}>{n} days</option>)}</select></div>
    {slugs.length ? <table className="w-full text-sm"><thead><tr className="text-left"><th>Page</th><th>Views</th><th>From outside</th><th>Requests</th><th>Confirmed</th></tr></thead><tbody>
      {slugs.map((s) => { const v = d.views.find((x: Json) => x.slug === s); const r = req.get(s);
        return <tr key={s || 'none'} className="border-t border-ink-100"><td>{s ? <a className="underline" href={`/our-products/${s}`} target="_blank" rel="noreferrer">{s}</a> : '(page not known)'}</td>
          <td className="tabular">{v?.views ?? 0}</td><td className="tabular">{v?.from_outside ?? 0}</td><td className="tabular">{r?.requests ?? 0}</td><td className="tabular">{r?.confirmed ?? 0}</td></tr>; })}
    </tbody></table> : <p className="text-sm text-ink-600">No visits or requests on these pages yet.</p>}
    <p className="text-xs text-ink-500">{d.note} Each request is also in Directory, Business RFQs (columns utm_source and utm_campaign).</p>
  </div>);
}

/** Products the agents could not publish alone (keyword flags or no category), with the score spread per status. */
function ProductReview() {
  const [d, setD] = useState<Json>(null); const [msg, setMsg] = useState<Record<string, string>>({});
  const load = useCallback(() => void call('/admin/products/review').then((r) => r.ok && setD(r.data)), []);
  useEffect(load, [load]);
  if (!d) return null;
  const act = async (id: string, decision: string) => { const r = await call(`/admin/products/${id}/review`, { method: 'POST', body: JSON.stringify({ decision }) }); setMsg((m) => ({ ...m, [id]: r.ok ? 'Saved' : `Failed (${r.status})` })); if (r.ok) load(); };
  return (<div className="card"><h3 className="text-base">Products: why they are not live (publish score needed: {d.threshold})</h3>
    <p className="mt-1 text-xs text-ink-600">{d.byStatus.map((s: Json) => `${s.status} ${s.n}${s.avg_score != null ? ` (avg ${s.avg_score}, best ${s.max_score})` : ''}`).join(' · ')}</p>
    {d.supplierOffers?.length > 0 && <details className="mt-3 text-xs"><summary className="cursor-pointer text-sm font-semibold">Supplier products ({d.supplierOffers.length}): what each one is missing</summary>
      <table className="mt-1 w-full"><thead><tr className="text-left"><th>Product</th><th>Status</th><th>Score</th><th>Price / floor</th><th>Delivery</th><th>Category</th></tr></thead><tbody>
      {d.supplierOffers.map((o: Json, i: number) => <tr key={i} className="border-t border-ink-100"><td>{o.title} <span className="text-ink-500">({o.model}, {o.country_code})</span></td><td>{o.product_status} / offer {o.offer_status}, {o.availability}</td>
        <td>{o.score ?? '—'}{o.score_breakdown ? <div className="text-ink-500">{Object.entries(o.score_breakdown).filter(([k, v]) => k !== 'blockedBy' && Number(v) > 0).map(([k, v]) => `${k} ${Number(v).toFixed(1)}`).join(', ')}</div> : null}</td>
        <td>{o.price ?? 0} / {o.min_price ?? 'none'}{!o.has_costs ? ' · no cost data' : ''}</td><td>{o.shipping_price ?? 'unknown'}</td><td>{o.category ?? 'none'}</td></tr>)}
      </tbody></table></details>}
    <h4 className="mt-3 text-sm font-semibold">Needs your review ({d.needsReview.length})</h4>
    {!d.needsReview.length ? <p className="text-sm text-ink-600">Nothing waiting.</p> : <ul className="mt-1 space-y-2 text-sm">{d.needsReview.map((p: Json) => <li key={p.id} className="border-t border-ink-100 pt-1">
      <strong>{p.title}</strong> <span className="text-xs text-ink-500">· {p.models} · {p.category ?? `no category (feed says "${p.source_category ?? '—'}")`}{p.flags?.length ? ` · keyword flags: ${p.flags.join(', ')}` : ''}{p.blocked_by?.length ? ` · blocked by: ${p.blocked_by.join(', ')}` : ''}</span>
      <div className="mt-1 flex gap-2"><button className="btn-secondary text-xs" onClick={() => void act(p.id, 'approve')}>OK to list</button><button className="btn-ghost text-xs" onClick={() => void act(p.id, 'reject')}>Remove</button>{msg[p.id] && <span className="text-xs">{msg[p.id]}</span>}</div></li>)}</ul>}
  </div>);
}

/** Marketing approvals (A30, A33, A34, A36, A39). Nothing is posted, emailed or spent until approved here. */
function Marketing() {
  const [d, setD] = useState<Json>(null); const [msg, setMsg] = useState<Record<string, string>>({}); const [edit, setEdit] = useState<Record<string, string>>({});
  const load = useCallback(() => void call('/admin/marketing').then((r) => r.ok && setD(r.data)), []);
  useEffect(load, [load]);
  if (!d) return <p className="text-sm text-ink-600">Loading marketing…</p>;
  const act = async (kind: 'posts' | 'campaigns', id: string, action: string, body?: Json) => {
    const r = await call(`/admin/marketing/${kind}/${id}/${action}`, { method: 'POST', body: JSON.stringify(body ?? {}) });
    setMsg((m) => ({ ...m, [id]: r.ok ? 'Done' : `Failed: ${r.data?.message ?? r.status}` })); if (r.ok) load();
  };
  const drafts = d.posts.filter((p: Json) => ['draft', 'failed', 'approved'].includes(p.status));
  const done = d.posts.filter((p: Json) => !['draft', 'failed', 'approved'].includes(p.status));
  return (<div className="space-y-4">
    <div className="card flex flex-wrap items-center justify-between gap-2 text-sm"><label className="flex items-center gap-2"><input type="checkbox" checked={!!d.socialAutoPublish} onChange={async (e) => { await call('/admin/settings/social_auto_publish', { method: 'PATCH', body: JSON.stringify({ enabled: e.target.checked }) }); load(); }} />
      Publish social posts automatically (no approval per post)</label><span className="text-xs text-ink-500">Max per day: Facebook 3, Instagram 3, Pinterest 10. Ads and emails always need your approval.</span></div>
    <div className="card"><h3 className="text-base">Channels</h3><ul className="mt-2 space-y-1 text-sm">{d.setup.map((c: Json) => <li key={c.channel}>{c.ready ? '✓' : '○'} {c.channel}{!c.ready && <span className="text-xs text-ink-500"> needs {c.needs}</span>}</li>)}</ul>
      <p className="mt-2 text-xs text-ink-500">Email subscribers: {d.subscribers?.subscribed ?? 0} confirmed, {d.subscribers?.unsubscribed ?? 0} unsubscribed. Paid ads cap: Rs {d.adsDailyCapInr}/day (Settings → Budgets → paid_ads_daily_inr).</p></div>
    <div className="card space-y-3"><h3 className="text-base">Social posts waiting ({drafts.length})</h3>
      {!drafts.length && <p className="text-sm text-ink-600">No drafts. The Social Media Manager drafts posts every morning from the featured products.</p>}
      {drafts.map((p: Json) => <div key={p.id} className="border-t border-ink-100 pt-2 text-sm">
        <p className="text-xs text-ink-500">{p.platform} · {p.status}{p.scheduled_for ? ` · goes out from ${new Date(p.scheduled_for).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata', dateStyle: 'medium', timeStyle: 'short' })} IST` : ''}{p.error ? ` · ${p.error}` : ''}</p>
        {p.content.imageUrl && /* eslint-disable-next-line @next/next/no-img-element */ <img src={p.content.imageUrl} alt="" className="my-1 h-20 w-20 rounded object-cover" />}
        <textarea className="input h-28 w-full text-sm" value={edit[p.id] ?? p.content.text} onChange={(e) => setEdit((x) => ({ ...x, [p.id]: e.target.value }))} aria-label="Post text" />
        <div className="mt-1 flex flex-wrap gap-2">
          {p.status !== 'approved' && <button className="btn-primary text-xs" onClick={() => void act('posts', p.id, 'approve', edit[p.id] ? { text: edit[p.id] } : {})}>Approve and post</button>}
          <button className="btn-secondary text-xs" onClick={() => void navigator.clipboard?.writeText(edit[p.id] ?? p.content.text)}>Copy text</button>
          <button className="btn-secondary text-xs" onClick={() => void act('posts', p.id, 'posted')}>I posted it myself</button>
          <button className="btn-ghost text-xs" onClick={() => void act('posts', p.id, 'reject')}>Reject</button>
          {msg[p.id] && <span className="text-xs" role="status">{msg[p.id]}</span>}</div></div>)}
    </div>
    <div className="card space-y-3"><h3 className="text-base">Email campaigns and ads</h3>
      {!d.campaigns.length && <p className="text-sm text-ink-600">None yet. The weekly email is drafted once someone has confirmed a subscription; an ad is drafted once the Meta ad keys are set.</p>}
      {d.campaigns.map((c: Json) => <div key={c.id} className="border-t border-ink-100 pt-2 text-sm">
        <p><strong>{c.name}</strong> <span className="text-xs text-ink-500">· {c.kind === 'email' ? 'email' : `Meta ad, up to ${c.currency_code ?? 'INR'} ${c.daily_budget ?? '—'}/day`} · {c.status}{c.sent_count ? ` · sent to ${c.sent_count}` : ''}{c.error ? ` · ${c.error}` : ''}</span></p>
        {c.kind === 'email' ? <><p className="text-xs">Subject: {c.payload.subject}</p><pre className="mt-1 max-h-48 overflow-auto whitespace-pre-wrap rounded bg-ink-50 p-2 text-xs">{c.payload.text}</pre></>
          : <p className="mt-1 text-xs">{c.payload.message} → <a className="underline" href={c.payload.link} target="_blank" rel="noreferrer">{c.payload.link}</a> · shown in {(c.payload.countries ?? []).join(', ')}</p>}
        <div className="mt-1 flex flex-wrap gap-2">
          {['draft', 'failed'].includes(c.status) && <button className="btn-primary text-xs" onClick={() => void act('campaigns', c.id, 'approve')}>{c.kind === 'email' ? 'Approve and send' : 'Approve ad'}</button>}
          {['draft', 'approved', 'failed'].includes(c.status) && <button className="btn-ghost text-xs" onClick={() => void act('campaigns', c.id, 'reject')}>Reject</button>}
          {['active', 'paused', 'sending'].includes(c.status) && <button className="btn-secondary text-xs" onClick={() => void act('campaigns', c.id, 'stop')}>Stop now</button>}
          {msg[c.id] && <span className="text-xs" role="status">{msg[c.id]}</span>}</div></div>)}
      {d.spend.length > 0 && <p className="text-xs text-ink-600">Ad spend (Meta’s figures): {d.spend.map((x: Json) => `${String(x.day).slice(0, 10)} ${x.currency_code} ${x.spend.toFixed(2)}${x.clicks != null ? `, ${x.clicks} clicks${x.link_clicks != null ? ` (${x.link_clicks} link)` : ''}, CPC ${x.cpc != null ? `${x.currency_code} ${x.cpc.toFixed(2)}` : '—'}` : ''}`).join(' · ')}</p>}
    </div>
    {done.length > 0 && <div className="card"><h3 className="text-base">Recent posts</h3><ul className="mt-2 text-xs">{done.map((p: Json) => <li key={p.id}>{p.platform} · {p.status} · {p.content.title}{p.published_at ? ` · ${new Date(p.published_at).toLocaleString()}` : ''}</li>)}</ul></div>}
  </div>);
}

const TABS = ['Overview', 'Needs', 'Directory', 'Orders', 'Procurement', 'Affiliates', 'Growth', 'Marketing', 'Agents', 'Programmes', 'Feeds', 'Support', 'WhatsApp', 'Owner actions', 'Failed tasks', 'Reports', 'Settings'] as const;

export function AdminApp() {
  const [authed, setAuthed] = useState<boolean | null>(null); const [tab, setTab] = useState<(typeof TABS)[number]>('Overview'); const [ov, setOv] = useState<Json>(null);
  const refresh = useCallback(async () => { const r = await call('/admin/overview'); setAuthed(r.ok); if (r.ok) setOv(r.data); }, []);
  useEffect(() => { void refresh(); const t = setInterval(refresh, 30_000); return () => clearInterval(t); }, [refresh]);
  useEffect(() => { if (authed) markOurTeam(); }, [authed]); // our own visits are not counted as visitors
  if (authed === null) return <p className="p-8">Loading…</p>;
  if (!authed) return <Login onDone={refresh} />;
  return (
    <div className="mx-auto max-w-7xl px-4 py-8">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <h1 className="text-2xl">Control centre</h1>
        <button className={ov?.emergencyPause ? 'btn-primary' : 'btn border border-danger text-danger'} onClick={async () => {
          const next = !ov?.emergencyPause; if (next && !confirm('Pause all agents except health monitoring?')) return;
          await call('/admin/emergency-pause', { method: 'POST', body: JSON.stringify({ paused: next }) }); void refresh(); }}>
          {ov?.emergencyPause ? 'Resume all automation' : 'Emergency pause'}
        </button>
      </div>
      {ov?.emergencyPause && <p className="mt-2 rounded bg-amber-100 p-2 text-sm">Emergency pause is ON. Only health monitoring is running.</p>}
      <nav className="mt-6 flex flex-wrap gap-2" aria-label="Sections">{TABS.map((t) => <button key={t} onClick={() => setTab(t)} className={`rounded-full px-3 py-1 text-sm ${tab === t ? 'bg-ink-900 text-white' : 'bg-ink-50'}`}>{t}{t === 'Owner actions' && ov ? ` (${ov.ownerActions.outstanding})` : t === 'Affiliates' && ov?.affiliates ? ` (${ov.affiliates.joined})` : ''}</button>)}</nav>
      <div className="mt-6">
        {tab === 'Overview' && ov && <Overview d={ov} />}
        {tab === 'Needs' && <Needs />}
        {tab === 'Directory' && <Directory />}
        {tab === 'Orders' && <Orders />}
        {tab === 'Procurement' && <Procurement />}
        {tab === 'Affiliates' && <Affiliates />}
        {tab === 'Growth' && <Growth />}
        {tab === 'Marketing' && <Marketing />}
        {tab === 'Agents' && <Agents />}
        {tab === 'Programmes' && <Programmes />}
        {tab === 'Feeds' && <Feeds />}
        {tab === 'Support' && <Support />}
        {tab === 'WhatsApp' && <Whatsapp />}
        {tab === 'Owner actions' && <OwnerActions />}
        {tab === 'Failed tasks' && <Failed />}
        {tab === 'Reports' && <Reports />}
        {tab === 'Settings' && <Settings />}
      </div>
    </div>
  );
}
