import { describe, it, expect } from 'vitest';
import { CONSULTANT_TERMS, consultantTermsText, consultantShare, CONSULTANT_CODE } from '../src/consultants.js';

describe('consultant programme terms (owner 21 Dec 2026, D21g)', () => {
  it('share is a fixed part of the fee BuySense actually receives, never of the deal value', () => {
    expect(consultantShare(1000)).toBe(1000 * CONSULTANT_TERMS.share);
    expect(consultantShare(33.33)).toBe(Math.round(33.33 * CONSULTANT_TERMS.share * 100) / 100);
    expect(consultantShare(0)).toBe(0);
    expect(consultantShare(-50)).toBe(0);
  });
  it('published text has no unfilled placeholders and states share, months, no exclusivity, notice and law', () => {
    const all = JSON.stringify(consultantTermsText());
    expect(all).not.toMatch(/\{share\}|\{months\}/);
    expect(all).toContain(`${Math.round(CONSULTANT_TERMS.share * 100)}%`);
    expect(all).toContain(`${CONSULTANT_TERMS.months} months`);
    expect(all).toMatch(/exclusiv/i);
    expect(all).toMatch(/India/);
  });
  it('codes are 6-12 upper-case letters or digits', () => {
    expect(CONSULTANT_CODE.test('AB12CD34')).toBe(true);
    expect(CONSULTANT_CODE.test('ab12cd34')).toBe(false);
    expect(CONSULTANT_CODE.test('AB1')).toBe(false);
  });
});
