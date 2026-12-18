import { describe, it, expect } from 'vitest';
import { SUPPLIER_TERMS, SUPPLIER_TERMS_VERSION, SUPPLIER_DEFAULT_RATES, SUPPLIER_TERMS_VERSIONS, supplierFeeAgreement, termsAccepted, currentSupplierTermsVersion, upcomingSupplierTermsVersion, supplierStandardRates, rfqFeePerRequest } from '../src/supplier-terms.js';
import { COMMISSION_RANGES, FEE_SCHEDULES, transactionFee, currentFeeSchedule, upcomingFeeSchedule, RFQ_FEE_LIMITS } from '../src/monetization.js';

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
    expect(a).toEqual({ kind: 'rfq', rate: 0.01, agreementRef: `supplier terms ${SUPPLIER_TERMS_VERSION} accepted 2026-12-17`, schedule: '2026-12-17' });
    expect(transactionFee({ amount: 1700, currency: 'USD', origin: 'rfq', agreements: [a] }).fee).toBe(17);
    const c = supplierFeeAgreement({ ...base, rfq_rate: '0.00750', rate_agreement_ref: 'email 19 Dec' }, 'rfq')!;
    expect(c.rate).toBe(0.0075); expect(c.agreementRef).toContain('email 19 Dec');
    expect(supplierFeeAgreement({ ...base }, 'business')!.rate).toBe(0.015);
    expect(() => supplierFeeAgreement({ ...base, rfq_rate: 0.02, rate_agreement_ref: 'x' }, 'rfq')).toThrow(/outside/);
  });
});

describe('supplier terms version 2027-01-01 (owner "Approve all" 17 Dec 2026, $1B GMV plan s1b)', () => {
  const v2 = { terms_version: '2027-01-01', terms_accepted_at: '2027-01-03T09:00:00Z' };
  const v1 = { terms_version: '2026-12-17', terms_accepted_at: '2026-12-18T09:00:00Z' };
  it('becomes the version new suppliers accept on 1 Jan 2027, and is shown in advance before that', () => {
    expect(currentSupplierTermsVersion(new Date('2026-12-17T23:59:00Z')).version).toBe('2026-12-17');
    expect(currentSupplierTermsVersion(new Date('2026-12-31T23:59:00Z')).version).toBe('2026-12-18'); // per-RFQ fee (owner 18 Dec)
    expect(upcomingSupplierTermsVersion(new Date('2026-12-31T23:59:00Z'))!.version).toBe('2027-01-01');
    expect(currentSupplierTermsVersion(new Date('2027-01-01T00:00:00Z')).version).toBe('2027-01-01');
    expect(upcomingSupplierTermsVersion(new Date('2027-01-01T00:00:00Z'))).toBeNull();
    expect(currentFeeSchedule(new Date('2026-12-17'))).toBe('2026-12-17');
    expect(currentFeeSchedule(new Date('2026-12-20'))).toBe('2026-12-18');
    expect(currentFeeSchedule(new Date('2027-02-01'))).toBe('2027-01-01');
    expect(upcomingFeeSchedule(new Date('2026-12-20'))).toBe('2027-01-01');
  });
  it('carries the approved rates: Business 2%, India sourcing desk 3%, savings 15%, floor 1.5%; RFQ fee per request (owner 18 Dec)', () => {
    expect(SUPPLIER_TERMS_VERSIONS['2027-01-01']).toMatchObject({ rates: { business: 0.02, india_desk: 0.03 }, savingsShare: 0.15, rfqFee: 'per_request' });
    expect(SUPPLIER_TERMS_VERSIONS['2027-01-01']!.rates.rfq).toBeUndefined();
    const all = JSON.stringify(SUPPLIER_TERMS_VERSIONS['2027-01-01']!.terms);
    for (const phrase of ['2%', '3%', '15%', 'India sourcing desk', 'never more than one of the RFQ, Business and India sourcing desk', 'below 1.5%', 'Set per request', 'states its fee on each request', '12 months', 'laws of India', 'never by commission'])
      expect(all).toContain(phrase);
    for (const [k, r] of Object.entries(FEE_SCHEDULES['2027-01-01']!.ranges)) if (k !== 'savings' && k !== 'rfq') expect(r!.min).toBeGreaterThanOrEqual(0.015);
    // Every clause other than who/commission is word for word the same as the first version.
    const same = (v: string) => SUPPLIER_TERMS_VERSIONS[v]!.terms.sections.filter((x) => !['Who these terms apply to', 'Commission schedule'].includes(x.heading));
    expect(same('2027-01-01')).toEqual(same('2026-12-17'));
  });
  it('suppliers keep the version they accepted; fees follow it', () => {
    expect(termsAccepted(v1)).toBe(true); expect(termsAccepted(v2)).toBe(true);
    expect(supplierStandardRates(v1)).toEqual({ rfq: 0.01, business: 0.015 });
    expect(supplierFeeAgreement(v1, 'india_desk')).toBeNull(); // not part of the first version
    expect(supplierFeeAgreement(v2, 'rfq')).toBeNull(); // per-request: no fee stated → none due
    const r2 = supplierFeeAgreement(v2, 'rfq', { rate: 0.015, requestId: 'R1' })!;
    expect(r2).toEqual({ kind: 'rfq', rate: 0.015, agreementRef: 'fee stated on RFQ R1, accepted by quoting (terms 2027-01-01)', schedule: '2027-01-01' });
    expect(transactionFee({ amount: 10_000, currency: 'USD', origin: 'rfq', agreements: [r2] }).fee).toBe(150);
    const d = supplierFeeAgreement(v2, 'india_desk')!;
    expect(transactionFee({ amount: 10_000, currency: 'USD', origin: 'india_desk', agreements: [d] })).toMatchObject({ kind: 'india_desk', fee: 300 });
    expect(transactionFee({ amount: 10_000, currency: 'USD', origin: 'business', agreements: [supplierFeeAgreement(v2, 'business')!] }).fee).toBe(200);
    // Negotiated: inside the 2027 range down to the 1.5% floor, never below; a 2026 supplier keeps 2026 ranges.
    expect(supplierFeeAgreement({ ...v2, business_rate: '0.0175', rate_agreement_ref: 'email 5 Jan' }, 'business')!.rate).toBe(0.0175);
    expect(() => supplierFeeAgreement({ ...v2, business_rate: 0.012, rate_agreement_ref: 'x' }, 'business')).toThrow(/outside/);
    expect(() => supplierFeeAgreement(v2, 'rfq', { rate: 0.2, requestId: 'R1' })).toThrow(/outside/);
    expect(supplierFeeAgreement({ ...v1, rfq_rate: 0.0075, rate_agreement_ref: 'x' }, 'rfq')!.rate).toBe(0.0075);
    // A rate is checked against the schedule it was agreed under: 1.5% RFQ is refused under the 2026 schedule.
    expect(() => transactionFee({ amount: 100, currency: 'USD', origin: 'rfq', agreements: [{ kind: 'rfq', rate: 0.015, agreementRef: 'x' }] })).toThrow(/outside/);
    expect(() => transactionFee({ amount: 100, currency: 'USD', origin: 'india_desk', agreements: [{ kind: 'india_desk', rate: 0.03, agreementRef: 'x' }] })).toThrow(/not part of/);
    expect(supplierFeeAgreement({ terms_version: '2099-01-01', terms_accepted_at: '2027-01-01' }, 'rfq')).toBeNull();
  });
  it('one fee per order also with the India sourcing desk; savings fee at 15% replaces it', () => {
    const ag = [{ kind: 'india_desk' as const, rate: 0.03, agreementRef: 'D-1', schedule: '2027-01-01' }, { kind: 'savings' as const, rate: 0.15, agreementRef: 'SV-1', schedule: '2027-01-01' }];
    expect(transactionFee({ amount: 20_000, currency: 'USD', origin: 'india_desk', agreements: ag, verifiedSavings: 2_000 })).toMatchObject({ kind: 'savings', fee: 300 });
    expect(transactionFee({ amount: 20_000, currency: 'USD', origin: 'india_desk', agreements: ag })).toMatchObject({ kind: 'india_desk', fee: 600 });
  });
});

describe('supplier terms version 2026-12-18: RFQ fee set per request (owner 18 Dec 2026: "for every supplier we have option to set on rfq side")', () => {
  const v3 = { terms_version: '2026-12-18', terms_accepted_at: '2026-12-19T09:00:00Z' };
  const v1 = { terms_version: '2026-12-17', terms_accepted_at: '2026-12-18T09:00:00Z' };
  it('is the version new suppliers accept from 18 Dec; only the RFQ commission row and its bullets change', () => {
    expect(currentSupplierTermsVersion(new Date('2026-12-18T10:00:00Z')).version).toBe('2026-12-18');
    const v = SUPPLIER_TERMS_VERSIONS['2026-12-18']!;
    expect(v).toMatchObject({ rfqFee: 'per_request', rates: { business: 0.015 }, savingsShare: 0.05 });
    const com = (ver: string) => ver && SUPPLIER_TERMS_VERSIONS[ver]!.terms.sections.find((x) => x.heading === 'Commission schedule')!;
    expect(com('2026-12-18').table!.rows[0]).toEqual(['RFQ commission', 'Set per request', '0.5% to 10%, stated on each request', 'Order value excluding tax and shipping', '30 days after delivery, net of returns']);
    expect(com('2026-12-18').table!.rows.slice(1)).toEqual(com('2026-12-17').table!.rows.slice(1));
    expect(com('2026-12-18').bullets![0]).toMatch(/states its fee on each request.*before suppliers can quote.*never added or raised after the supplier has quoted/);
    expect(com('2026-12-18').bullets![1]).toMatch(/^For Business commissions, a different rate inside the allowed range/);
    const other = (ver: string) => SUPPLIER_TERMS_VERSIONS[ver]!.terms.sections.filter((x) => x.heading !== 'Commission schedule');
    expect(other('2026-12-18')).toEqual(other('2026-12-17'));
  });
  it('the RFQ commission is the fee stated on the request, inside 0.5%-10%; earlier suppliers keep 1%', () => {
    expect(rfqFeePerRequest(v3)).toBe(true); expect(rfqFeePerRequest(v1)).toBe(false);
    expect(supplierFeeAgreement(v3, 'rfq')).toBeNull();
    expect(supplierFeeAgreement(v3, 'rfq', { rate: null, requestId: 'R2' })).toBeNull();
    const a = supplierFeeAgreement(v3, 'rfq', { rate: '0.04', requestId: 'R2' })!;
    expect(transactionFee({ amount: 5_000, currency: 'USD', origin: 'rfq', agreements: [a] })).toMatchObject({ kind: 'rfq', rate: 0.04, fee: 200 });
    expect(() => supplierFeeAgreement(v3, 'rfq', { rate: 0.004, requestId: 'R2' })).toThrow(/outside/);
    expect(RFQ_FEE_LIMITS).toEqual({ min: 0.005, max: 0.1 });
    expect(supplierFeeAgreement(v1, 'rfq', { rate: 0.04, requestId: 'R2' })!.rate).toBe(0.01); // fixed-rate version ignores the request fee
    expect(supplierFeeAgreement(v3, 'business')!.rate).toBe(0.015);
  });
});
