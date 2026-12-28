'use client';
/**
 * Opt-in analytics (S25). Nothing is stored or sent until the visitor chooses "Allow". The choice is kept in
 * localStorage; a random per-tab session id (sessionStorage) groups page views. Cookie-free page counts are
 * kept by the server for everyone and need no consent.
 */
import { useEffect, useState } from 'react';
import { usePathname } from 'next/navigation';

const KEY = 'bs_analytics';
function sessionId() {
  try {
    let id = sessionStorage.getItem('bs_sid');
    if (!id) { id = crypto.randomUUID().replace(/-/g, ''); sessionStorage.setItem('bs_sid', id); }
    return id;
  } catch { return 'nostorage'; }
}
function source(): { source?: string; medium?: string } {
  const q = new URLSearchParams(location.search);
  if (q.get('utm_source')) return { source: q.get('utm_source')!.slice(0, 100), medium: (q.get('utm_medium') ?? undefined)?.slice(0, 50) };
  const r = document.referrer;
  if (!r) return {};
  try {
    const h = new URL(r).hostname;
    if (h === location.hostname) return {};
    if (/google\.|bing\.com|duckduckgo|yahoo\./.test(h)) return { source: h, medium: 'organic' };
    if (/facebook|instagram|pinterest|reddit|t\.co|x\.com/.test(h)) return { source: h, medium: 'social' };
    return { source: h, medium: 'referral' };
  } catch { return {}; }
}

export function AnalyticsConsent() {
  const path = usePathname();
  const [choice, setChoice] = useState<string | null | undefined>(undefined);
  useEffect(() => { try { setChoice(localStorage.getItem(KEY)); } catch { setChoice('denied'); } }, []);
  useEffect(() => {
    if (choice !== 'granted' || !path) return;
    const s = source();
    const returning = (() => { try { const v = localStorage.getItem('bs_seen'); localStorage.setItem('bs_seen', '1'); return !!v; } catch { return false; } })();
    void fetch('/api/events', { method: 'POST', headers: { 'content-type': 'application/json' }, keepalive: true,
      body: JSON.stringify({ event: 'page_view', sessionId: sessionId(), path: path.slice(0, 500), ...s, props: { returning } }) }).catch(() => undefined);
  }, [choice, path]);
  const decide = (v: 'granted' | 'denied') => { try { localStorage.setItem(KEY, v); } catch { /* storage off */ } setChoice(v); };
  if (choice !== null) return null;
  return (
    <div role="dialog" aria-label="Analytics choice" className="fixed inset-x-3 bottom-3 z-50 mx-auto max-w-xl rounded-lg border border-ink-200 bg-white p-2 text-xs shadow-lg sm:p-3 sm:text-sm">
      <p>May we count how you use BuySense to improve it? No advertising cookies, nothing sold. <a className="underline" href="/legal/privacy">Privacy</a></p>
      <div className="mt-1.5 flex gap-2 sm:mt-2">
        <button className="btn-primary text-xs" onClick={() => decide('granted')}>Allow</button>
        <button className="btn-ghost text-xs" onClick={() => decide('denied')}>No thanks</button>
      </div>
    </div>
  );
}
