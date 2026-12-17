import { describe, it, expect } from 'vitest';
import { PLANS, transactionFee, planStatus, pricingReviewDue, API_BETA } from '../src/monetization.js';

describe('monetization (owner plan 17 Dec 2026)', () => {
  it('has the owner prices', () => {
    const p = Object.fromEntries(PLANS.map((x) => [x.id, x.priceUsd]));
    expect(p).toMatchObject({ 'business-tools': 9.99, 'ai-pro': 2.99, 'ai-premium': 5.99, 'ai-business': 9.99, 'rfq-supplier-pro': 4.99, 'rfq-analysis-pro': 2.99,
      'api-starter': 4.99, 'api-pro': 14.99, 'api-business': 49.99, 'ai-free': 0, 'api-free': 0 });
    expect(PLANS.find((x) => x.id === 'api-free')!.monthlyCalls).toBe(1000);
    expect(API_BETA.dailyCalls).toBe(1000);
  });
  it('paid plans are never live without founder approval', () => {
    for (const x of PLANS) expect(planStatus(x)).toBe(x.priceUsd === 0 && !x.custom ? 'free' : 'planned');
    expect(planStatus(PLANS.find((x) => x.id === 'ai-pro')!, ['ai-pro'])).toBe('live');
  });
  it('one fee per transaction, never Business + RFQ together', () => {
    const both = [{ kind: 'business' as const, rate: 0.015, agreementRef: 'A-1' }, { kind: 'rfq' as const, rate: 0.008, agreementRef: 'S-7' }];
    expect(transactionFee({ amount: 1000, currency: 'USD', origin: 'rfq', agreements: both })).toMatchObject({ kind: 'rfq', fee: 8 });
    expect(transactionFee({ amount: 1000, currency: 'USD', origin: 'business', agreements: both })).toMatchObject({ kind: 'business', fee: 15 });
    expect(transactionFee({ amount: 1000, currency: 'USD', origin: 'shop', agreements: both })).toMatchObject({ kind: null, fee: 0 });
    expect(transactionFee({ amount: 1000, currency: 'USD', origin: 'rfq', agreements: [] })).toMatchObject({ kind: null, fee: 0 });
  });
  it('savings fee replaces commission, only on verified savings', () => {
    const ag = [{ kind: 'savings' as const, rate: 0.05, agreementRef: 'SV-2' }, { kind: 'business' as const, rate: 0.02, agreementRef: 'A-1' }];
    expect(transactionFee({ amount: 5000, currency: 'USD', origin: 'business', agreements: ag, verifiedSavings: 400 })).toMatchObject({ kind: 'savings', fee: 20, basis: 400 });
    expect(transactionFee({ amount: 5000, currency: 'USD', origin: 'business', agreements: ag, verifiedSavings: null })).toMatchObject({ kind: 'business', fee: 100 });
  });
  it('refuses rates outside the approved ranges or without an agreement', () => {
    expect(() => transactionFee({ amount: 100, currency: 'USD', origin: 'rfq', agreements: [{ kind: 'rfq', rate: 0.02, agreementRef: 'x' }] })).toThrow(/outside/);
    expect(() => transactionFee({ amount: 100, currency: 'USD', origin: 'business', agreements: [{ kind: 'business', rate: 0.01, agreementRef: ' ' }] })).toThrow(/agreement/);
  });
  it('pricing review every 30 days', () => {
    expect(pricingReviewDue(null, new Date())).toBe(true);
    expect(pricingReviewDue('2026-12-01T00:00:00Z', new Date('2026-12-30T00:00:00Z'))).toBe(false);
    expect(pricingReviewDue('2026-12-01T00:00:00Z', new Date('2026-12-31T00:00:00Z'))).toBe(true);
  });
});
