import { describe, it, expect } from 'vitest';
import { SUPPLIER_TERMS, SUPPLIER_TERMS_VERSION, SUPPLIER_DEFAULT_RATES, supplierFeeAgreement, termsAccepted } from '../src/supplier-terms.js';
import { COMMISSION_RANGES, transactionFee } from '../src/monetization.js';

describe('supplier terms (owner item 8, approved 17 Dec 2026 with defaults)', () => {
  it('standard rates are the approved defaults and inside the owner ranges', () => {
    expect(SUPPLIER_DEFAULT_RATES).toEqual({ rfq: 0.01, business: 0.015 });
    for (const k of ['rfq', 'business'] as const) {
      expect(SUPPLIER_DEFAULT_RATES[k]).toBeGreaterThanOrEqual(COMMISSION_RANGES[k].min);
      expect(SUPPLIER_DEFAULT_RATES[k]).toBeLessThanOrEqual(COMMISSION_RANGES[k].max);
    }
  });
  it('the published text carries the approved decisions', () => {
    const all = JSON.stringify(SUPPLIER_TERMS);
    for (const phrase of ['1.0%', '1.5%', 'never both an RFQ and a Business commission', '30 days after delivery', 'within 15 days', 'within 7 days', '12 months', '30 days\u2019 written notice', 'laws of India', 'Lucknow', 'never by commission'])
      expect(all).toContain(phrase);
    expect(all).not.toMatch(/draft|to be decided/i);
  });
  it('no agreement, so no commission, until the current version is accepted', () => {
    expect(supplierFeeAgreement({}, 'rfq')).toBeNull();
    expect(supplierFeeAgreement({ terms_version: '2025-01-01', terms_accepted_at: '2026-01-01' }, 'rfq')).toBeNull();
    expect(termsAccepted({ terms_version: SUPPLIER_TERMS_VERSION, terms_accepted_at: '2026-12-17T12:00:00Z' })).toBe(true);
    const fee = transactionFee({ amount: 1000, currency: 'USD', origin: 'rfq', agreements: [] });
    expect(fee.fee).toBe(0);
  });
  it('accepted terms give the standard rate; an agreed rate overrides it with its reference', () => {
    const base = { terms_version: SUPPLIER_TERMS_VERSION, terms_accepted_at: '2026-12-17T12:00:00Z' };
    const a = supplierFeeAgreement(base, 'rfq')!;
    expect(a).toEqual({ kind: 'rfq', rate: 0.01, agreementRef: `supplier terms ${SUPPLIER_TERMS_VERSION} accepted 2026-12-17` });
    expect(transactionFee({ amount: 1700, currency: 'USD', origin: 'rfq', agreements: [a] }).fee).toBe(17);
    const c = supplierFeeAgreement({ ...base, rfq_rate: '0.00750', rate_agreement_ref: 'email 19 Dec' }, 'rfq')!;
    expect(c.rate).toBe(0.0075); expect(c.agreementRef).toContain('email 19 Dec');
    expect(supplierFeeAgreement({ ...base }, 'business')!.rate).toBe(0.015);
    expect(() => supplierFeeAgreement({ ...base, rfq_rate: 0.02, rate_agreement_ref: 'x' }, 'rfq')).toThrow(/outside/);
  });
});
