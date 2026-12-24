import { describe, it, expect } from 'vitest';
import { affiliateLink, AFFILIATE_RATES, AFFILIATE_TERMS, marginCommission, studioCommission, withAffiliateCode } from '../src/index.js';

describe('affiliate programme (owner 24 Dec 2026)', () => {
  it('gives half of our margin: 5% kept means 2.5% paid', () => {
    expect(marginCommission(100, 95)).toBe(2.5);
    expect(marginCommission(20, 13.28)).toBe(3.36);
    expect(marginCommission(10, 9.99)).toBe(0); // half a cent rounds down
    expect(marginCommission(10, 12)).toBe(0); // a loss never earns, and never owes
    expect(marginCommission(10, null)).toBeNull();
  });
  it('Petite Forest Studio items pay 5% of the item price', () => {
    expect(studioCommission(880)).toBe(44);
    expect(studioCommission(390)).toBe(19.5);
  });
  it('links keep the anchor, and the WhatsApp text carries only a valid code', () => {
    expect(affiliateLink('https://buysense.online/', '/our-products#abc', 'ABCD2345')).toBe('https://buysense.online/our-products?aff=ABCD2345#abc');
    expect(affiliateLink('https://buysense.online', '/', 'ABCD2345')).toBe('https://buysense.online/?aff=ABCD2345');
    expect(withAffiliateCode("Hi BuySense, I'd like to order: X", 'ABCD2345')).toBe("Hi BuySense (affiliate code ABCD2345), I'd like to order: X");
    expect(withAffiliateCode('Hi BuySense, X', 'bad code')).toBe('Hi BuySense, X');
    expect(withAffiliateCode('Hi BuySense, X', null)).toBe('Hi BuySense, X');
  });
  it('the terms exclude partner stores and promise no earnings', () => {
    const t = JSON.stringify(AFFILIATE_TERMS);
    expect(t).toContain('Amazon'); expect(t).toContain('no promised earnings');
  });
  it('the public terms never say how the commission is worked out (owner 24 Dec); the private rates do', () => {
    expect(JSON.stringify(AFFILIATE_TERMS)).not.toMatch(/margin|half|%/i);
    expect(JSON.stringify(AFFILIATE_RATES)).toMatch(/half of our margin.*5%/);
  });
});
