import { describe, it, expect } from 'vitest';
import { CONSULTANT_TERMS, consultantTermsText, CONSULTANT_CODE } from '../src/consultants.js';

describe('consultant programme terms (owner card 21 Dec 2026: "Agreed per deal, no %", D21g)', () => {
  it('published text has no fixed percentage; share is agreed in writing per deal, out of our fee', () => {
    const all = JSON.stringify(consultantTermsText());
    expect(all).not.toMatch(/\d+(\.\d+)?\s*%/);
    expect(all).toMatch(/agreed with you in writing, deal by deal/);
    expect(all).toMatch(/client never pays more/);
    expect(all).toMatch(/no exclusivity/);
    expect(all).not.toContain('72 hours'); // owner card 29 Dec 2026
    expect(all).toContain('within 24 to 48 hours. This is a search update, not a quote.');
    expect(all).toContain('stays recorded as yours for 12 months. This sets no share');
    expect(all).toContain('the first dated registration counts');
    expect(all).toContain('affiliates can also introduce business buyers');
    expect(all).toMatch(/Indian law/);
    expect(CONSULTANT_TERMS).not.toHaveProperty('share');
  });
  it('codes are 6-12 upper-case letters or digits', () => {
    expect(CONSULTANT_CODE.test('AB12CD34')).toBe(true);
    expect(CONSULTANT_CODE.test('ab12cd34')).toBe(false);
    expect(CONSULTANT_CODE.test('AB1')).toBe(false);
  });
});
