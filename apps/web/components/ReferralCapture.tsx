'use client';
import { useEffect } from 'react';

/** Remembers a ?ref=CODE referral link for 30 days so checkout can apply the friend discount (A38). */
export function ReferralCapture() {
  useEffect(() => {
    const ref = new URLSearchParams(location.search).get('ref')?.toUpperCase();
    if (ref && /^[A-Z0-9]{6,12}$/.test(ref)) try { localStorage.setItem('bs_ref', JSON.stringify({ code: ref, at: Date.now() })); } catch { /* storage off */ }
  }, []);
  return null;
}
export function storedReferral(): string | null {
  try { const v = JSON.parse(localStorage.getItem('bs_ref') ?? 'null'); return v && Date.now() - v.at < 30 * 86400_000 ? v.code : null; } catch { return null; }
}
