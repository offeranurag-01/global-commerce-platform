'use client';
import { useState } from 'react';
import { affiliateLink } from '@gacp/core';
import { READY_POSTS } from '@/lib/affiliate-posts';

export interface AffiliateProgress { copiedAt: string | null; postUrl: string | null; postChecked: boolean; realVisitors: number }
const SITE = 'https://buysense.online';

/** The affiliate's own clicks never count as real visitors, so their browser remembers which code is theirs. */
export function rememberOwnCode(code: string) { try { localStorage.setItem('bs_aff_own', code); } catch { /* storage off */ } }

/** Tells us what the affiliate did, with their private key or their sign-in. Returns an error text, or null when it was saved. */
export async function sendProgress(step: { copied: true } | { postUrl: string }, token: string | null): Promise<string | null> {
  const r = await fetch('/api/affiliates/progress', { method: 'POST', credentials: 'same-origin', keepalive: true, headers: { 'content-type': 'application/json' }, body: JSON.stringify({ ...step, ...(token ? { token } : {}) }) }).catch(() => null);
  if (r?.ok) return null;
  const d = await r?.json().catch(() => null);
  return typeof d?.message === 'string' ? d.message : 'This could not be saved. Please try again in a minute.';
}

/** First post, first real visitor, first sale (owner 24 Dec 2026): what is done, what comes next, and posts ready to copy. */
export function AffiliateSteps({ code, progress: p, sales, token, onChange }: { code: string; progress: AffiliateProgress; sales: number; token: string | null; onChange: () => Promise<void> }) {
  const [busy, setBusy] = useState(false); const [err, setErr] = useState(''); const [copied, setCopied] = useState('');
  const steps: [string, boolean, string][] = [
    ['Copy your link', !!p.copiedAt, 'Use the buttons below, or copy a ready-made post.'],
    ['Publish your first post', !!p.postUrl, p.postUrl ? (p.postChecked ? 'We have seen it.' : 'Thank you. We will open it and check that it works.') : 'Instagram, Facebook, YouTube, a blog, anywhere public. Then paste its link here.'],
    ['Get your first real visitor', p.realVisitors > 0, p.realVisitors > 0 ? `${p.realVisitors} so far.` : 'Someone who opens your link and looks around.'],
    ['Make your first sale', sales > 0, sales > 0 ? `${sales} so far.` : 'It shows here once the customer has paid.'],
  ];
  const next = steps.findIndex(([, done]) => !done);
  return (
    <section className="card">
      <h2 className="text-lg">{next < 0 ? 'All first steps done' : `Your next step: ${steps[next]![0].toLowerCase()}`}</h2>
      <ol className="mt-3 space-y-2 text-sm">{steps.map(([name, done, note], i) => (
        <li key={name} className="flex gap-3"><span className={`w-14 shrink-0 font-semibold ${done ? 'text-teal-700' : 'text-ink-600'}`}>{done ? 'Done' : `Step ${i + 1}`}</span><span><strong>{name}.</strong> {note}</span></li>))}</ol>
      {!p.postChecked && <form className="mt-4 flex flex-wrap items-end gap-2" onSubmit={async (e) => {
        e.preventDefault(); setBusy(true); setErr('');
        const raw = String(new FormData(e.currentTarget).get('post') ?? '').trim();
        const e2 = await sendProgress({ postUrl: /^https?:\/\//i.test(raw) ? raw : `https://${raw}` }, token);
        if (e2) setErr(e2); else await onChange();
        setBusy(false);
      }}>
        <div className="min-w-0 flex-1 basis-60"><label className="label" htmlFor="s-post">Link of your post</label><input id="s-post" name="post" required maxLength={490} defaultValue={p.postUrl ?? ''} inputMode="url" placeholder="https://www.instagram.com/p/…" className="input" /></div>
        <button className="btn-primary" disabled={busy}>{busy ? 'Saving…' : p.postUrl ? 'Change link' : 'I published it'}</button>
        <p className="w-full text-xs text-ink-600">Shared only in private chats, such as WhatsApp? Then leave this empty; your clicks will show here.</p>
        {err && <p role="alert" className="w-full text-sm text-danger">{err}</p>}
      </form>}
      <h3 className="mt-6 text-base">Posts ready to copy</h3>
      <p className="mt-1 text-sm text-ink-600">Download the reel or poster, copy the text and publish both. Your link and the disclosure are already in the text. Links in Instagram captions can&apos;t be tapped, so put your link in your bio too.</p>
      <ul className="mt-2">{READY_POSTS.map((r) => { const text = r.text.replace('{link}', affiliateLink(SITE, r.path, code)); return (
        <li key={r.id} className="border-t border-line py-3 text-sm"><strong>{r.title}</strong><p className="mt-1 whitespace-pre-line break-words text-ink-700">{text}</p>
          <div className="mt-2 flex flex-wrap gap-2">{r.files.map((x) => <a key={x.href} className="btn-ghost" href={x.href} download>{x.label}</a>)}
          <button type="button" className="btn-ghost" onClick={() => { if (!p.copiedAt) void sendProgress({ copied: true }, token);
            void navigator.clipboard?.writeText(text).then(() => { setCopied(r.id); setTimeout(() => setCopied(''), 2000); }).catch(() => window.prompt('Copy this post', text)); }}>{copied === r.id ? 'Copied' : 'Copy the text'}</button></div></li>); })}</ul>
    </section>
  );
}
