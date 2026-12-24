'use client';
import { useEffect } from 'react';
import { AFFILIATE_CODE, AFFILIATE_LINK_DAYS } from '@gacp/core';

const DAY = 86400_000;
/**
 * Remembers a ?ref=CODE referral link for 30 days so checkout can apply the friend discount (A38), and an affiliate's
 * ?aff=CODE link so a purchase can be credited (owner 24 Dec 2026). The latest affiliate link wins. A visit is counted once a day per browser.
 */
export function ReferralCapture() {
  useEffect(() => {
    const q = new URLSearchParams(location.search);
    const ref = q.get('ref')?.toUpperCase();
    if (ref && /^[A-Z0-9]{6,12}$/.test(ref)) try { localStorage.setItem('bs_ref', JSON.stringify({ code: ref, at: Date.now() })); } catch { /* storage off */ }
    const aff = q.get('aff')?.toUpperCase();
    if (aff && AFFILIATE_CODE.test(aff)) {
      let counted = false;
      try { const v = JSON.parse(localStorage.getItem('bs_aff') ?? 'null'); counted = v?.code === aff && Date.now() - v.counted < DAY;
        localStorage.setItem('bs_aff', JSON.stringify({ code: aff, at: Date.now(), counted: counted ? v.counted : Date.now() })); } catch { /* storage off */ }
      window.dispatchEvent(new Event('bs-aff'));
      if (!counted) void fetch('/api/affiliates/visit', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ code: aff }), keepalive: true }).catch(() => {});
    }
  }, []);
  return null;
}
const stored = (key: string, days: number): string | null => {
  try { const v = JSON.parse(localStorage.getItem(key) ?? 'null'); return v && Date.now() - v.at < days * DAY ? v.code : null; } catch { return null; }
};
export const storedReferral = () => stored('bs_ref', 30);
export const storedAffiliate = () => stored('bs_aff', AFFILIATE_LINK_DAYS);
