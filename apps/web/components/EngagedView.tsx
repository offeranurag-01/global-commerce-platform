'use client';
import { useEffect } from 'react';
import { countStep, type FunnelStep } from '@/lib/funnel';

/**
 * 24 Dec 2026: the raw page count includes email link scanners and visits that leave at once (/rfq/new had 60 views a day
 * and 0 form starts). This counts a view only when the page really runs in a browser and a person scrolls, taps, types or
 * keeps it open and visible for 5 seconds. Once per page load; day, step and country only, no cookie or identifier.
 * The raw server count stays beside it for comparison.
 */
export function EngagedView({ step }: { step: FunnelStep }) {
  useEffect(() => {
    let done = false;
    const fire = () => {
      if (done) return; done = true; cleanup();
      const m = document.cookie.match(/(?:^|; )market=([A-Z]{2})/);
      countStep(step, m ? m[1]! : '');
    };
    const events = ['scroll', 'pointerdown', 'keydown', 'touchstart'] as const;
    events.forEach((e) => window.addEventListener(e, fire, { passive: true, once: true }));
    const timer = window.setTimeout(() => { if (document.visibilityState === 'visible') fire(); }, 5000);
    function cleanup() { events.forEach((e) => window.removeEventListener(e, fire)); window.clearTimeout(timer); }
    return cleanup;
  }, [step]);
  return null;
}
