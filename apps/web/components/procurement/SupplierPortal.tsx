'use client';
import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import { ApiError, api, day, money } from './api';
import { CountrySelect, CountryMultiSelect } from '../ui/CountryPicker';
import { WHATSAPP_CONSENT_TEXT } from '@gacp/core';
import { FormDraft } from '@/lib/form-draft';
import { utmFromUrl, withUtm } from '@/lib/utm';
import { SharePack } from './SharePack';
import { MatchingRequirements } from './MatchingRequirements';
import { MyOffers } from './MyOffers';

/** Supplier portal: register → owner verification → catalogue upload, open RFQs and quotes. Everything shown is real data. */

type Supplier = { public_page?: boolean; page_slug?: string | null; buys?: string[]; id: string; company: string; website: string | null; country_code: string; contact_name: string; kind: string; categories: string[]; ships_to: string[];
  status: 'pending' | 'verified' | 'rejected' | 'suspended'; status_note: string | null; created_at: string; shop_listing?: 'on' | 'off'; rfq_alerts?: boolean;
  shop_sync_result?: { listed: number; skippedCount?: number } | null;
  catalog_feed_url?: string | null; catalog_feed_synced_at?: string | null; catalog_feed_result?: FeedResult | null };
type FeedResult = { ok: boolean; saved: number; errors: string[] };
type Terms = { current: string; accepted: boolean; acceptedVersion?: string | null; acceptedAt: string | null; upcoming?: { version: string; effectiveFrom: string } | null;
  rates: { rfq: number | null; business: number | null; indiaDesk?: number | null }; rfqFeePerRequest?: boolean; feeModelPerDeal?: boolean; currentPerDeal?: boolean };
type Me = { email: string; supplier: Supplier | null; counts: { items: number; quotes: number } | null; terms: Terms | null };
type Rfq = { id: string; request_text: string; details: string | null; quantity: number | null; needed_by: string | null; country_code: string | null; created_at: string;
  quote_id: string | null; quote_status: string | null; quote_unit_price: number | null; quote_currency: string | null; fee_rate?: number | null; quote_fee_rate?: number | null };
const feePct = (r: number) => `${+(r * 100).toFixed(2)}%`;
type MyQuote = { id: string; status: string; unit_price: number; quantity: number; currency_code: string; shipping: number; tax: number; fees: number; lead_days: number;
  valid_until: string; created_at: string; request_text: string };
type Item = { sku: string; title: string; unit_price: number; currency_code: string; moq: number; stock: number | null };

const STATUS_TEXT: Record<Supplier['status'], string> = {
  pending: 'Waiting for verification. We check your website and business details, usually within 2 working days. You can upload your catalogue meanwhile.',
  verified: 'Verified. You can see open business RFQs and send quotes.',
  rejected: 'Not verified. Reply to our email if you can share more details.',
  suspended: 'Suspended. Please email info@buysense.online or WhatsApp +91 91515 54418.',
};
const KINDS = [['manufacturer', 'Manufacturer'], ['distributor', 'Distributor'], ['wholesaler', 'Wholesaler'], ['dropship', 'Dropshipping supplier'],
  ['print_on_demand', 'Print on demand'], ['digital', 'Digital goods'], ['software', 'Software'], ['other', 'Other']] as const;
const list = (s: string) => s.split(',').map((x) => x.trim()).filter(Boolean);

export function SupplierPortal() {
  const [me, setMe] = useState<Me | null>(null);
  const [signedOut, setSignedOut] = useState(false);
  const [err, setErr] = useState('');
  const [justRegistered, setJustRegistered] = useState(false);
  const load = useCallback(async () => {
    try { setMe(await api<Me>('supplier/me')); } catch (e) { if ((e as ApiError).status === 401) setSignedOut(true); else setErr((e as Error).message); }
  }, []);
  useEffect(() => { void load(); }, [load]);

  if (signedOut) return (
    <div className="card space-y-3">
      <h2 className="text-lg">Register your company</h2>
      <p className="text-sm text-ink-600">New here? Create a free account first; you then come straight back to this page to register your company.</p>
      <div className="flex flex-wrap gap-2">
        <Link href={`/account/signup?next=${encodeURIComponent(withUtm('/supplier'))}`} className="btn-primary">Create a free account</Link>
        <Link href={`/account/login?next=${encodeURIComponent(withUtm('/supplier'))}`} className="btn-ghost">I have an account: sign in</Link>
      </div>
    </div>
  );
  if (err) return <p role="alert" className="text-danger">{err}</p>;
  if (!me) return <p className="text-ink-500">Loading…</p>;
  if (!me.supplier) return <Register email={me.email} onDone={() => { setJustRegistered(true); window.scrollTo({ top: 0 }); void load(); }} />;
  const s = me.supplier;
  return (
    <div className="space-y-6">
      {justRegistered && (
        <div role="status" className="card border-teal-200 bg-teal-50 text-teal-900">
          <div className="flex items-start justify-between gap-3">
            <div>
              <h2 className="text-lg">Thank you for registering, {s.company}</h2>
              <p className="mt-1 text-sm">We will verify your company and get back to you at {me.email}. Meanwhile you can accept the supplier terms and upload your catalogue below.</p>
            </div>
            <button type="button" className="text-sm underline" onClick={() => setJustRegistered(false)}>Close</button>
          </div>
        </div>)}
      <div className="card">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-lg">{s.company}</h2>
          <span className={`rounded-full px-3 py-1 text-xs font-semibold ${s.status === 'verified' ? 'bg-teal-50 text-teal-800' : 'bg-ink-50 text-ink-700'}`}>{s.status}</span>
        </div>
        <p className="mt-2 text-sm text-ink-600">{STATUS_TEXT[s.status]}</p>
        {s.status_note && s.status !== 'verified' && <p className="mt-1 text-sm text-ink-600">Note: {s.status_note}</p>}
        <p className="mt-2 text-xs text-ink-500">{me.counts?.items ?? 0} catalogue items · {me.counts?.quotes ?? 0} quotes · registered {day(s.created_at)}</p>
        {s.status === 'verified' && (
          <label className="mt-3 flex items-center gap-2 text-sm">
            <input type="checkbox" checked={s.rfq_alerts !== false} onChange={async (e) => { await api('supplier/alerts', { method: 'PUT', body: { on: e.target.checked } }); void load(); }} />
            Email me new requests for quotation that match what I sell (at most one email a day)
          </label>)}
      </div>
      {(s.status === 'pending' || s.status === 'verified') && <PageCard s={s} onDone={load} />}
      {(s.status === 'pending' || s.status === 'verified') && me.terms && <TermsCard terms={me.terms} onDone={load} />}
      {(s.status === 'pending' || s.status === 'verified') && <MatchingRequirements />}
      {s.status === 'verified' && <MyOffers canAdd={!!me.terms?.accepted} />}
      {s.status === 'verified' && <OpenRfqs canQuote={!!me.terms?.accepted} perRequest={!!me.terms?.rfqFeePerRequest} />}
      {(s.status === 'pending' || s.status === 'verified') && <Catalogue shopOn={s.status === 'verified' && s.shop_listing === 'on'} feed={{ url: s.catalog_feed_url ?? null, at: s.catalog_feed_synced_at ?? null, result: s.catalog_feed_result ?? null }} />}
      <MyQuotes />
    </div>
  );
}

function PageCard({ s, onDone }: { s: Supplier; onDone: () => void }) {
  const [busy, setBusy] = useState(false);
  const live = s.status === 'verified' && s.public_page && s.page_slug;
  async function toggle(on: boolean) { setBusy(true); try { await api('supplier/page', { method: 'PUT', body: { on } }); onDone(); } finally { setBusy(false); } }
  return (
    <div className="card">
      <h2 className="text-lg">Your free business page</h2>
      <p className="mt-1 text-sm text-ink-600">Name, country, what you sell and buy, and catalogue item names. Never your contact name, email, phone or website: buyers ask for a quote through BuySense.</p>
      <label className="mt-3 flex items-center gap-2 text-sm">
        <input type="checkbox" disabled={busy} checked={!!s.public_page} onChange={(e) => void toggle(e.target.checked)} />
        Show my business page{s.status !== 'verified' ? ' (it goes live once we have verified your company)' : ''}
      </label>
      {live && <p className="mt-2 text-sm">Live at <a className="underline" href={`/companies/${s.page_slug}`}>/companies/{s.page_slug}</a></p>}
      {live ? <SharePack slug={s.page_slug!} company={s.company} /> : <p className="mt-2 text-sm text-ink-600">Once it is live you also get a visiting card with a QR code, a catalogue to print, and a badge for your website.</p>}
    </div>
  );
}

function Register({ email, onDone }: { email: string; onDone: () => void }) {
  const [busy, setBusy] = useState(false); const [err, setErr] = useState('');
  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault(); setErr('');
    const f = new FormData(e.currentTarget); const s = (k: string) => String(f.get(k) ?? '').trim();
    if (!s('country')) { setErr('Choose your country from the list.'); return; }
    setBusy(true);
    try {
      await api('supplier/register', { body: { company: s('company'), contactName: s('contactName'), website: s('website'), country: s('country'), phone: s('phone'), kind: s('kind'),
        categories: list(s('categories')), shipsTo: list(s('shipsTo')), description: s('description'), buys: list(s('buys')), publicPage: f.get('publicPage') === 'on', whatsappConsent: f.get('whatsappConsent') === 'on', acceptTerms: f.get('acceptTerms') === 'on', ...utmFromUrl() } });
      onDone();
    } catch (e2) { setErr((e2 as Error).message); } finally { setBusy(false); }
  }
  return (
    <form onSubmit={submit} className="card grid gap-3 sm:grid-cols-2">
      <h2 className="text-lg sm:col-span-2">Register your company</h2>
      <p className="text-sm text-ink-600 sm:col-span-2">Signed in as {email}. Quotes and messages go to this address.</p>
      <label className="text-sm">Company name<input name="company" required minLength={2} maxLength={200} className="input mt-1" /></label>
      <label className="text-sm">Contact name<input name="contactName" required maxLength={120} className="input mt-1" /></label>
      <label className="text-sm">Website<input name="website" type="url" placeholder="https://" className="input mt-1" /></label>
      <label className="text-sm">Phone or WhatsApp, with country code (optional)<input name="phone" type="tel" placeholder="+91 98765 43210" className="input mt-1" /></label>
      <CountrySelect name="country" label="Country" required />
      <label className="text-sm">Business type<select name="kind" className="input mt-1">{KINDS.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></label>
      <label className="text-sm">Categories (comma separated)<input name="categories" placeholder="office furniture, lighting" className="input mt-1" /></label>
      <CountryMultiSelect name="shipsTo" label="Countries you ship to" />
      <label className="text-sm sm:col-span-2">What your business buys (optional, comma separated)<input name="buys" placeholder="raw materials, packaging, machinery" className="input mt-1" /></label>
      <label className="text-sm sm:col-span-2">About your business (optional)<textarea name="description" maxLength={2000} rows={3} className="input mt-1" /></label>
      <label className="flex items-start gap-2 text-sm sm:col-span-2"><input type="checkbox" name="publicPage" defaultChecked className="mt-1" />
        <span><strong>Give my business a free public page</strong> on BuySense (company name, country, what we sell and buy, catalogue item names). It goes live once we have verified you. Your contact name, email, phone and website are never shown. You can switch it off any time.</span></label>
      <label className="flex items-start gap-2 text-sm sm:col-span-2"><input type="checkbox" name="whatsappConsent" className="mt-1" />
        <span>{WHATSAPP_CONSENT_TEXT}</span></label>
      <label className="flex items-start gap-2 text-sm sm:col-span-2"><input type="checkbox" name="acceptTerms" required className="mt-1" />
        <span>I confirm the details are true, that I may quote for this business, and that quotes I send are real offers valid until the date I give. BuySense earns a commission only on completed orders it arranges, under the supplier terms you accept before quoting.</span></label>
      {err && <p role="alert" className="text-sm text-danger sm:col-span-2">{err}</p>}
      <div className="sm:col-span-2"><button disabled={busy} className="btn-primary">{busy ? 'Sending…' : 'Register for verification'}</button></div>
      <FormDraft id="supplier-register" />
    </form>
  );
}

function CatalogueLink({ feed, onSynced }: { feed: { url: string | null; at: string | null; result: FeedResult | null }; onSynced: () => void }) {
  const [url, setUrl] = useState(feed.url ?? ''); const [busy, setBusy] = useState(false);
  const [state, setState] = useState<{ url: string | null; at: string | null; result: FeedResult | null }>(feed); const [err, setErr] = useState('');
  async function save(next: string | null) {
    setBusy(true); setErr('');
    try {
      const r = await api<{ ok: boolean; url: string | null; result: FeedResult | null }>('supplier/catalog/link', { method: 'PUT', body: { url: next } });
      setState({ url: r.url, at: r.result ? new Date().toISOString() : null, result: r.result }); if (!next) setUrl(''); if (r.result?.ok) onSynced();
    } catch (e) { setErr((e as Error).message); } finally { setBusy(false); }
  }
  return (
    <form className="space-y-2 border-t border-ink-100 pt-3" onSubmit={(e) => { e.preventDefault(); void save(url.trim() || null); }}>
      <h3 className="text-base font-semibold">Or link your price list</h3>
      <p className="text-sm text-ink-600">Already publish a CSV price list on your website? Paste its https link. We read it now and then once a day, so buyers see your current prices, MOQ and stock. Same columns as the upload; up to 2 MB.</p>
      <div className="flex flex-wrap gap-2">
        <input type="url" inputMode="url" placeholder="https://yourcompany.com/pricelist.csv" value={url} onChange={(e) => setUrl(e.target.value)} className="input min-w-[16rem] flex-1" disabled={busy} />
        <button className="btn-primary" disabled={busy || !url.trim()}>{busy ? 'Reading…' : 'Save and read now'}</button>
        {state.url && <button type="button" className="btn-secondary" disabled={busy} onClick={() => void save(null)}>Remove link</button>}
      </div>
      {err && <p role="alert" className="text-sm text-danger">{err}</p>}
      {state.url && state.result && (state.result.ok
        ? <p className="text-sm text-success">Last read {state.at ? day(state.at) : 'just now'}: {state.result.saved} rows saved. We read it again every day.</p>
        : <ul role="alert" className="list-disc pl-5 text-sm text-danger">{state.result.errors.map((x) => <li key={x}>{x}</li>)}</ul>)}
    </form>
  );
}
type CatalogFile = { id: string; file_name: string; status: 'received' | 'added' | 'rejected'; status_note: string | null; created_at: string };
const csvCell = (v: unknown) => {
  const t = v == null ? '' : v instanceof Date ? v.toISOString().slice(0, 10) : String(v);
  return /[",\n\r]/.test(t) ? `"${t.replace(/"/g, '""')}"` : t;
};
/** First sheet of an .xlsx file as CSV text, read in the browser (same columns as the CSV upload). */
async function xlsxToCsv(file: File): Promise<string> {
  const { readSheet } = await import('read-excel-file/browser');
  const rows = await readSheet(file);
  return rows.filter((r) => r.some((c) => c != null && String(c).trim() !== '')).map((r) => r.map(csvCell).join(',')).join('\n');
}
async function sendCatalogFile(file: File, type: string): Promise<void> {
  const res = await fetch(`/api/supplier/catalog/file?name=${encodeURIComponent(file.name)}`, { method: 'PUT', credentials: 'same-origin', headers: { 'content-type': type }, body: file });
  if (!res.ok) {
    const d = await res.json().catch(() => null);
    throw new Error(typeof d?.message === 'string' ? d.message : res.status === 413 ? 'This file is over 5 MB.' : 'Upload failed. Please try again.');
  }
}

function Catalogue({ shopOn, feed }: { shopOn: boolean; feed: { url: string | null; at: string | null; result: FeedResult | null } }) {
  const [items, setItems] = useState<Item[] | null>(null); const [msg, setMsg] = useState(''); const [errs, setErrs] = useState<string[]>([]); const [busy, setBusy] = useState(false);
  const [files, setFiles] = useState<CatalogFile[]>([]);
  const load = useCallback(async () => {
    setItems(await api<Item[]>('supplier/catalog').catch(() => []));
    setFiles(await api<CatalogFile[]>('supplier/catalog/files').catch(() => []));
  }, []);
  useEffect(() => { void load(); }, [load]);
  async function upload(file: File) {
    setBusy(true); setMsg(''); setErrs([]);
    try {
      const ext = (file.name.match(/\.([a-z0-9]+)$/i)?.[1] ?? '').toLowerCase();
      if (ext === 'pdf' || ext === 'xls') {
        // Not read automatically: our team adds these by hand. Say so plainly.
        if (file.size > 5 * 1024 * 1024) throw new Error('This file is over 5 MB. Please split it or send a CSV or .xlsx file.');
        await sendCatalogFile(file, ext === 'pdf' ? 'application/pdf' : 'application/vnd.ms-excel');
        setMsg(`Thank you. We received ${file.name}. Our team will read it and add your items, then email you. For instant listing, upload a CSV or .xlsx file with the columns below.`);
        void load(); return;
      }
      let csv: string;
      if (ext === 'xlsx') {
        if (file.size > 5 * 1024 * 1024) throw new Error('This file is over 5 MB. Please split it into smaller files.');
        csv = await xlsxToCsv(file).catch(() => { throw new Error('We could not read this Excel file. Save it again as .xlsx or CSV and retry.'); });
      } else if (ext === 'csv' || ext === 'txt' || file.type === 'text/csv') csv = await file.text();
      else throw new Error('Please upload a CSV, Excel (.xlsx or .xls) or PDF file.');
      if (csv.length > 90_000) throw new Error('This catalogue is too big for one upload (about 90 KB of text). Please split it into smaller files.');
      const r = await api<{ saved: number; errors: string[]; shop?: { listed: number; withdrawn: number } | null }>('supplier/catalog', { method: 'PUT', body: { csv } });
      if (r.errors.length) setErrs(r.errors); else { setMsg(`${r.saved} rows saved.${r.shop ? ` ${r.shop.listed} US item${r.shop.listed === 1 ? '' : 's'} in the BuySense shop pipeline${r.shop.withdrawn ? `, ${r.shop.withdrawn} withdrawn` : ''}.` : ''}`); void load(); }
    } catch (e) { setErrs([(e as Error).message]); } finally { setBusy(false); }
  }
  return (
    <div className="card space-y-3">
      <h2 className="text-lg">Catalogue</h2>
      <p className="text-sm text-ink-600">Upload a CSV or Excel (.xlsx) file with the columns <code>sku, title, unit_price, currency</code> and optionally <code>category, moq, lead_days, stock, ships_from, url, us_shipping</code> (your shipping cost per unit to a US address). in the first row (first sheet for Excel). Re-uploading a SKU updates it. Up to 1,000 rows per file. Only have a PDF price list or an old .xls file? Upload it too: our team reads it and adds your items by hand, then emails you. Your catalogue is not published on the shop automatically: US-stocked items can be sold in the BuySense shop only after we agree dropship terms with you in writing.</p>
      {shopOn && <p className="rounded-lg bg-teal-50 p-3 text-sm text-teal-800">Dropship agreed: your US-stocked items (ships_from US, USD, us_shipping given, minimum order 1) are sold in the BuySense shop. Our team sends you each order by email to ship. Re-upload your CSV to update cost and stock; items you remove or mark out of stock leave the shop.</p>}
      <input type="file" accept=".csv,text/csv,.xlsx,.xls,.pdf,application/pdf,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/vnd.ms-excel" disabled={busy} onChange={(e) => { const f = e.target.files?.[0]; if (f) void upload(f); e.target.value = ''; }} className="text-sm" />
      {msg && <p className="text-sm text-success">{msg}</p>}
      {errs.length > 0 && <ul role="alert" className="list-disc pl-5 text-sm text-danger">{errs.map((x) => <li key={x}>{x}</li>)}</ul>}
      {items && items.length > 0 && (
        <div className="overflow-x-auto"><table className="w-full text-left text-sm">
          <thead className="text-ink-500"><tr><th className="py-1 pr-3">SKU</th><th className="pr-3">Title</th><th className="pr-3">Price</th><th className="pr-3">MOQ</th><th>Stock</th></tr></thead>
          <tbody>{items.slice(0, 50).map((i) => <tr key={i.sku} className="border-t border-ink-100"><td className="py-1 pr-3">{i.sku}</td><td className="pr-3">{i.title}</td>
            <td className="pr-3">{money(i.unit_price, i.currency_code)}</td><td className="pr-3">{i.moq}</td><td>{i.stock ?? '—'}</td></tr>)}</tbody>
        </table>{items.length > 50 && <p className="mt-1 text-xs text-ink-500">Showing 50 of {items.length}.</p>}</div>
      )}
      {items && items.length === 0 && <p className="text-sm text-ink-500">No items uploaded yet.</p>}
      {files.length > 0 && (
        <div className="text-sm">
          <h3 className="font-semibold">Files sent to our team</h3>
          <ul className="mt-1 space-y-1 text-ink-600">{files.map((f) => (
            <li key={f.id}>{f.file_name} · {day(f.created_at)} · {f.status === 'received' ? 'received, our team will add the items' : f.status === 'added' ? 'items added' : 'not added'}{f.status_note ? ` (${f.status_note})` : ''}</li>))}</ul>
        </div>)}
      <CatalogueLink feed={feed} onSynced={() => void load()} />
    </div>
  );
}

function TermsCard({ terms, onDone }: { terms: Terms; onDone: () => void }) {
  const [busy, setBusy] = useState(false); const [err, setErr] = useState('');
  const pct = (r: number | null | undefined) => r == null ? '—' : `${+(r * 100).toFixed(2)}%`;
  const desk = terms.rates.indiaDesk != null ? `, India sourcing desk ${pct(terms.rates.indiaDesk)}` : '';
  const rfqText = terms.rfqFeePerRequest ? 'RFQ: the fee shown on each request before you quote' : `RFQ ${pct(terms.rates.rfq)}`;
  const perDeal = !!terms.feeModelPerDeal;
  const feeText = perDeal ? 'fees agreed project by project (the fee shown on each request before you quote) or deal by deal in writing, no fixed percentage' : `${rfqText}, Business ${pct(terms.rates.business)}${desk}`;
  if (terms.accepted && terms.acceptedVersion !== terms.current && terms.currentPerDeal) return (
    <form onSubmit={accept} className="card space-y-3">
      <h2 className="text-lg">New supplier terms: no fixed percentage</h2>
      <p className="text-sm text-ink-600">You accepted version {terms.acceptedVersion}. The <Link href="/supplier/terms" target="_blank" className="underline">new terms (version {terms.current})</Link> set no commission percentage: our fee is agreed project by project (shown on each request before you quote) or deal by deal in writing. Everything else is unchanged. You keep your current version until you accept.</p>
      <label className="flex items-start gap-2 text-sm"><input type="checkbox" required className="mt-1" />
        <span>I have read the new supplier terms and accept them for my company.</span></label>
      {err && <p role="alert" className="text-sm text-danger">{err}</p>}
      <button disabled={busy} className="btn-primary">{busy ? 'Saving…' : 'Accept the new terms'}</button>
    </form>
  );
  if (terms.accepted) return (
    <div className="card text-sm text-ink-600">
      <p>Supplier terms version {terms.acceptedVersion} accepted on {day(terms.acceptedAt!)} (<Link href={`/supplier/terms?version=${terms.acceptedVersion}`} className="underline">read them</Link>). Your fees: {feeText}, only on completed orders, invoiced monthly after the 30-day return window. You keep this version until you accept a newer one.</p>
    </div>
  );
  async function accept(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault(); setBusy(true); setErr('');
    try { await api('supplier/terms/accept', { body: { version: terms.current, accept: true } }); onDone(); }
    catch (e2) { setErr((e2 as Error).message); } finally { setBusy(false); }
  }
  return (
    <form onSubmit={accept} className="card space-y-3">
      <h2 className="text-lg">Supplier terms</h2>
      <p className="text-sm text-ink-600">Before you send quotes or sell in the BuySense shop, please read and accept our <Link href="/supplier/terms" target="_blank" className="underline">supplier terms</Link> (version {terms.current}).
        In short: registering, listing and quoting are free; you pay a fee only on completed orders ({feeText}), never two fees on one order; dropship suppliers pay no commission.</p>
      {terms.upcoming && <p className="text-xs text-ink-500">A new version (<Link href={`/supplier/terms?version=${terms.upcoming.version}`} target="_blank" className="underline">{terms.upcoming.version}</Link>) applies to suppliers who accept from {day(terms.upcoming.effectiveFrom)}. If you accept now, you keep version {terms.current}.</p>}
      <label className="flex items-start gap-2 text-sm"><input type="checkbox" required className="mt-1" />
        <span>I have read the supplier terms and accept them for my company.</span></label>
      {err && <p role="alert" className="text-sm text-danger">{err}</p>}
      <button disabled={busy} className="btn-primary">{busy ? 'Saving…' : 'Accept the supplier terms'}</button>
    </form>
  );
}

function OpenRfqs({ canQuote, perRequest }: { canQuote: boolean; perRequest: boolean }) {
  const [rfqs, setRfqs] = useState<Rfq[] | null>(null); const [open, setOpen] = useState<string | null>(null);
  const load = useCallback(async () => setRfqs(await api<Rfq[]>('supplier/rfqs').catch(() => [])), []);
  useEffect(() => { void load(); }, [load]);
  return (
    <div className="card space-y-3">
      <h2 className="text-lg">Open requests for quotation</h2>
      <p className="text-sm text-ink-600">Real requests from business buyers. We share the buyer's details once the order is final and both sides have agreed to our terms.</p>
      {!canQuote && <p className="text-sm text-ink-500">Accept the supplier terms above to send quotes.</p>}
      {rfqs === null && <p className="text-sm text-ink-500">Loading…</p>}
      {rfqs?.length === 0 && <p className="text-sm text-ink-500">No open requests for your delivery countries right now. New ones appear here as buyers post them.</p>}
      {rfqs?.map((r) => (
        <div key={r.id} className="rounded-lg border border-ink-100 p-3">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <p className="font-semibold">{r.quantity ? `${r.quantity} × ` : ''}{r.request_text}</p>
            <p className="text-xs text-ink-500">{r.country_code ? `Deliver to ${r.country_code}` : ''}{r.needed_by ? ` · needed by ${day(r.needed_by)}` : ''} · posted {day(r.created_at)}</p>
          </div>
          {r.details && <p className="mt-1 whitespace-pre-line text-sm text-ink-600">{r.details}</p>}
          {perRequest && (r.quote_fee_rate != null
            ? <p className="mt-1 text-sm text-ink-700">BuySense fee on this request: <b>{feePct(r.quote_fee_rate)}</b> of order value (excluding tax and shipping), due only on a completed order. Fixed when you quoted.</p>
            : r.fee_rate != null
              ? <p className="mt-1 text-sm text-ink-700">BuySense fee on this request: <b>{feePct(r.fee_rate)}</b> of order value (excluding tax and shipping), due only on a completed order. By quoting you accept this fee for this request.</p>
              : <p className="mt-1 text-sm text-ink-500">BuySense has not stated its fee for this request yet. You can quote once it appears here.</p>)}
          {r.quote_id && <p className="mt-1 text-sm">Your quote: {r.quote_unit_price != null && r.quote_currency ? `${money(r.quote_unit_price, r.quote_currency)} per unit` : ''} ({r.quote_status})</p>}
          {open === r.id ? <QuoteForm rfq={r} onDone={() => { setOpen(null); void load(); }} />
            : r.quote_status !== 'accepted' && <button onClick={() => setOpen(r.id)} disabled={!canQuote || (perRequest && r.fee_rate == null && r.quote_fee_rate == null)} title={canQuote ? undefined : 'Accept the supplier terms above first'} className="btn-ghost mt-2">{r.quote_id ? 'Update quote' : 'Send a quote'}</button>}
        </div>
      ))}
    </div>
  );
}

function QuoteForm({ rfq, onDone }: { rfq: Rfq; onDone: () => void }) {
  const [err, setErr] = useState(''); const [busy, setBusy] = useState(false);
  const week = new Date(Date.now() + 14 * 86400_000).toISOString().slice(0, 10);
  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault(); setBusy(true); setErr('');
    const f = new FormData(e.currentTarget); const n = (k: string) => Number(f.get(k) || 0);
    try {
      await api(`supplier/rfqs/${rfq.id}/quote`, { body: { unitPrice: n('unitPrice'), quantity: n('quantity'), currency: String(f.get('currency')).toUpperCase(), shipping: n('shipping'),
        tax: n('tax'), fees: n('fees'), leadDays: n('leadDays'), validUntil: String(f.get('validUntil')), notes: String(f.get('notes') ?? '').trim() } });
      onDone();
    } catch (e2) { setErr((e2 as Error).message); } finally { setBusy(false); }
  }
  return (
    <form onSubmit={submit} className="mt-3 grid gap-2 sm:grid-cols-4">
      <label className="text-xs">Unit price<input name="unitPrice" type="number" step="0.01" min="0.01" required className="input mt-1" /></label>
      <label className="text-xs">Quantity<input name="quantity" type="number" min="1" required defaultValue={rfq.quantity ?? 1} className="input mt-1" /></label>
      <label className="text-xs">Currency<input name="currency" required pattern="[A-Za-z]{3}" maxLength={3} defaultValue="USD" className="input mt-1 uppercase" /></label>
      <label className="text-xs">Lead time (days)<input name="leadDays" type="number" min="0" max="365" required className="input mt-1" /></label>
      <label className="text-xs">Shipping total<input name="shipping" type="number" step="0.01" min="0" defaultValue="0" className="input mt-1" /></label>
      <label className="text-xs">Tax total<input name="tax" type="number" step="0.01" min="0" defaultValue="0" className="input mt-1" /></label>
      <label className="text-xs">Other fees<input name="fees" type="number" step="0.01" min="0" defaultValue="0" className="input mt-1" /></label>
      <label className="text-xs">Valid until<input name="validUntil" type="date" required defaultValue={week} className="input mt-1" /></label>
      <label className="text-xs sm:col-span-4">Notes (warranty, payment terms, specs)<textarea name="notes" maxLength={1000} rows={2} className="input mt-1" /></label>
      {err && <p role="alert" className="text-sm text-danger sm:col-span-4">{err}</p>}
      <div className="flex gap-2 sm:col-span-4"><button disabled={busy} className="btn-primary">{busy ? 'Sending…' : 'Submit quote'}</button>
        <button type="button" onClick={onDone} className="btn-ghost">Cancel</button></div>
    </form>
  );
}

function MyQuotes() {
  const [qs, setQs] = useState<MyQuote[] | null>(null);
  const load = useCallback(async () => setQs(await api<MyQuote[]>('supplier/quotes').catch(() => [])), []);
  useEffect(() => { void load(); }, [load]);
  if (!qs || qs.length === 0) return null;
  return (
    <div className="card space-y-2">
      <h2 className="text-lg">Your quotes</h2>
      {qs.map((q) => {
        const total = q.unit_price * q.quantity + q.shipping + q.tax + q.fees;
        return (
          <div key={q.id} className="flex flex-wrap items-center justify-between gap-2 border-t border-ink-100 pt-2 text-sm">
            <span>{q.quantity} × {q.request_text} · {money(total, q.currency_code)} total · {q.lead_days} days · valid to {day(q.valid_until)}</span>
            <span className="flex items-center gap-2"><span className="font-semibold">{q.status}</span>
              {q.status === 'submitted' && <button onClick={async () => { await api(`supplier/quotes/${q.id}/withdraw`, { body: {} }).catch(() => null); void load(); }} className="btn-ghost">Withdraw</button>}</span>
          </div>
        );
      })}
    </div>
  );
}
