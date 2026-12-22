/** Owner 22 Dec 2026 06:16 UTC: outreach covers the whole world except Pakistan (plus sanctions, EU lawyer hold, opt-in-law markets). */
import { describe, it, expect } from 'vitest';
import { OUTREACH_EMAIL_COUNTRIES, OUTREACH_COLLECT_COUNTRIES, OUTREACH_MAJOR_MARKETS, canEmailCountry, canCollectCountry, outreachSubject, OUTREACH_NEVER, OUTREACH_COLLECT_ONLY } from '../src/index.js';

describe('outreach countries', () => {
  it('emails the world except Pakistan, sanctioned, EU/EEA, Switzerland and opt-in-law markets', () => {
    expect(OUTREACH_EMAIL_COUNTRIES.length).toBeGreaterThan(150);
    expect(OUTREACH_EMAIL_COUNTRIES.slice(0, 3)).toEqual(['US', 'IN', 'GB']);
    for (const c of ['US', 'IN', 'JP', 'BR', 'MX', 'NG', 'KE', 'AE', 'SA', 'ID', 'TR', 'AR', 'BD', 'LK']) expect(canEmailCountry(c)).toBe(true);
    for (const c of ['PK', 'RU', 'BY', 'IR', 'KP', 'CU', 'SY', 'DE', 'FR', 'NO', 'CH', 'KR', 'CN', 'VN', 'ZA', 'IL', 'AQ', null, '', 'XX']) expect(canEmailCountry(c)).toBe(false);
    expect(new Set(OUTREACH_EMAIL_COUNTRIES).size).toBe(OUTREACH_EMAIL_COUNTRIES.length);
    for (const c of OUTREACH_MAJOR_MARKETS) expect(OUTREACH_EMAIL_COUNTRIES).toContain(c);
    for (const [c, why] of Object.entries({ ...OUTREACH_NEVER, ...OUTREACH_COLLECT_ONLY })) { expect(c).toMatch(/^[A-Z]{2}$/); expect(why.length).toBeGreaterThan(10); }
  });
  it('collects EU and opt-in markets after the emailable ones, never Pakistan or sanctioned countries', () => {
    expect(canCollectCountry('DE')).toBe(true); expect(canCollectCountry('CN')).toBe(true);
    expect(canCollectCountry('PK')).toBe(false); expect(canCollectCountry('IR')).toBe(false);
    expect(OUTREACH_COLLECT_COUNTRIES.indexOf('DE')).toBeGreaterThan(OUTREACH_COLLECT_COUNTRIES.indexOf('ZW'));
    expect(OUTREACH_COLLECT_COUNTRIES).not.toContain('PK');
  });
  it('Singapore bulk commercial email starts its subject with <ADV>', () => {
    expect(outreachSubject('Wholesale enquiry: your tools', 'SG')).toBe('<ADV> Wholesale enquiry: your tools');
    expect(outreachSubject('<ADV> x', 'sg')).toBe('<ADV> x');
    expect(outreachSubject('Wholesale enquiry', 'US')).toBe('Wholesale enquiry');
  });
});
