'use client';
import { useState } from 'react';
import { ShareBar } from '../share/ShareBar';

/** What a verified business can share: card, catalogue, QR code and a badge for its own website. */
export function SharePack({ slug, company }: { slug: string; company: string }) {
  const [copied, setCopied] = useState(false);
  const site = typeof window === 'undefined' ? 'https://buysense.online' : window.location.origin; const page = `${site}/companies/${slug}`;
  const alt = `${company} on BuySense`.replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);
  const code = `<a href="${page}?utm_source=supplier-badge&utm_campaign=supplier-sharing"><img src="${page}/badge.svg" alt="${alt}" width="260" height="64"></a>`;
  return (
    <div className="mt-4 space-y-3 border-t border-line pt-4">
      <h3 className="text-base font-semibold">Share your business</h3>
      <div className="flex flex-wrap gap-2 text-sm"><a className="btn-ghost" href={`/companies/${slug}/card`}>Visiting card</a><a className="btn-ghost" href={`/companies/${slug}/catalogue`}>Catalogue (print or PDF)</a><a className="btn-ghost" href={`/companies/${slug}/qr.svg?download=1`}>QR code</a></div>
      <ShareBar url={page} text={`${company}: see what we sell and ask for a quote`} campaign="supplier-sharing" />
      <div className="text-sm">
        <p className="font-medium">Badge for your website</p>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={`/companies/${slug}/badge.svg`} alt={`${company} on BuySense`} width={260} height={64} className="my-2" />
        <label className="sr-only" htmlFor="badge-code">Badge code</label>
        <textarea id="badge-code" readOnly rows={3} className="input font-mono text-xs" value={code} />
        <button type="button" className="btn-ghost mt-2" onClick={async () => { try { await navigator.clipboard.writeText(code); setCopied(true); setTimeout(() => setCopied(false), 2000); } catch { /* the code can be selected by hand */ } }}>{copied ? 'Copied' : 'Copy badge code'}</button>
        <p className="mt-1 text-xs text-ink-500">The badge shows the month we checked your company. It stops showing if your page is switched off.</p>
      </div>
    </div>
  );
}
