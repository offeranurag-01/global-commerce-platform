import { afterEach, describe, expect, it, vi } from 'vitest';
import { countStep, countryOfTimeZone } from '../lib/funnel';

const zoneOf = (code: string) => { const l = new Intl.Locale(`und-${code}`) as Intl.Locale & { getTimeZones?: () => string[]; timeZones?: string[] }; return (l.getTimeZones?.() ?? l.timeZones ?? [])[0]; };

describe('visitor counts (29 Dec)', () => {
  afterEach(() => vi.unstubAllGlobals());
  it('reads the country from the time zone name, for any served country', () => {
    for (const c of ['IN', 'VN', 'NG', 'AR', 'GB', 'AE', 'US']) expect(countryOfTimeZone(zoneOf(c))).toBe(c);
  });
  it('says nothing when the zone is no country or is missing', () => {
    for (const z of ['UTC', 'Etc/GMT+5', '', undefined]) expect(countryOfTimeZone(z)).toBe('');
  });
  it('leaves out a browser that signed in to Admin, and counts everyone else', () => {
    const f = vi.fn(() => Promise.resolve()); const mark = { v: null as string | null };
    vi.stubGlobal('fetch', f); vi.stubGlobal('localStorage', { getItem: () => mark.v });
    vi.stubGlobal('navigator', { sendBeacon: f });
    countStep('rfq_page_engaged', 'NG'); expect(f).toHaveBeenCalledTimes(1);
    mark.v = '1'; countStep('rfq_page_engaged', 'IN'); expect(f).toHaveBeenCalledTimes(1);
    countStep('rfq_submit_ok', 'IN'); expect(f).toHaveBeenCalledTimes(2); // a sent request always counts
  });
});
