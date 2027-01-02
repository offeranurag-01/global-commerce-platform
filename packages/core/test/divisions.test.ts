import { describe, it, expect } from 'vitest';
import { DIVISIONS, compareQuotes, normaliseQuote, planBudget } from '../src/index.js';

describe('divisions (owner 17 Dec: Shop, Business, AI, RFQ, API)', () => {
  it('has the five divisions in order, each with a page and an honest status on every feature', () => {
    expect(DIVISIONS.map((d) => d.short)).toEqual(['Shop', 'Business', 'AI', 'RFQ', 'API']);
    for (const d of DIVISIONS) {
      expect(d.href.startsWith('/')).toBe(true);
      expect(d.revenue.length).toBeGreaterThan(20);
      for (const f of d.features) expect(['live', 'beta', 'early_access', 'in_development']).toContain(f.status);
    }
  });
  it('maps all 15 owner capabilities to at least one division', () => {
    const caps = new Set(DIVISIONS.flatMap((d) => d.features.map((f) => f.capability)).filter(Boolean));
    expect([...caps].sort((a, b) => a! - b!)).toEqual(Array.from({ length: 15 }, (_, i) => i + 1));
  });
  it('the open supplier network is not shown as a waiting list (2 Jan 2027, S12.7)', () => {
    const f = DIVISIONS.find((d) => d.code === 'rfq')!.features.find((x) => x.key === 'suppliers')!;
    expect(f).toMatchObject({ status: 'beta', href: '/supplier' });
    for (const d of DIVISIONS) expect(d.revenue).not.toMatch(/once .* opens|when .* opens/i);
  });
  it('features that need partners, contracts or billing are never marked live', () => {
    const gated = ['group', 'savings-fee', 'negotiation', 'personal', 'recurring'];
    for (const d of DIVISIONS) for (const f of d.features) if (gated.includes(f.key)) expect(f.status).toBe('early_access');
  });
});

describe('quotation analysis (capability 12)', () => {
  const q = (o: Record<string, unknown>, name = 'X') => normaliseQuote(o, name);
  it('picks the lowest total including shipping, tax and fees, and shows the difference', () => {
    const r = compareQuotes([
      q({ supplier: 'A', currency: 'usd', unitPrice: 10, quantity: 100, shipping: 50, tax: 80, deliveryDays: 7, warrantyMonths: 12 }),
      q({ supplier: 'B', currency: 'USD', unitPrice: 9.5, quantity: 100, shipping: 120, tax: 76, otherFees: 20, deliveryDays: 5, warrantyMonths: 12 }),
    ]);
    expect(r.quotes.map((x) => x.total)).toEqual([1130, 1166]);
    expect(r.bestIndex).toBe(0);
    expect(r.reasons[1]).toContain('36.00 USD less');
  });
  it('respects the deadline and never ranks a different currency', () => {
    const r = compareQuotes([
      q({ supplier: 'Slow', currency: 'USD', unitPrice: 1, quantity: 10, deliveryDays: 30 }),
      q({ supplier: 'Fast', currency: 'USD', unitPrice: 2, quantity: 10, deliveryDays: 3 }),
      q({ supplier: 'Euro', currency: 'EUR', unitPrice: 0.5, quantity: 10, deliveryDays: 3 }),
    ], { neededWithinDays: 10 });
    expect(r.quotes[r.bestIndex!]!.supplier).toBe('Fast');
    expect(r.quotes[2]!.rank).toBeNull();
    expect(r.warnings.join(' ')).toContain('EUR');
  });
  it('lists missing lines and refuses to invent numbers', () => {
    const r = compareQuotes([q({ supplier: 'A', currency: 'USD', unitPrice: 'ten', quantity: 5 })]);
    expect(r.quotes[0]!.total).toBeNull();
    expect(r.quotes[0]!.missing).toContain('price');
    expect(r.bestIndex).toBeNull();
  });
  it('uses the buyer quantity when given', () => {
    const r = compareQuotes([q({ supplier: 'A', currency: 'INR', unitPrice: 100, quantity: 1, shipping: 0, tax: 0 })], { quantity: 20 });
    expect(r.quotes[0]!.total).toBe(2000);
  });
});

describe('budget planner (capability 7)', () => {
  const o = (slug: string, price: number, shipping: number | null = 0, currency = 'USD') => ({ slug, title: slug, price, shipping, currency });
  it('takes the cheapest offer per item in priority order and skips what does not fit', () => {
    const p = planBudget(50, 'USD', [
      { need: 'kettle', options: [o('k1', 30), o('k2', 25, 3)] },
      { need: 'toaster', options: [o('t1', 40)] },
      { need: 'mug', options: [o('m1', 8)] },
      { need: 'unicorn', options: [] },
      { need: 'other-currency', options: [o('x', 1, 0, 'EUR')] },
    ]);
    expect(p.chosen.map((c) => c.option.slug)).toEqual(['k2', 'm1']);
    expect(p.overBudget.map((c) => c.need)).toEqual(['toaster']);
    expect(p.notFound).toEqual(['unicorn', 'other-currency']);
    expect(p.total).toBe(36);
    expect(p.remaining).toBe(14);
  });
});
