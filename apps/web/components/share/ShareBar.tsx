'use client';
import { useState } from 'react';

const tagged = (url: string, source: string) => { const u = new URL(url); u.searchParams.set('utm_source', source); u.searchParams.set('utm_medium', 'share'); return u.toString(); };

/** Share links that open the visitor's own app; nothing is sent by us. */
export function ShareBar({ url, text, campaign }: { url: string; text: string; campaign: string }) {
  const [copied, setCopied] = useState(false);
  const link = (source: string) => { const u = new URL(tagged(url, source)); u.searchParams.set('utm_campaign', campaign); return u.toString(); };
  return (
    <div className="flex flex-wrap items-center gap-2 text-sm print:hidden" aria-label="Share">
      <button type="button" className="btn-ghost" onClick={async () => { try { await navigator.clipboard.writeText(link('copied-link')); setCopied(true); setTimeout(() => setCopied(false), 2000); } catch { window.prompt('Copy this link', link('copied-link')); } }}>{copied ? 'Link copied' : 'Copy link'}</button>
      <a className="btn-ghost" target="_blank" rel="noopener noreferrer" href={`https://wa.me/?text=${encodeURIComponent(`${text}\n${link('whatsapp')}`)}`}>WhatsApp</a>
      <a className="btn-ghost" target="_blank" rel="noopener noreferrer" href={`https://www.linkedin.com/sharing/share-offsite/?url=${encodeURIComponent(link('linkedin'))}`}>LinkedIn</a>
      <a className="btn-ghost" href={`mailto:?subject=${encodeURIComponent(text.slice(0, 120))}&body=${encodeURIComponent(`${text}\n\n${link('email')}`)}`}>Email</a>
    </div>
  );
}
