'use client';
import { useMemo, useState } from 'react';
import { affiliateLink, cleanTitle } from '@gacp/core';
import { BULK_POWDERS, POWDER_JARS, POWDER_MIN_KG, powderPriceText, STUDIO_PRODUCTS, studioPrice } from '@/lib/own-products';

export interface AffiliateProduct { slug: string; title: string; price: number; currency: string; earn?: number }
/** Only for people who joined; it comes from the private results API and is never written in the page or its script files. */
export interface AffiliateEarnings { rates: string[]; studioRate: number; powderRates: { jar: number; bulk: number } | null; country: string; products: AffiliateProduct[];
  /** Better terms for the first to join; the days start once we have seen their first post. */
  better?: { lines: string[]; active: boolean; endsOn: string | null } | null }
const SITE = 'https://buysense.online';
const money = (n: number, c: string) => new Intl.NumberFormat(c === 'INR' ? 'en-IN' : 'en-US', { style: 'currency', currency: c }).format(n);

const share = (price: number, rate: number) => money(Math.floor(price * rate * 100 + 1e-6) / 100, 'INR');

export function ShareButtons({ name, url, onShare }: { name: string; url: string; onShare?: () => void }) {
  const [copied, setCopied] = useState(false);
  return (
    <span className="flex flex-wrap gap-2">
      <button type="button" className="btn-ghost" onClick={() => { onShare?.(); void navigator.clipboard?.writeText(url).then(() => { setCopied(true); setTimeout(() => setCopied(false), 2000); }).catch(() => window.prompt('Copy this link', url)); }}>{copied ? 'Copied' : 'Copy link'}</button>
      {/* The shared text always carries the disclosure the affiliate terms ask for. */}
      <a className="btn-ghost" target="_blank" rel="noopener noreferrer" onClick={() => onShare?.()} href={`https://wa.me/?text=${encodeURIComponent(`${name}: ${url}\n(Affiliate link: I may earn a commission if you buy.)`)}`}>Share on WhatsApp</a>
    </span>
  );
}

/** Items an affiliate can promote. With a code each has its own link, and with their private details, what one sale would earn. */
export function AffiliateLinks({ code, products, country, mine = null, onShare }: { code: string | null; products: AffiliateProduct[]; country: string; mine?: AffiliateEarnings | null; onShare?: () => void }) {
  const [q, setQ] = useState(''); const [shown, setShown] = useState(12);
  const hits = useMemo(() => { const w = q.toLowerCase().split(/\s+/).filter(Boolean); return products.filter((p) => w.every((x) => p.title.toLowerCase().includes(x))); }, [q, products]);
  const row = (key: string, name: string, price: string, earn: string | null, path: string) => (
    <li key={key} className="flex flex-wrap items-center justify-between gap-3 border-t border-line py-3 text-sm">
      <span className="min-w-0 flex-1 basis-60"><a href={path} className="font-semibold text-ink-900 hover:underline">{name}</a><span className="block text-ink-600">{price}{earn && <> · you earn about <strong>{earn}</strong></>}</span></span>
      {code && <ShareButtons name={name} url={affiliateLink(SITE, path, code)} onShare={onShare} />}
    </li>
  );
  return (
    <div className="space-y-8">
      {code && <section className="card"><h2 className="text-lg">Your main link</h2>
        <p className="mt-1 break-all font-mono text-sm">{affiliateLink(SITE, '/', code)}</p>
        <div className="mt-3"><ShareButtons name="BuySense" url={affiliateLink(SITE, '/', code)} onShare={onShare} /></div>
        <p className="mt-3 text-sm text-ink-600">You can also add <code>?aff={code}</code> to the end of any page address on our site.</p></section>}
      {mine && <section className="card"><h2 className="text-lg">What you earn</h2>
        <ul className="mt-2 list-disc space-y-1 pl-5 text-sm text-ink-700">{mine.rates.map((r) => <li key={r}>{r}</li>)}</ul>
        {mine.better && <><h3 className="mt-4 text-base">{mine.better.active ? `Your better terms, until ${new Date(`${mine.better.endsOn}T12:00:00`).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' })}` : 'You are one of the first to join: better terms for 90 days'}</h3>
          <ul className="mt-2 list-disc space-y-1 pl-5 text-sm text-ink-700">{mine.better.lines.map((r) => <li key={r}>{r}</li>)}</ul>
          {!mine.better.active && <p className="mt-2 text-sm text-ink-700">The 90 days start when we have seen your first public post. Paste its link on your <a href="/affiliates/me" className="underline">private page</a>.</p>}</>}
        <p className="mt-2 text-sm text-ink-600">The amounts below are estimates for one item at today&apos;s price.</p></section>}
      <section className="card">
        <h2 className="text-lg">Our products</h2>
        <h3 className="mt-4 text-base">Bonsai, terrariums, succulents and house plants</h3>
        <p className="mt-1 text-sm text-ink-600">Plants and terrariums handmade in Lucknow, ordered on WhatsApp, shipped across India and abroad where plant import rules allow.</p>
        <ul className="mt-3">{STUDIO_PRODUCTS.map((p) => { const price = studioPrice(p.priceInr); return row(p.id, p.name, `${money(price, 'INR')} plus delivery`, mine ? money(Math.floor(price * mine.studioRate * 100 + 1e-6) / 100, 'INR') : null, `/our-products#${p.id}`); })}</ul>
        <h3 className="mt-8 text-base">Fruit, vegetable and spice powders</h3>
        <p className="mt-1 text-sm text-ink-600">Ordered on WhatsApp, delivery in India only. Bulk orders start at {POWDER_MIN_KG} kg in total; delivery and GST are extra. Please make no health or medical claims about them.</p>
        <ul className="mt-3">{BULK_POWDERS.map((p) => row(p.id, `${p.name}, bulk`, `${money(p.pricePerKg, 'INR')} per kg`, mine?.powderRates ? `${share(p.pricePerKg, mine.powderRates.bulk)} per kg` : null, `/our-products#${p.id}`))}</ul>
        <h4 className="mt-5 text-sm">In jars</h4>
        <ul className="mt-1">{POWDER_JARS.map((p) => row(p.id, `${p.name}, ${p.grams} g`, powderPriceText(p), mine?.powderRates ? share(p.priceInr, mine.powderRates.jar) : null, `/our-products#${p.id}`))}</ul>
        <h3 className="mt-8 text-base">Gifts, home, fashion and more</h3>
        {!products.length ? <p className="mt-2 text-sm text-ink-600">This list could not be loaded right now. Your main link works for every item we sell ourselves.</p> : <>
          <p className="mt-1 text-sm text-ink-600">{products.length} {products.length === 1 ? 'item' : 'items'} on sale for delivery to {country}.</p>
          <input className="input mt-3" type="search" value={q} onChange={(e) => { setQ(e.target.value); setShown(12); }} placeholder="Search these items" aria-label="Search these items" />
          <ul className="mt-3">{hits.slice(0, shown).map((p) => row(p.slug, cleanTitle(p.title, 90), money(p.price, p.currency), p.earn == null ? null : money(p.earn, p.currency), `/p/${p.slug}`))}</ul>
          {!hits.length && <p className="text-sm text-ink-600">No item matches that search.</p>}
          {hits.length > shown && <button type="button" className="btn-ghost mt-2" onClick={() => setShown(shown + 24)}>Show more</button>}
        </>}
      </section>
    </div>
  );
}
