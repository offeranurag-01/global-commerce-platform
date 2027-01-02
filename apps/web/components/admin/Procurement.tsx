'use client';
import { useCallback, useEffect, useState } from 'react';
import { PublicListings } from './PublicListings';

/* Admin → Procurement (owner mandate 17 Dec 2026): BuySense quotes waiting for approval, partner prospects with evidence,
   weekly experiments and division demand. Every row comes from the database; buttons call real endpoints. */
type Json = any; // eslint-disable-line @typescript-eslint/no-explicit-any
async function call(path: string, init?: RequestInit): Promise<{ ok: boolean; status: number; data: Json }> {
  let res: Response;
  try { res = await fetch(`/api${path}`, { credentials: 'same-origin', headers: { 'content-type': 'application/json' }, ...init }); }
  catch { return { ok: false, status: 0, data: null }; }
  let data: Json = null; try { data = await res.json(); } catch { /* empty */ }
  return { ok: res.ok, status: res.status, data };
}

export function Procurement() {
  const [quotes, setQuotes] = useState<Json[]>([]); const [prospects, setProspects] = useState<Json[]>([]); const [exps, setExps] = useState<Json[]>([]);
  const [demand, setDemand] = useState<Json>(null); const [suppliers, setSuppliers] = useState<Json[]>([]); const [apiUse, setApiUse] = useState<Json>(null); const [outreach, setOutreach] = useState<Json>(null); const [orders, setOrders] = useState<Json[]>([]); const [rfqs, setRfqs] = useState<Json[]>([]); const [allRfqs, setAllRfqs] = useState<Json[]>([]); const [revenue, setRevenue] = useState<Json[]>([]); const [files, setFiles] = useState<Json[]>([]); const [pStatus, setPStatus] = useState(''); const [msg, setMsg] = useState(''); const [consultants, setConsultants] = useState<Json[]>([]);
  const [agents, setAgents] = useState<Json[]>([]);
  const [waiting, setWaiting] = useState<Json[]>([]);
  const load = useCallback(() => {
    void call('/admin/procurement/quotes').then((r) => r.ok && setQuotes(r.data));
    void call(`/admin/procurement/prospects${pStatus ? `?status=${pStatus}` : ''}`).then((r) => r.ok && setProspects(r.data));
    void call('/admin/procurement/experiments').then((r) => r.ok && setExps(r.data));
    void call('/admin/procurement/suppliers').then((r) => r.ok && setSuppliers(r.data));
    void call('/admin/consultants').then((r) => r.ok && setConsultants(r.data));
    void call('/admin/procurement/outreach').then((r) => r.ok && setOutreach(r.data));
    void call('/admin/procurement/country-agents').then((r) => r.ok && setAgents(r.data));
    void call('/admin/procurement/rfq-orders').then((r) => r.ok && setOrders(r.data));
    void call('/admin/procurement/rfq-quotes/waiting').then((r) => r.ok && setWaiting(r.data));
    void call('/admin/procurement/rfqs').then((r) => r.ok && setRfqs(r.data));
    void call('/admin/procurement/rfqs/manage').then((r) => r.ok && setAllRfqs(r.data));
    void call('/admin/procurement/catalog-files').then((r) => r.ok && setFiles(r.data));
    void call('/admin/divisions/revenue').then((r) => r.ok && setRevenue(r.data));
    void call('/admin/developer/usage').then((r) => r.ok && setApiUse(r.data));
    void call('/admin/divisions/summary').then((r) => r.ok && setDemand(r.data));
  }, [pStatus]);
  useEffect(load, [load]);
  const perDeal = (x: { terms_version?: string | null; terms_accepted_at?: string | null }) => !x.terms_accepted_at || !['2026-12-17', '2026-12-18'].includes(String(x.terms_version));
  const post = async (path: string, body?: Json) => { const r = await call(path, { method: 'POST', body: body ? JSON.stringify(body) : undefined }); setMsg(r.ok ? 'Done.' : `Not done: ${r.data?.message ?? `HTTP ${r.status}`}`); if (r.ok) load(); };
  return (<div className="space-y-6 text-sm">
    {msg && <p role="status" className="text-ink-700">{msg}</p>}
    <PublicListings />
    <section className="card">
      <h3 className="text-base">Consultants{consultants.filter((x) => x.status === 'pending').length ? <span className="ml-2 rounded-full bg-amber-100 px-2 py-0.5 text-xs text-amber-900">{consultants.filter((x) => x.status === 'pending').length} waiting for verification</span> : null}</h3>
      <p className="mt-1 text-xs text-ink-500">Sales and import consultants who send client RFQs with their code (/partners/consultants). Their share is worked out from fees we actually receive; you approve every payout.</p>
      {!consultants.length ? <p className="mt-3 text-ink-600">None yet.</p> : <ul className="mt-3 space-y-3">{consultants.map((c) => (
        <li key={c.id} className="border-t border-ink-100 pt-3">
          <div className="flex flex-wrap justify-between gap-2"><b>{c.name}{c.company ? ` · ${c.company}` : ''} <span className="font-normal text-ink-500">{c.code} · {c.country_code ?? '-'}</span></b><span>{c.status}</span></div>
          <p className="text-xs text-ink-600">{c.email}{c.website ? <> · <a className="underline" href={c.website} target="_blank" rel="noreferrer noopener">{c.website}</a></> : null} · RFQs {c.rfqs} ({c.rfqs_confirmed} confirmed) · requirements {c.requirements ?? 0}{c.speciality ? ` · ${c.speciality}` : ''}</p>
          {c.status === 'pending' && <form className="mt-1 flex flex-wrap items-end gap-2" onSubmit={(e) => { e.preventDefault(); const f = new FormData(e.currentTarget); const d = ((e.nativeEvent as SubmitEvent).submitter as HTMLButtonElement | null)?.value ?? 'verify';
            void post(`/admin/consultants/${c.id}/${d}`, { note: String(f.get('note') || '') }); }}>
            <input name="note" className="input w-64 py-1" placeholder="What you checked (needed to verify)" maxLength={1000} />
            <button className="btn-ghost" value="verify">Verify</button><button className="btn-ghost" value="reject">Reject</button></form>}
          {(c.status === 'verified' || c.status === 'suspended') && <form className="mt-1 flex flex-wrap items-end gap-2" onSubmit={(e) => { e.preventDefault(); const f = new FormData(e.currentTarget); const d = ((e.nativeEvent as SubmitEvent).submitter as HTMLButtonElement | null)?.value ?? 'suspend';
            if (d === 'remove' && !window.confirm(`Remove ${c.name} for good? Their code stops working. Their requests stay on record. This can't be undone.`)) return;
            void post(`/admin/consultants/${c.id}/${d}`, { note: String(f.get('note') || '') }); }}>
            <input name="note" className="input w-64 py-1" placeholder="Reason (needed to remove)" maxLength={1000} />
            {c.status === 'verified' ? <button className="btn-ghost" value="suspend">Pause (suspend)</button> : <button className="btn-ghost" value="resume">Resume</button>}
            <button className="btn-ghost text-danger" value="remove">Remove for good</button></form>}
        </li>))}</ul>}
    </section>
    <section className="card">
      <h3 className="text-base">Add sales agents (partner invitations)</h3>
      <p className="mt-1 text-xs text-ink-500">Local sales agents, import consultants, forwarders and trade representatives found by hand. One per line: country code | company | website | email | page on their own site where the email is shown | up to 3 things we are sourcing there, separated by ";". A37 invites them to the consultant programme (share agreed per deal, no %) inside the daily caps and country rules. Anyone already emailed from info@ or who opted out is skipped.</p>
      <form className="mt-2 space-y-2" onSubmit={async (e) => { e.preventDefault(); const f = new FormData(e.currentTarget);
        const rows = String(f.get('rows') || '').split(/\r?\n/).map((l) => l.split('|').map((x) => x.trim())).filter((c) => c.length >= 5 && c[0])
          .map(([country, name, website, email, sourceUrl, needs]) => ({ country, name, website, email, sourceUrl, needs: needs ? needs.split(';').map((x) => x.trim()).filter(Boolean).slice(0, 3) : undefined }));
        if (!rows.length) { setMsg('Not done: no lines with 5 or 6 fields.'); return; }
        const r = await call('/admin/procurement/partners/import', { method: 'POST', body: JSON.stringify({ rows }) });
        setMsg(r.ok ? `Added ${r.data.added} of ${rows.length}.${r.data.skipped.length ? ` Skipped: ${r.data.skipped.map((x: Json) => `line ${x.row} (${x.reason})`).join(', ')}.` : ''}` : `Not done: ${r.data?.message ?? `HTTP ${r.status}`}`); if (r.ok) load(); }}>
        <textarea name="rows" className="input h-28 w-full font-mono text-xs" placeholder="NG | Example Trading Ltd | https://example.ng | sales@example.ng | https://example.ng/contact | solar mini-grid components; school solar systems" />
        <button className="btn-ghost">Add agents</button>
      </form>
      <form className="mt-3 flex flex-wrap items-end gap-2" onSubmit={(e) => { e.preventDefault(); const f = new FormData(e.currentTarget); void post('/admin/procurement/suppress', { email: String(f.get('email') || '') }); e.currentTarget.reset(); }}>
        <input name="email" type="email" required className="input w-72 py-1" placeholder="Address that replied stop" maxLength={200} />
        <button className="btn-ghost">Never email again</button>
      </form>
    </section>
    <section className="card">
      <h3 className="text-base">Add buyers found by hand (deal desk)</h3>
      <p className="mt-1 text-xs text-ink-500">Buyers the deal desk found and emailed by hand, from the lead sheets. They count in the daily report and the demand topics, and their replies are matched like any other, but A37 never emails them and their names are never shown to suppliers. One per line:
        country code | company | website | email | date emailed (YYYY-MM-DD) | item | asked or likely | quantity | page where they posted it | date seen | sheet (e.g. DD11) | trade.
        Use &quot;asked&quot; only when the buyer stated the need on that page; otherwise &quot;likely&quot; (our own reading). Leave a field empty but keep its |. A company we already have is updated, not added twice.</p>
      <form className="mt-2 space-y-2" onSubmit={async (e) => { e.preventDefault(); const f = new FormData(e.currentTarget);
        const v = (x?: string) => (x && x.trim() ? x.trim() : undefined);
        const rows = String(f.get('buyers') || '').split(/\r?\n/).map((l) => l.split('|').map((x) => x.trim())).filter((c) => c.length >= 3 && c[0])
          .map(([country, name, website, email, emailedOn, need, level, quantity, sourceUrl, seenOn, sheet, segment]) => ({ country, name, website,
            email: v(email), emailedOn: v(emailedOn), need: v(need), level: v(level)?.toLowerCase(), quantity: v(quantity), sourceUrl: v(sourceUrl), seenOn: v(seenOn), sheet: v(sheet), segment: v(segment) }));
        if (!rows.length) { setMsg('Not done: no lines with at least country | company | website.'); return; }
        const r = await call('/admin/procurement/buyers/import', { method: 'POST', body: JSON.stringify({ rows }) });
        setMsg(r.ok ? `Added ${r.data.added}, updated ${r.data.updated} of ${rows.length} (${r.data.asked} with a stated need).${r.data.skipped.length ? ` Skipped: ${r.data.skipped.map((x: Json) => `line ${x.row} (${x.reason})`).join(', ')}.` : ''}` : `Not done: ${r.data?.message ?? `HTTP ${r.status}`}`); if (r.ok) load(); }}>
        <textarea name="buyers" className="input h-28 w-full font-mono text-xs" placeholder="AE | Example Foods LLC | https://examplefoods.ae | purchase@examplefoods.ae | 2026-12-24 | 1121 sella rice | asked | 25 MT | https://examplefoods.ae/tenders | 2026-12-20 | DD11 | food importer" />
        <button className="btn-ghost">Add buyers</button>
      </form>
    </section>
    <section className="card">
      <h3 className="text-base">Registered suppliers{suppliers.filter((x) => x.status === 'pending').length ? <span className="ml-2 rounded-full bg-amber-100 px-2 py-0.5 text-xs text-amber-900">{suppliers.filter((x) => x.status === 'pending').length} waiting for verification</span> : null}</h3>
      <p className="mt-1 text-xs text-ink-500">Companies that registered at /supplier. Only verified suppliers see RFQs and can quote. Verify only after checking the website, business address and contact; write what you checked. The supplier gets an email from info@buysense.online when you verify or reject.</p>
      {!suppliers.length ? <p className="mt-3 text-ink-600">No supplier registrations yet.</p> : <ul className="mt-3 space-y-3">{suppliers.map((s) => (
        <li key={s.id} className="border-t border-ink-100 pt-3">
          <div className="flex flex-wrap justify-between gap-2"><b>{s.company} ({s.country_code})</b><span>{s.status}</span></div>
          <p className="text-xs text-ink-600">{s.kind} · {s.contact_name} · {s.email}{s.phone ? ` · ${s.phone}` : ''}{s.website ? <> · <a className="underline" href={s.website} target="_blank" rel="noreferrer nofollow">{s.website}</a></> : null}</p>
          <p className="text-xs text-ink-600">Categories: {s.categories?.join(', ') || '-'} · ships to: {s.ships_to?.join(', ') || 'any'} · {s.items} catalogue items · {s.quotes} quotes{s.status_note ? ` · note: ${s.status_note}` : ''}</p>
          {s.catalog_feed_url && <p className="text-xs text-ink-600">Price-list link (read daily): {s.catalog_feed_url} · {s.catalog_feed_synced_at ? `last read ${String(s.catalog_feed_synced_at).slice(0, 16).replace('T', ' ')} UTC, ${s.catalog_feed_result?.ok ? `${s.catalog_feed_result.saved} rows` : `failed: ${s.catalog_feed_result?.errors?.[0] ?? 'unknown'}`}` : 'not read yet'}</p>}
          {s.description && <p className="text-xs text-ink-600">{s.description}</p>}
          <p className="text-xs text-ink-600"><b>Supplier terms:</b> {s.terms_accepted_at ? `accepted ${String(s.terms_accepted_at).slice(0, 10)} (version ${s.terms_version})` : 'not accepted yet (cannot quote or sell in the shop)'}
            {' '}· fees: {perDeal(s) ? 'agreed project by project (RFQ: the fee you set on each request) / business to business' : `RFQ ${s.terms_version === '2026-12-17' ? `${((s.rfq_rate ?? 0.01) * 100).toFixed(2)}%` : 'fee set on each request'} · Business ${((s.business_rate ?? 0.015) * 100).toFixed(2)}% (older terms; they can accept the new per-project terms in their portal)`}
            {s.business_rate != null && perDeal(s) ? ` · business deal fee ${(s.business_rate * 100).toFixed(2)}%` : ''}{s.rate_agreement_ref ? ` (agreed: ${s.rate_agreement_ref})` : ''}</p>
          <p className="text-xs text-ink-500">Verifying a supplier needs no fee. Record a fee only when you have agreed one in writing for a business deal.</p>
          <details className="text-xs"><summary className="cursor-pointer text-ink-600">Record a fee agreed for a business deal (optional)</summary>
          <form className="mt-1 flex flex-wrap items-end gap-2 text-xs" onSubmit={(e) => { e.preventDefault(); const f = new FormData(e.currentTarget); const v = String(f.get('business') || '').trim();
            void post(`/admin/procurement/suppliers/${s.id}/rates`, { businessPercent: v ? Number(v) : null, agreement: String(f.get('agreement') || '') }); }}>
            <label>Fee %<input name="business" type="number" step="0.01" min="0.5" max="10" className="input ml-1 w-20 py-1" placeholder="e.g. 3" /></label>
            <input name="agreement" className="input max-w-xs py-1" maxLength={500} placeholder="Where is it agreed? (e.g. email 21 Dec, deal with Acme)" />
            <button className="btn-ghost">Save</button>
          </form></details>
          <form className="mt-2 flex flex-wrap items-end gap-2" onSubmit={(e) => { e.preventDefault(); const f = new FormData(e.currentTarget);
            const d = ((e.nativeEvent as SubmitEvent).submitter as HTMLButtonElement | null)?.value ?? 'verify';
            if (d === 'remove' && !window.confirm(`Remove ${s.company} for good? Their page, shop items and request alerts stop, open quotes are withdrawn. Past quotes and orders stay on record. This can't be undone.`)) return;
            void post(`/admin/procurement/suppliers/${s.id}/${d}`, { note: String(f.get('note') || '') }); }}>
            {s.status === 'removed' ? <p className="text-xs text-ink-600"><b>Removed</b>{s.status_note ? `: ${s.status_note}` : ''}. Past quotes and orders are kept.</p> : <>
            <input name="note" className="input max-w-md" placeholder={s.status === 'verified' ? 'Reason (for pause or remove)' : 'What you checked (website, address, call) or reason'} />
            {s.status === 'pending' || s.status === 'rejected' ? <button value="verify" className="btn-primary">Verify and email them</button> : null}
            {s.status === 'pending' && <button value="reject" className="btn-ghost">Reject</button>}
            {s.status === 'verified' && <button value="suspend" className="btn-ghost">Pause (suspend)</button>}
            {s.status === 'suspended' && <button value="resume" className="btn-primary">Resume (no email)</button>}
            <button value="remove" className="btn-ghost text-danger">Remove for good</button></>}
          </form>
          {s.status === 'suspended' && <p className="text-xs text-ink-500">Paused: their page, shop items and request alerts are off and they can't quote. Resume puts everything back.</p>}
          {s.status === 'verified' && (
            <div className="mt-2 rounded-lg bg-mist p-2 text-xs">
              <p><b>Sell US items in the shop:</b> {s.shop_listing === 'on' ? 'on' : 'off'} · {s.us_items} qualifying items (ships from US, USD, us_shipping, MOQ 1) · {s.shop_live} live now
                {s.shop_sync_result ? ` · last sync: ${s.shop_sync_result.listed} listed, ${s.shop_sync_result.withdrawn} withdrawn, ${s.shop_sync_result.skippedCount ?? 0} skipped` : ''}
                {s.shop_agreement_note ? ` · agreement: ${s.shop_agreement_note}` : ''}</p>
              {s.shop_listing === 'on'
                ? <button className="btn-ghost mt-1" onClick={() => void post(`/admin/procurement/suppliers/${s.id}/shop/off`, {})}>Stop selling their items</button>
                : <form className="mt-1 flex flex-wrap items-end gap-2" onSubmit={(e) => { e.preventDefault(); const f = new FormData(e.currentTarget); void post(`/admin/procurement/suppliers/${s.id}/shop/on`, { agreement: String(f.get('agreement') || '') }); }}>
                    <input name="agreement" className="input max-w-lg py-1" minLength={10} maxLength={1000} required placeholder="Where is their written dropship agreement? (date, blind shipping, price hold, returns)" />
                    <button className="btn-ghost">Agreement recorded: sell in shop</button>
                  </form>}
              <p className="mt-1 text-ink-500">Items then go through category, pricing from cost (A15) and publishing (A09). You place each order with the supplier; A42 tells you whom to email.</p>
            </div>)}
        </li>))}</ul>}
    </section>
    <section className="card">
      <h3 className="text-base">Supplier quotes waiting for your price{waiting.filter((x) => !x.our_approved_at).length ? <span className="ml-2 rounded-full bg-amber-100 px-2 py-0.5 text-xs text-amber-900">{waiting.filter((x) => !x.our_approved_at).length} waiting</span> : null}</h3>
      <p className="mt-1 text-xs text-ink-500">Private requests (owner, 31 Dec): a supplier&apos;s quote stays here until you set BuySense&apos;s price (supplier price + our margin). Only then does the buyer see our quotation and get one email; they never see the supplier&apos;s name, contact, site or price. Blank fields keep the supplier&apos;s shipping, tax, fees, delivery days and date.</p>
      {!waiting.length ? <p className="mt-3 text-ink-600">No supplier quotes waiting.</p> : <ul className="mt-3 space-y-3">{waiting.map((q) => (
        <li key={q.id} className="border-t border-ink-100 pt-3">
          <div className="flex flex-wrap justify-between gap-2"><b>{q.quantity} × “{q.request_text}”</b><span>{q.our_approved_at ? `our price ${q.our_unit_price.toFixed(2)} approved ${String(q.our_approved_at).slice(0, 10)}` : 'waiting for your price'}</span></div>
          <p className="text-xs text-ink-600">Buyer {q.buyer_company || q.buyer_email} ({q.buyer_country ?? '-'}) · supplier {q.company} ({q.supplier_country ?? '-'})</p>
          <p>Supplier: {q.unit_price.toFixed(2)}/unit · shipping {q.shipping.toFixed(2)} · tax {q.tax.toFixed(2)} · fees {q.fees.toFixed(2)} {q.currency_code} · {q.lead_days} days · valid until {String(q.valid_until).slice(0, 10)}{q.notes ? ` · “${q.notes}”` : ''}</p>
          <form className="mt-1 flex flex-wrap items-end gap-2 text-xs" onSubmit={(e) => { e.preventDefault(); const f = new FormData(e.currentTarget);
            const num = (k: string) => (String(f.get(k) ?? '').trim() === '' ? undefined : Number(f.get(k)));
            const unitPrice = Number(f.get('unitPrice'));
            if (!(unitPrice > 0)) { setMsg('Enter our unit price.'); return; }
            if (!window.confirm(`Approve our price ${unitPrice.toFixed(2)} ${q.currency_code}/unit for this buyer? ${q.our_approved_at ? 'The buyer sees the new price (no new email).' : 'The buyer gets one email with our quotation.'}`)) return;
            void post(`/admin/procurement/rfq-quotes/${q.id}/our-price`, { unitPrice, shipping: num('shipping'), tax: num('tax'), fees: num('fees'), leadDays: num('leadDays'),
              validUntil: String(f.get('validUntil') || '') || undefined, note: String(f.get('note') || '') || undefined }); }}>
            <label>Our unit price<input name="unitPrice" type="number" step="0.01" min={q.unit_price} className="input w-28 py-1" defaultValue={q.our_unit_price ?? ''} required /></label>
            <label>Shipping<input name="shipping" type="number" step="0.01" min="0" className="input w-24 py-1" /></label>
            <label>Tax<input name="tax" type="number" step="0.01" min="0" className="input w-20 py-1" /></label>
            <label>Fees<input name="fees" type="number" step="0.01" min="0" className="input w-20 py-1" /></label>
            <label>Days<input name="leadDays" type="number" min="0" className="input w-16 py-1" /></label>
            <label>Valid until<input name="validUntil" type="date" className="input py-1" /></label>
            <input name="note" className="input w-56 py-1" placeholder="Note to the buyer (optional, no supplier details)" maxLength={1000} />
            <button className="btn-primary">{q.our_approved_at ? 'Change our price' : 'Approve our price'}</button>
          </form>
        </li>))}</ul>}
    </section>
    <section className="card">
      <h3 className="text-base">BuySense quotes on RFQs</h3>
      <p className="mt-1 text-xs text-ink-500">Prepared by A40 from our own products at the live site price, only with a known positive margin. Approve emails the quote to the buyer; they reply to accept and you send a PayPal payment request. Check supplier stock first.</p>
      {!quotes.length ? <p className="mt-3 text-ink-600">No quotes yet. They appear when a confirmed RFQ matches one of our own products.</p> : <ul className="mt-3 space-y-3">{quotes.map((q) => (
        <li key={q.id} className="border-t border-ink-100 pt-3">
          <div className="flex flex-wrap justify-between gap-2"><b>{q.quantity} × <a className="underline" href={`/p/${q.slug}`} target="_blank" rel="noreferrer">{q.title}</a></b><span>{q.status}</span></div>
          <p className="text-xs text-ink-600">For {q.company || q.email} · asked “{q.request_text}” {q.max_price ? `(max ${q.max_price} ${q.currency_code}/unit)` : '(no price ceiling given)'}{q.needed_by ? ` · needed by ${String(q.needed_by).slice(0, 10)}` : ''}</p>
          <p>Price {q.unit_price.toFixed(2)}/unit · total {q.total.toFixed(2)} {q.currency_code} · our cost {q.unit_cost.toFixed(2)}/unit · margin {q.margin.toFixed(2)} · valid until {String(q.valid_until).slice(0, 10)}</p>
          {q.status === 'draft' && <div className="mt-2 flex gap-2"><button className="btn-primary" onClick={() => void post(`/admin/procurement/quotes/${q.id}/approve`)}>Approve and email buyer</button><button className="btn-ghost" onClick={() => void post(`/admin/procurement/quotes/${q.id}/decline`)}>Decline</button></div>}
        </li>))}</ul>}
    </section>
    <section className="card">
      <div className="flex flex-wrap items-center justify-between gap-2"><h3 className="text-base">Supplier outreach (A37)</h3>
        {outreach?.settings && <button className="btn-ghost" onClick={() => void post(`/admin/procurement/outreach/${outreach.settings.enabled ? 'off' : 'on'}`)}>{outreach.settings.enabled ? 'Pause outreach' : 'Resume outreach'}</button>}</div>
      <p className="mt-1 text-xs text-ink-500">From info@buysense.online, weekdays 06:20–22:20 UTC, suppliers worldwide (countries take turns). Daily cap ramps {outreach?.settings?.ramp?.join(' → ')} (every {outreach?.settings?.rampStepDays} days). Only addresses published on the supplier's own site; opt-out link, postal address, max 2 follow-ups; any reply stops follow-ups.</p>
      {outreach && <p className="mt-2">Status: <b>{outreach.settings?.enabled ? 'on' : 'paused'}</b> · sent today {outreach.sentToday} · 7 days {outreach.sent7d} sent, {outreach.replies7d} replies · {outreach.withEmail} prospects ready · {outreach.suppressed} suppressed</p>}
      {outreach?.health && <p className="mt-1 text-xs text-ink-600">Last 7 days, bounces (hold above 3%): suppliers {outreach.health.suppliers.bounces} of {outreach.health.suppliers.sent} ({outreach.health.suppliers.bounceRate}%){outreach.health.suppliers.byDomain.length ? ` · top domains ${outreach.health.suppliers.byDomain.slice(0, 4).map((d: Json) => `${d.domain} ${d.n}`).join(', ')}` : ''} · buyers {outreach.health.buyers.bounces} of {outreach.health.buyers.sent} ({outreach.health.buyers.bounceRate}%){outreach.health.buyers.bySource.length ? ` · by source ${outreach.health.buyers.bySource.map((d: Json) => `${d.source} ${d.n}`).join(', ')}` : ''}</p>}
      {outreach?.recent?.length > 0 && <ul className="mt-2 space-y-1 text-xs text-ink-600">{outreach.recent.map((l: Json, i: number) => (
        <li key={i}>{String(l.at).slice(0, 16).replace('T', ' ')} · {l.audience === 'buyer' ? 'buyer ' : ''}{l.direction === 'in' ? 'reply from' : l.step ? `follow-up ${l.step} to` : 'to'} {l.name} ({l.to_email}) · {l.status}</li>))}</ul>}
    </section>
    <section className="card">
      <h3 className="text-base">Open RFQs: BuySense fee</h3>
      <p className="mt-1 text-xs text-ink-500">Your decision 18 Dec: our fee is set per request (0.5% to 10% of order value, excluding tax and shipping). Suppliers on the current terms see it before they quote and can quote only once it is set. After a supplier quotes, the fee can only be lowered. Since 21 Dec the supplier terms name no percentage: fees are agreed project by project (this fee) or business to business.</p>
      {!rfqs.length ? <p className="mt-3 text-ink-600">No open RFQs.</p> : <ul className="mt-3 space-y-2">{rfqs.map((r: Json) => (
        <li key={r.id} className="rounded border border-ink-100 p-2">
          <p className="font-medium">{r.quantity ? `${r.quantity} × ` : ''}{String(r.request_text).slice(0, 140)}</p>
          <p className="text-xs text-ink-600">{r.country_code ? `to ${r.country_code} · ` : ''}posted {String(r.created_at).slice(0, 10)} · {r.quotes} quote{r.quotes === 1 ? '' : 's'} · fee {r.fee_rate != null ? `${+(r.fee_rate * 100).toFixed(2)}%` : <b>not set</b>}</p>
          {r.found?.length > 0 && <p className="mt-1 text-xs text-ink-600">Suppliers found for it (for us only, the buyer doesn't get names): {r.found.map((o: Json, i: number) => <span key={i}>{i ? ' · ' : ''}{o.url ? <a className="underline" href={o.url} target="_blank" rel="noreferrer">{o.supplier}</a> : o.supplier}{o.country ? ` (${o.country})` : ''}</span>)}</p>}
          <form className="mt-1 flex flex-wrap items-center gap-1 text-xs" onSubmit={async (e) => { e.preventDefault(); const f = new FormData(e.currentTarget); const v = String(f.get('pct') ?? '').trim();
            const res = await call(`/admin/procurement/rfqs/${r.id}/fee`, { method: 'PUT', body: JSON.stringify({ percent: v === '' ? null : Number(v) }) });
            setMsg(res.ok ? 'Fee saved.' : `Not saved: ${res.data?.message ?? `HTTP ${res.status}`}`); if (res.ok) load(); }}>
            <input name="pct" type="number" step="0.01" min="0.5" max="10" defaultValue={r.fee_rate != null ? +(r.fee_rate * 100).toFixed(2) : ''} placeholder="e.g. 2.5" className="input w-24" aria-label="Fee percent" /> %
            <button className="btn-ghost">Save fee</button>
          </form>
        </li>))}</ul>}
    </section>
    <section className="card">
      <h3 className="text-base">Business requests: delete or archive</h3>
      <p className="mt-1 text-xs text-ink-500">Every business request of the last 90 days, confirmed or not. Delete spam, tests and dead requests for good. A request with a supplier quote, our own quote or an order can't be deleted (it's a business record): archive it instead, which closes it and takes it out of every list.</p>
      {!allRfqs.length ? <p className="mt-3 text-ink-600">No business requests.</p> : <ul className="mt-3 space-y-2">{allRfqs.map((r: Json) => { const kept = r.supplier_quotes + r.our_quotes > 0; return (
        <li key={r.id} className="rounded border border-ink-100 p-2">
          <p className="font-medium">{r.quantity ? `${r.quantity} × ` : ''}{String(r.request_text).slice(0, 140)}</p>
          <p className="text-xs text-ink-600">{r.company ? `${r.company} · ` : ''}{r.country_code ? `${r.country_code} · ` : ''}posted {String(r.created_at).slice(0, 10)} · {r.confirmed ? (r.active ? 'open' : 'closed') : 'not confirmed'} · {r.supplier_quotes} supplier quotes · {r.our_quotes} our quotes{r.orders ? ` · ${r.orders} order` : ''}</p>
          <form className="mt-1 flex flex-wrap items-center gap-1 text-xs" onSubmit={async (e) => { e.preventDefault(); const f = new FormData(e.currentTarget); const reason = String(f.get('reason') ?? '').trim();
            const del = ((e.nativeEvent as SubmitEvent).submitter as HTMLButtonElement | null)?.value === 'delete';
            if (del && !window.confirm('Delete this request for good? This cannot be undone.')) return;
            const res = await call(`/admin/procurement/rfqs/${r.id}/${del ? 'delete' : 'archive'}`, { method: 'POST', body: JSON.stringify(del ? { confirm: 'DELETE', reason } : { reason }) });
            setMsg(res.ok ? (del ? 'Deleted.' : 'Archived.') : `Not done: ${res.data?.message ?? `HTTP ${res.status}`}`); if (res.ok) load(); }}>
            <input name="reason" required minLength={3} maxLength={300} placeholder="Reason (spam, test, duplicate...)" className="input w-56 py-1" aria-label="Reason" />
            {!kept && <button value="delete" className="btn-ghost text-danger">Delete</button>}
            <button value="archive" className="btn-ghost">Archive</button>
          </form>
        </li>); })}</ul>}
    </section>
    <section className="card">
      <h3 className="text-base">Catalogue files from suppliers</h3>
      <p className="mt-1 text-xs text-ink-500">PDF and old Excel (.xls) catalogues are not read automatically. Download each file, add its items (Suppliers → upload a CSV for them, or ask them for a CSV/.xlsx), then mark it added or not added. The supplier sees the status and your note.</p>
      {!files.length ? <p className="mt-3 text-ink-600">No files yet.</p> : <ul className="mt-3 space-y-2">{files.map((f: Json) => (
        <li key={f.id} className="rounded border border-ink-100 p-2">
          <p><b>{f.company}</b> · <a className="underline" href={`/api/admin/procurement/catalog-files/${f.id}/download`}>{f.file_name}</a> ({Math.ceil(f.size_bytes / 1024)} KB) · {String(f.created_at).slice(0, 10)} · <b>{f.status}</b>{f.status_note ? ` (${f.status_note})` : ''}</p>
          {f.status === 'received' && <form className="mt-1 flex flex-wrap items-center gap-1 text-xs" onSubmit={async (e) => { e.preventDefault(); const fd = new FormData(e.currentTarget);
            const submitter = (e.nativeEvent as SubmitEvent).submitter as HTMLButtonElement | null;
            const res = await call(`/admin/procurement/catalog-files/${f.id}`, { method: 'PUT', body: JSON.stringify({ status: submitter?.value === 'rejected' ? 'rejected' : 'added', note: String(fd.get('note') ?? '') || undefined }) });
            setMsg(res.ok ? 'Saved.' : `Not saved: ${res.data?.message ?? `HTTP ${res.status}`}`); if (res.ok) load(); }}>
            <input name="note" maxLength={500} placeholder="Note for the supplier (optional)" className="input w-64" />
            <button value="added" className="btn-ghost">Items added</button><button value="rejected" className="btn-ghost">Not added</button>
          </form>}
        </li>))}</ul>}
    </section>
    <section className="card">
      <h3 className="text-base">Agreed RFQ orders and commission</h3>
      <p className="mt-1 text-xs text-ink-500">Orders where a buyer chose a supplier's quote. Record what really happens: commission counts as revenue only once the buyer has paid, the order is delivered and the 30-day return window has closed, minus refunds. Expected commission is never revenue.</p>
      {revenue.length > 0 && <ul className="mt-2 text-xs text-ink-700">{revenue.map((r: Json) => <li key={`${r.month}-${r.source}-${r.currency_code}`}>{String(r.month).slice(0, 7)} · {r.source === 'rfq_commission' ? 'earned' : 'expected (not revenue)'} · {(r.revenue || r.expected).toFixed(2)} {r.currency_code} · {r.transactions} orders</li>)}</ul>}
      {!orders.length ? <p className="mt-3 text-ink-600">No agreed orders yet.</p> : <ul className="mt-3 space-y-2">{orders.map((o: Json) => (
        <li key={o.id} className="border-t border-ink-100 pt-2">
          <p><b>{o.quantity} × {o.request_text}</b> from {o.company} · {(o.unit_price * o.quantity).toFixed(2)} {o.currency_code} · commission {o.commission_kind ? `${(o.commission_rate * 100).toFixed(2)}% = ${o.commission_amount.toFixed(2)}` : 'none'}</p>
          <p className="text-xs text-ink-600">Agreed {String(o.decided_at).slice(0, 10)} · {o.cancelled_at ? 'cancelled' : `paid ${o.buyer_paid_at ? String(o.buyer_paid_at).slice(0, 10) : 'not yet'} · delivered ${o.delivered_at ? String(o.delivered_at).slice(0, 10) : 'not yet'}`}{o.refunded_amount ? ` · refunded ${o.refunded_amount.toFixed(2)}` : ''}</p>
          <p className="text-xs text-ink-600">GMV log: {o.order_confirmed_at ? `confirmed ${String(o.order_confirmed_at).slice(0, 10)} by ${String(o.gmv_evidence).replace('_', ' ')} ${o.gmv_evidence_ref}` : 'not counted until you record a PO, invoice or supplier confirmation'}</p>
          {!o.cancelled_at && !o.order_confirmed_at && <form className="mt-1 flex flex-wrap gap-1 text-xs" onSubmit={(e) => { e.preventDefault(); const f = new FormData(e.currentTarget); void post(`/admin/procurement/rfq-orders/${o.id}/confirmed`, { evidence: f.get('evidence'), ref: f.get('ref') }); }}>
            <select name="evidence" className="input w-44 py-1" required><option value="purchase_order">Purchase order</option><option value="invoice">Invoice</option><option value="supplier_confirmation">Supplier confirmation</option></select>
            <input name="ref" required minLength={3} maxLength={200} className="input w-40 py-1" placeholder="Number or reference" /><button className="btn-ghost">Confirm order (counts as GMV)</button></form>}
          {!o.cancelled_at && <div className="mt-1 flex flex-wrap gap-2 text-xs">
            {!o.buyer_paid_at && <button className="btn-ghost" onClick={() => void post(`/admin/procurement/rfq-orders/${o.id}/paid`)}>Buyer has paid</button>}
            {o.buyer_paid_at && !o.delivered_at && <button className="btn-ghost" onClick={() => void post(`/admin/procurement/rfq-orders/${o.id}/delivered`)}>Delivered</button>}
            {!o.delivered_at && <button className="btn-ghost" onClick={() => void post(`/admin/procurement/rfq-orders/${o.id}/cancelled`)}>Cancelled</button>}
            {o.buyer_paid_at && <form className="flex gap-1" onSubmit={(e) => { e.preventDefault(); const f = new FormData(e.currentTarget); void post(`/admin/procurement/rfq-orders/${o.id}/refund`, { amount: Number(f.get('amount')) }); }}>
              <input name="amount" type="number" step="0.01" min="0.01" required className="input w-24 py-1" placeholder="Refund" /><button className="btn-ghost">Record refund</button></form>}
          </div>}
        </li>))}</ul>}
    </section>
    {outreach?.buyers && <section className="card">
      <div className="flex flex-wrap items-center justify-between gap-2"><h3 className="text-base">Buyer outreach (A37)</h3>
        {outreach.buyers.settings && <button className="btn-ghost" onClick={() => void post(`/admin/procurement/buyer-outreach/${outreach.buyers.settings.enabled ? 'off' : 'on'}`)}>{outreach.buyers.settings.enabled ? 'Pause buyer outreach' : 'Resume buyer outreach'}</button>}</div>
      <p className="mt-1 text-xs text-ink-500">Your decisions 17 Dec: US first, then {outreach.buyers.settings?.countries?.filter((c: string) => c !== 'US').join(', ')} (no EU), at the address on their own website. Companies with about $50M–$2B revenue in 7 categories get the free sourcing pilot; sourcing agents, procurement consultancies and trading houses get a partnership note. One follow-up at most; any reply or opt-out stops it; shares the supplier suppression list.</p>
      {outreach.buyers.settings?.linear && <p className="mt-1 text-xs text-ink-600">Ramp (your decision 17 Dec): {outreach.buyers.settings.linear.start} a day from {outreach.buyers.settings.linear.startDate}, +{outreach.buyers.settings.linear.perDay} a day, up to {outreach.buyers.settings.linear.max}. Holds automatically above {(outreach.buyers.settings.health?.maxBounceRate ?? 0.03) * 100}% bounces or {(outreach.buyers.settings.health?.maxComplaintRate ?? 0.001) * 100}% spam complaints, or if the mail server throttles.</p>}
      {outreach.buyers.settings?.rampHeld && <p className="mt-1 text-xs text-red-700">Ramp held at {outreach.buyers.settings.rampHeld.cap} a day since {String(outreach.buyers.settings.rampHeld.at).slice(0, 16).replace('T', ' ')}: {outreach.buyers.settings.rampHeld.reason}. <button className="btn-ghost" onClick={() => void post('/admin/procurement/buyer-ramp/resume')}>Resume ramp</button></p>}
      {outreach.buyers.settings && <form className="mt-2 flex flex-wrap items-end gap-2 text-xs" onSubmit={(e) => { e.preventDefault(); const v = String(new FormData(e.currentTarget).get('share') ?? '').trim();
        void post('/admin/procurement/buyer-outreach/country-share', { percent: v === '' ? null : Number(v) }); }}>
        <label>Most one country may take of automatic buyer emails, % (empty = no cap; now {typeof outreach.buyers.settings.countryShare === 'number' ? `${Math.round(outreach.buyers.settings.countryShare * 100)}%` : 'no cap'})
          <input name="share" type="number" min="5" max="95" step="1" className="input ml-1 w-20 py-1" placeholder="40" /></label>
        <button className="btn-ghost">Save country share</button><span className="text-ink-500">Saving this does not switch outreach on.</span></form>}
      <p className="mt-2">Status: <b>{outreach.buyers.settings?.enabled ? 'on' : 'paused'}</b> · sent today {outreach.buyers.sentToday} · 7 days {outreach.buyers.sent7d} sent, {outreach.buyers.replies7d} replies · {outreach.buyers.waiting} businesses ready</p>
      {outreach.crawl && <p className="mt-1 text-xs text-ink-600">Free company finder (open company data + each company's own contact page, robots.txt respected, no EU): {outreach.crawl.found} contacts found ({outreach.crawl.suppliers} suppliers) in {outreach.crawl.countries} countries · {outreach.crawl.queued} companies queued · {outreach.crawl.no_email} with no published address · {outreach.crawl.blocked} skipped at the site's request</p>}
      {outreach.crawlSources?.length > 0 && <p className="mt-1 text-xs text-ink-600">Company sources: {outreach.crawlSources.map((x: Json) => `${x.source === 'sam' ? 'SAM.gov (US)' : x.source === 'wikidata' ? 'Wikidata (worldwide)' : x.source} ${x.found}/${x.companies}`).join(' · ')} (contacts found/companies){outreach.samImport ? ` · last SAM.gov import ${String(outreach.samImport.at).slice(0, 10)}: ${outreach.samImport.inserted} added` : ' · SAM.gov import waits for your SAM.gov public API key (see your open actions)'}</p>}
      {outreach.buyers.campaigns?.length > 0 && <div className="mt-2 text-xs text-ink-600"><p className="font-medium">Email campaigns (daily tactics; only the subject and opening of first emails change):</p>
        <ul className="mt-1 list-disc pl-5">{outreach.buyers.campaigns.map((c: Json) => { const st = outreach.buyers.campaignStats?.find((x: Json) => x.campaign === c.id);
          return <li key={c.id}>“{c.subject}” · {c.from} to {c.to} · {c.countries.join(', ')} · {c.segments.join(', ')} · {st ? `${st.sent} sent to ${st.prospects} companies, ${st.replies} replies, ${st.stops} opt-outs, ${st.rfqs} RFQs` : 'nothing sent yet'}</li>; })}</ul></div>}
      {outreach.buyers.openTenders?.length > 0 && <p className="mt-1 text-xs text-ink-600">Posted requirements (open tenders from open-licence sources, by source and country): {outreach.buyers.openTenders.map((r: Json) => `${r.source === 'contracts_finder_tender' ? 'UK Contracts Finder' : String(r.source).replace('ocp_', 'Open Contracting #')} ${r.country_code ?? '?'}: ${r.tenders} found, ${r.open} still open, ${r.leads} became leads, ${r.waiting} waiting`).join(' · ')}</p>}
      {outreach.buyers.byNeedLevel?.length > 0 && <p className="mt-1 text-xs text-ink-600">Proof of need (first emails split 50/50, proven vs general): {outreach.buyers.byNeedLevel.map((r: Json) => `${({ asked: 'asked now', awarded: 'won a contract', general: 'general' } as Record<string, string>)[r.level] ?? r.level}: ${r.leads} leads, ${r.waiting} waiting, ${r.emailed_today} emailed today, ${r.replied} of ${r.emailed} replied`).join(' · ')}</p>}
      {outreach.buyers.byCountry?.length > 0 && <p className="mt-1 text-xs text-ink-600">By country: {outreach.buyers.byCountry.map((c: Json) => `${c.country_code} ${c.contacted}/${c.prospects}`).join(' · ')} (contacted/found)</p>}
    </section>}
    <section className="card">
      <h3 className="text-base">API and MCP usage (free beta)</h3>
      <p className="mt-1 text-xs text-ink-500">Keys created at /developers/keys. Calls are metered per key for future usage pricing (your decision).</p>
      {!apiUse?.keys?.length ? <p className="mt-3 text-ink-600">No API keys yet.</p> : <ul className="mt-3 space-y-1">{apiUse.keys.map((k: Json) => (
        <li key={k.prefix}>{k.prefix}… “{k.name}” · {k.email} · {k.status} · today {k.today} · 30 days {k.last30}</li>))}</ul>}
      {apiUse?.endpoints?.length > 0 && <p className="mt-2 text-xs text-ink-600">Last 30 days: {apiUse.endpoints.map((e: Json) => `${e.endpoint} ${e.calls}${e.errors ? ` (${e.errors} errors)` : ''}`).join(' · ')}</p>}
    </section>
    <section className="card">
      <h3 className="text-base">Country agents (search for buyers and suppliers)</h3>
      <p className="mt-1 text-xs text-ink-500">One agent per country we may email. Free source first (Wikidata; SAM.gov for the US), then a paid AI search shared by 5 countries at a time. {agents.length} countries; {agents.filter((a) => a.free_source === 'wikidata' || a.free_source === 'sam').length} with a working free source; {agents.filter((a) => a.free_source === 'none').length} with none (paid search only); {agents.filter((a) => a.last_run_at && Date.now() - new Date(a.last_run_at).getTime() < 86_400_000).length} searched in the last 24 hours.</p>
      {!agents.length ? <p className="mt-3 text-ink-600">Not started yet (the first runs create them).</p> : <details className="mt-3"><summary className="cursor-pointer">Show all {agents.length} countries</summary>
        <table className="mt-2 w-full text-xs"><thead><tr className="text-left text-ink-500"><th>Country</th><th>Free source</th><th>Last free run</th><th>Added (last / total)</th><th>Sectors covered</th><th>Companies with email (today / all)</th><th>Paid searches</th><th>Last paid sector</th></tr></thead>
          <tbody>{agents.map((a) => <tr key={a.country_code} className="border-t border-ink-100"><td>{a.country_code}</td>
            <td>{a.free_source === 'none' ? <span className="text-amber-700">none</span> : a.free_source ?? 'not run yet'}{a.last_error ? <span className="text-amber-700"> ({a.last_error})</span> : ''}</td>
            <td>{a.last_run_at ? new Date(a.last_run_at).toLocaleString() : '-'}</td><td>{a.last_added} / {a.companies_added}</td><td>{a.sectors_covered}</td>
            <td>{a.found_today} / {a.companies_found}</td><td>{a.paid_searches} ({a.paid_added} found)</td><td>{a.last_paid_sector ?? '-'}</td></tr>)}</tbody></table></details>}
    </section>
    <section className="card">
      <div className="flex flex-wrap items-center justify-between gap-2"><h3 className="text-base">Partner prospects</h3>
        <select aria-label="Status" className="input w-44 py-1" value={pStatus} onChange={(e) => setPStatus(e.target.value)}>
          <option value="">New suppliers (all statuses)</option>{['prospect', 'contacted', 'replied', 'applied', 'approved', 'rejected', 'not_suitable'].map((s) => <option key={s}>{s}</option>)}</select></div>
      <p className="mt-1 text-xs text-ink-500">Found by A20 (suppliers) and A16 (affiliate programmes) with evidence. A prospect is never shown as a partner; “approved” needs a note saying where the approval was seen.</p>
      {!prospects.length ? <p className="mt-3 text-ink-600">None yet.</p> : <ul className="mt-3 space-y-3">{prospects.map((p) => (
        <li key={p.id} className="border-t border-ink-100 pt-3">
          <div className="flex flex-wrap justify-between gap-2"><b><a className="underline" href={p.website} target="_blank" rel="noreferrer noopener">{p.name}</a> <span className="font-normal text-ink-500">{p.kind.replace(/_/g, ' ')}{p.country_code ? ` · ${p.country_code}` : ''}{p.network ? ` · ${p.network}` : ''}</span></b><span>{p.status}</span></div>
          <p className="text-xs text-ink-600">{[p.api_url && `API: ${p.api_url}`, p.feed_url && `Feed: ${p.feed_url}`, p.commission && `Terms: ${p.commission}`, p.requirements && `Needs: ${p.requirements}`, p.fulfilment && `Fulfilment: ${p.fulfilment}`, p.how_to_join && `Join: ${p.how_to_join}`].filter(Boolean).join(' · ') || 'No details stated on the source page.'}</p>
          {p.status_evidence && <p className="text-xs">Evidence: {p.status_evidence}</p>}
          <form className="mt-1 flex flex-wrap items-end gap-2" onSubmit={(e) => { e.preventDefault(); const f = new FormData(e.currentTarget); void post(`/admin/procurement/prospects/${p.id}/status`, { status: f.get('status'), evidence: String(f.get('evidence') || '') || undefined }); }}>
            <select name="status" className="input w-36 py-1" defaultValue={p.status}>{['prospect', 'contacted', 'replied', 'applied', 'approved', 'rejected', 'not_suitable'].map((s) => <option key={s}>{s}</option>)}</select>
            <input name="evidence" className="input w-64 py-1" placeholder="Evidence (required for approved)" maxLength={500} />
            <button className="btn-ghost">Save</button></form>
        </li>))}</ul>}
    </section>
    <section className="card">
      <h3 className="text-base">Weekly experiments</h3>
      <p className="mt-1 text-xs text-ink-500">A61 measures each one from real rows. When one ends you get an owner action: keep, kill or extend.</p>
      <ul className="mt-3 space-y-3">{exps.map((x) => (
        <li key={x.id} className="border-t border-ink-100 pt-3">
          <div className="flex flex-wrap justify-between gap-2"><b>{x.name}</b><span>{x.decision}</span></div>
          <p className="text-xs text-ink-600">{x.hypothesis}</p>
          <p>{x.metric.replace(/_/g, ' ')}: {x.result ?? 0}{x.target != null ? ` of ${x.target}` : ''} · {x.starts_on} to {x.ends_on}</p>
          {x.decision === 'running' && <div className="mt-1 flex gap-2">{['keep', 'kill', 'extend'].map((d) => <button key={d} className="btn-ghost" onClick={() => void post(`/admin/procurement/experiments/${x.id}/${d}`)}>{d[0]!.toUpperCase() + d.slice(1)}</button>)}</div>}
        </li>))}</ul>
    </section>
    <section className="card">
      <h3 className="text-base">Division demand</h3>
      {!demand ? <p className="mt-2 text-ink-600">Loading…</p> : <>
        <p className="mt-2">Business RFQs: {demand.rfq.total} posted, {demand.rfq.confirmed} confirmed, {demand.rfq.active} active.</p>
        <ul className="mt-2 list-disc pl-5">{demand.waitlist.length ? demand.waitlist.map((w: Json) => <li key={`${w.division}-${w.feature}`}>{w.division} / {w.feature}: {w.signups} sign-ups</li>) : <li>No early-access sign-ups yet.</li>}</ul>
      </>}
    </section>
  </div>);
}
