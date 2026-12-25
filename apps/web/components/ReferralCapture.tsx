'use client';
import { useEffect } from 'react';
import { AFFILIATE_CODE, AFFILIATE_LINK_DAYS } from '@gacp/core';
import { onRealPerson } from '@/lib/real-person';

const DAY = 86400_000;
/**
 * Remembers a ?ref=CODE referral link for 30 days so checkout can apply the friend discount (A38), and an affiliate's
 * ?aff=CODE link so a purchase can be credited (owner 24 Dec 2026). The latest affiliate link wins. A visit is counted once a day per browser,
 * and once more as a real visitor when a person uses the page; never in the affiliate's own browser or in one that opened Admin.
 */
export function ReferralCapture() {
  useEffect(() => {
    const q = new URLSearchParams(location.search);
    const ref = q.get('ref')?.toUpperCase();
    if (ref && /^[A-Z0-9]{6,12}$/.test(ref)) try { localStorage.setItem('bs_ref', JSON.stringify({ code: ref, at: Date.now() })); } catch { /* storage off */ }
    const aff = q.get('aff')?.toUpperCase();
    if (aff && AFFILIATE_CODE.test(aff)) {
      let counted = false; let real = false; let own = false; const now = Date.now();
      const save = (v: object) => localStorage.setItem('bs_aff', JSON.stringify(v));
      try { const v = JSON.parse(localStorage.getItem('bs_aff') ?? 'null'); const same = v?.code === aff;
        counted = same && now - v.counted < DAY; real = same && now - (v.real ?? 0) < DAY;
        own = localStorage.getItem('bs_aff_own') === aff || localStorage.getItem('bs_team') === '1';
        save({ code: aff, at: now, counted: counted ? v.counted : now, ...(real ? { real: v.real } : {}) }); } catch { /* storage off */ }
      const send = (body: object) => fetch('/api/affiliates/visit', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body), keepalive: true }).catch(() => {});
      window.dispatchEvent(new Event('bs-aff'));
      const click = counted ? Promise.resolve() : send({ code: aff });
      if (!real && !own) return onRealPerson(() => {
        try { const v = JSON.parse(localStorage.getItem('bs_aff') ?? 'null'); if (v?.code === aff) save({ ...v, real: Date.now() }); } catch { /* storage off */ }
        void click.then(() => send({ code: aff, real: true })); // after the click, so a real visitor is always one of the clicks
      });
    }
    return undefined;
  }, []);
  return null;
}
const stored = (key: string, days: number): string | null => {
  try { const v = JSON.parse(localStorage.getItem(key) ?? 'null'); return v && Date.now() - v.at < days * DAY ? v.code : null; } catch { return null; }
};
export const storedReferral = () => stored('bs_ref', 30);
export const storedAffiliate = () => stored('bs_aff', AFFILIATE_LINK_DAYS);
