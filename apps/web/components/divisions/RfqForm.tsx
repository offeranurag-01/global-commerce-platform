'use client';
import { useEffect, useRef, useState } from 'react';
import { SERVED_COUNTRIES } from '@gacp/core';

// Owner's rule: every country except Pakistan and sanctioned ones (the API refuses those too).
const DELIVERY_COUNTRIES = SERVED_COUNTRIES;
import { Icon } from '@/components/ui/Icon';
import { REQUEST_UNITS, WHATSAPP_CONSENT_TEXT, type PurchaseBrief } from '@gacp/core';
import { formFetch, formErrorMessage } from '@/lib/form-errors';
import { FormDraft } from '@/lib/form-draft';
import { countStep, visitorCountry } from '@/lib/funnel';
import { BUSINESS } from '@/lib/business';

const CURRENCIES = ['USD', 'INR', 'GBP', 'EUR', 'CAD', 'AUD', 'SGD', 'AED'];

/** What happens after posting. Every step is something the system really does; nothing here is simulated. */
/**
 * 31 Dec: two requests stopped here because the old heading, "Request posted" with a tick, read as finished. The open step
 * comes first now, with the address used, so a typing mistake shows.
 */
function ConfirmStep({ email }: { email: string }) {
  return (
    <>
      <h2 className="flex items-center gap-2 text-xl"><Icon name="bell" className="text-teal-700" />One last step: open your email</h2>
      <p className="mt-2 text-ink-700">We sent a link to <strong className="break-all text-ink-900">{email}</strong>. Our search starts only when you click it.</p>
      <p className="mb-5 mt-2 text-sm text-ink-600">No email after two minutes? Look in your spam or promotions folder for {BUSINESS.email}. If the address above is wrong, send the request again with the right one.</p>
    </>
  );
}

function Progress({ confirmed }: { confirmed: boolean }) {
  const steps: [string, string, boolean][] = [
    ['Request received', 'Saved and copied to our purchasing desk.', true],
    ['Confirm by email', confirmed ? 'We sent you a link. The request starts when you click it.' : 'The confirmation email could not be sent right now. Please try again later.', false],
    ['We search', 'We start searching suppliers worldwide right away and email you what we have found within 24-48 hours (a search update, not a quote).', false],
    ['Quotes and matches', 'Real matches are emailed (at most once a day, 30 days). Any quote reaches you through BuySense, and you decide.', false],
  ];
  return (
    <ol className="mt-2 space-y-3">
      {steps.map(([t, x, done], i) => (
        <li key={t} className="flex gap-3">
          <span className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-xs font-bold ${done ? 'bg-teal-700 text-white' : i === 1 ? 'bg-amber-100 text-ink-900 ring-1 ring-amber-500' : 'bg-ink-100 text-ink-500'}`}>{done ? <Icon name="check" size={14} /> : i + 1}</span>
          <span><strong className="block text-sm text-ink-900">{t}</strong><span className="text-sm text-ink-600">{x}</span></span>
        </li>
      ))}
    </ol>
  );
}

/**
 * BuySense RFQ: post a request for quotation in three required fields and the delivery country (what, how much, email; 23 Dec: price ceiling optional); everything else is optional and folded away.
 * `brief` (25 Dec): the purchasing assistant's reading fills the fields, and its questions are answered in the form.
 * Payload is unchanged (POST /api/rfq: email, company, product, details, quantity, unit, maxUnitPrice, currency, neededBy, country, website).
 */
export function RfqForm({ defaultProduct, defaultDetails, brief }: { defaultProduct?: string; defaultDetails?: string; brief?: PurchaseBrief } = {}) {
  const [state, setState] = useState<'idle' | 'sending' | 'ok' | 'err'>('idle'); const [msg, setMsg] = useState(''); const [sent, setSent] = useState(false); const [sentTo, setSentTo] = useState('');
  const [country, setCountry] = useState(''); const [ref, setRef] = useState<string | undefined>();
  const [pre, setPre] = useState<{ product?: string; qty?: string; max?: string; cur?: string }>({});
  // Cookie-free counts (23 Dec): did a visitor start the form, and did posting work? Shows where people stop.
  const [started, setStarted] = useState(false);
  // 28 Dec: a service has no count of its own, so the quantity is optional and counts as one.
  const [unit, setUnit] = useState(brief?.unit && brief.unit !== 'pieces' ? brief.unit as string : ''); const service = unit === 'service';
  // Owner 29 Dec 2026 (initiative 4, monthly purchase needs): a repeat buyer says how often; it goes first in the details.
  const [often, setOften] = useState('');
  // Values kept from an earlier visit must be seen before they are sent: open the folded part when it holds any.
  const more = useRef<HTMLDetailsElement>(null);
  useEffect(() => { const d = more.current; if (d && ['details', 'maxUnitPrice', 'neededBy', 'company', 'whatsapp'].some((n) => d.querySelector<HTMLInputElement>(`[name="${n}"]`)?.value)) d.open = true; }, []);
  // The form is much longer than the answer: on a phone the answer's heading was above the screen after sending.
  const done = useRef<HTMLDivElement>(null);
  useEffect(() => { if (state === 'ok') done.current?.scrollIntoView({ block: 'start' }); }, [state]);
  const start = () => { if (!started) { setStarted(true); countStep('rfq_form_start', visitorCountry()); } };
  // The assistant's form starts from what the buyer wrote; a country they did not name is asked, not guessed from the visit.
  useEffect(() => { const m = document.cookie.match(/(?:^|; )market=([A-Z]{2})/); setCountry(brief ? brief.country ?? '' : m?.[1] ?? '');
    // Consultant code (owner 21 Dec): /rfq/new?ref=CODE links the request to the consultant who sent the client.
    const q = new URLSearchParams(window.location.search);
    const r = q.get('ref')?.toUpperCase(); if (r && /^[A-Z0-9]{6,12}$/.test(r)) setRef(r);
    // "Are you overpaying?" (22 Dec): one click from a checked quote line fills product, quantity and the price to beat.
    if (brief) { setPre({ product: brief.product || undefined, qty: brief.quantity ? String(brief.quantity) : undefined, max: brief.maxUnitPrice ? String(brief.maxUnitPrice) : undefined, cur: CURRENCIES.includes(brief.currency ?? '') ? brief.currency! : undefined }); return; }
    const num = (v: string | null) => (v && /^\d+(\.\d+)?$/.test(v) ? v : undefined);
    setPre({ product: q.get('product')?.slice(0, 300) || undefined, qty: num(q.get('qty')), max: num(q.get('max')), cur: CURRENCIES.includes(q.get('cur') ?? '') ? q.get('cur')! : undefined }); }, [brief]);
  if (state === 'ok') return (
    <div ref={done} className="card scroll-mt-32" role="status">
      {sent ? <ConfirmStep email={sentTo} /> : <h2 className="flex items-center gap-2 text-xl"><Icon name="checkCircle" className="text-teal-700" />Request received</h2>}
      <Progress confirmed={sent} />
      <button type="button" className="btn-ghost mt-6" onClick={() => setState('idle')}>Post another request</button>
    </div>
  );
  return (
    <form className="card space-y-5 p-6" onInput={(e) => { if (e.nativeEvent.isTrusted) start(); /* a restored draft is not a new start */ }} onSubmit={async (e) => {
      e.preventDefault(); setState('sending');
      const f = new FormData(e.currentTarget); const s = (k: string) => String(f.get(k) ?? '').trim() || undefined;
      const q = new URLSearchParams(window.location.search); // source tags from the link the buyer clicked
      const res = await formFetch('/api/rfq', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({
        email: s('email'), company: s('company'), product: s('product'), details: [often ? `Buys this every ${often}.` : null, s('details'), ...(brief?.questions ?? []).map((x, i) => (s(`answer${i}`) ? `${x} ${s(`answer${i}`)}` : null))].filter(Boolean).join('\n').slice(0, 3000) || undefined, quantity: Number(f.get('quantity')) || (service ? 1 : 0), unit: s('unit'),
        maxUnitPrice: Number(f.get('maxUnitPrice')) > 0 ? Number(f.get('maxUnitPrice')) : undefined, currency: s('currency'), neededBy: s('neededBy'), country: s('country')?.toUpperCase(), website: s('website'), ref, supplier: q.get('to') ?? undefined,
        whatsapp: s('whatsapp'), whatsappConsent: f.get('whatsappConsent') === 'on',
        utmSource: q.get('utm_source') ?? undefined, utmCampaign: q.get('utm_campaign') ?? undefined }) })
        .catch((x: Error) => { setState('err'); setMsg(x.message); countStep('rfq_submit_error', visitorCountry()); return null; });
      if (!res) return;
      const d = await res.json().catch(() => null);
      if (res.ok) { setSent(d?.status === 'confirmation_sent'); setSentTo(s('email') ?? ''); setState('ok'); countStep('rfq_submit_ok', visitorCountry()); }
      else { setState('err'); countStep('rfq_submit_error', visitorCountry()); setMsg(res.status >= 500 || res.status === 429 ? formErrorMessage(res.status, d) : (d?.message ?? 'Please check the form and try again.')); }
    }}>
      <div>
        <label className="label" htmlFor="rfq-product">What do you need?</label>
        <input id="rfq-product" name="product" key={pre.product ?? 'p'} defaultValue={pre.product ?? defaultProduct} required minLength={3} maxLength={300} className="input py-3 text-base" placeholder="e.g. Ergonomic office chair with lumbar support" />
      </div>
      <div className="grid gap-5 sm:grid-cols-2">
        <div>
          <label className="label" htmlFor="rfq-qty">{often ? 'Quantity each time' : 'Quantity'}{service && <span className="font-normal text-ink-500"> (optional)</span>}</label>
          <div className="flex">
            <input id="rfq-qty" name="quantity" key={pre.qty ?? 'q'} defaultValue={pre.qty} type="number" inputMode="numeric" min={1} step={1} required={!service} className="input min-w-0 rounded-r-none" placeholder={service ? '1' : '100'} />
            <label htmlFor="rfq-unit" className="sr-only">Unit</label>
            <select id="rfq-unit" name="unit" value={unit} onChange={(e) => setUnit(e.target.value)} className="input w-40 rounded-l-none border-l-0">{REQUEST_UNITS.map((u) => <option key={u} value={u === 'pieces' ? '' : u}>{u}</option>)}</select>
          </div>
        </div>
        <div><label className="label" htmlFor="rfq-country">Deliver to (any country)</label><select id="rfq-country" name="country" key={country} defaultValue={country} className="input"><option value="">Not decided</option>{DELIVERY_COUNTRIES.map(([code, name]) => <option key={code} value={code}>{name}</option>)}</select></div>
      </div>
      <div><label className="label" htmlFor="rfq-often">How often do you need this?</label>
        <select id="rfq-often" name="often" value={often} onChange={(e) => setOften(e.target.value)} className="input sm:w-64">
          <option value="">Just once</option><option value="week">Every week</option><option value="month">Every month</option><option value="3 months">Every 3 months</option>
        </select></div>
      <div><label className="label" htmlFor="rfq-email">Your email</label><input id="rfq-email" name="email" type="email" autoComplete="email" required maxLength={254} className="input" placeholder="you@company.com" /><p className="hint">Click the link we email you, and our search starts. What we find is sent here.</p></div>
      {(brief?.questions ?? []).length > 0 && (
        <fieldset className="space-y-3 rounded-xl border border-teal-700/20 bg-teal-50 p-4">
          <legend className="px-1 text-sm font-semibold text-ink-900">Suppliers will ask (answer what you can)</legend>
          {brief!.questions.map((x, i) => <div key={x}><label className="label" htmlFor={`rfq-a${i}`}>{x}</label><input id={`rfq-a${i}`} name={`answer${i}`} maxLength={200} className="input" /></div>)}
        </fieldset>
      )}
      <details ref={more} open={!!brief || !!pre.max} className="group rounded-xl border border-line bg-mist/60 px-4 py-3">
        <summary className="flex cursor-pointer list-none items-center justify-between text-sm font-semibold text-ink-800 [&::-webkit-details-marker]:hidden">More details (optional): price, date, specifications, WhatsApp<Icon name="plus" size={16} className="group-open:hidden" /><Icon name="minus" size={16} className="hidden group-open:block" /></summary>
        <div className="mt-4 space-y-4">
          <div><label className="label" htmlFor="rfq-details">Specifications, brands, certifications, delivery city</label><textarea id="rfq-details" name="details" defaultValue={defaultDetails} maxLength={3000} rows={3} className="input" /></div>
          <div className="grid gap-4 sm:grid-cols-2">
            <div><label className="label" htmlFor="rfq-by">{often ? 'First delivery' : 'Needed by'}</label><input id="rfq-by" name="neededBy" type="date" defaultValue={brief?.neededBy ?? undefined} className="input" /></div>
            <div><label className="label" htmlFor="rfq-company">Company</label><input id="rfq-company" name="company" maxLength={200} autoComplete="organization" className="input" /></div>
          </div>
          <div>
            <label className="label" htmlFor="rfq-max">{service ? 'Most you would pay' : 'Most you would pay per unit'} <span className="font-normal text-ink-500">(optional)</span></label>
            <div className="flex">
              <input id="rfq-max" name="maxUnitPrice" key={pre.max ?? 'm'} defaultValue={pre.max} type="number" inputMode="decimal" min={0.01} step="any" className="input rounded-r-none" placeholder="Leave empty if unsure" />
              <label htmlFor="rfq-cur" className="sr-only">Currency</label>
              <select id="rfq-cur" name="currency" defaultValue={pre.cur ?? (country === 'IN' ? 'INR' : 'USD')} key={`${country}${pre.cur ?? ''}`} className="input w-28 rounded-l-none border-l-0">{CURRENCIES.map((c) => <option key={c}>{c}</option>)}</select>
            </div>
          </div>
          <div>
            <label className="label" htmlFor="rfq-wa">WhatsApp number (optional)</label>
            <input id="rfq-wa" name="whatsapp" type="tel" autoComplete="tel" maxLength={24} className="input" placeholder="+91 98765 43210" />
            <label className="mt-2 flex items-start gap-2 text-sm text-ink-700"><input type="checkbox" name="whatsappConsent" className="mt-1" />
              <span>{WHATSAPP_CONSENT_TEXT}</span></label>
          </div>
        </div>
      </details>
      <div aria-hidden="true" className="hidden"><label htmlFor="rfq-web">Leave empty</label><input id="rfq-web" name="website" tabIndex={-1} autoComplete="off" /></div>
      <button className="btn-primary btn-lg w-full" disabled={state === 'sending'}>{state === 'sending' ? 'Sending…' : 'Send my request (free)'}</button>
      <p className="text-center text-xs text-ink-600">No sign-in, no payment. We never buy, pay or accept a quote for you.<br />BuySense is run by {BUSINESS.legalName}, {BUSINESS.address.city}, India. <a className="underline" href={`mailto:${BUSINESS.email}`}>{BUSINESS.email}</a></p>
      {state === 'err' && <p className="text-sm text-danger" role="alert">{msg}</p>}
      {!brief && <FormDraft id="rfq" />}
    </form>
  );
}
