'use client';
import { useEffect } from 'react';
import { countStep, type FunnelStep } from '@/lib/funnel';
import { onRealPerson } from '@/lib/real-person';

/**
 * 24 Dec 2026: the raw page count includes email link scanners and visits that leave at once (/rfq/new had 60 views a day
 * and 0 form starts). This counts a view only when the page really runs in a browser and a person scrolls, taps, types or
 * keeps it open and visible for 5 seconds. Once per page load; day, step and country only, no cookie or identifier.
 * The raw server count stays beside it for comparison.
 */
export function EngagedView({ step }: { step: FunnelStep }) {
  useEffect(() => onRealPerson(() => {
    const m = document.cookie.match(/(?:^|; )market=([A-Z]{2})/);
    countStep(step, m ? m[1]! : '');
  }), [step]);
  return null;
}
