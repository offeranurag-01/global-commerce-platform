import { describe, it, expect } from 'vitest';
import { deliveredTotal, sortByDeliveredTotal, landedCost, compareLandedCosts, WIDGETS } from '../src/purchase-tools.js';

describe('total delivered cost (owner 18 Dec item 1)', () => {
  it('adds known shipping, keeps unknown unknown, digital ships free', () => {
    expect(deliveredTotal({ price: 10, shipping: 4.99 })).toBe(14.99);
    expect(deliveredTotal({ price: 10, shipping: 0 })).toBe(10);
    expect(deliveredTotal({ price: 10, shipping: null })).toBeNull();
    expect(deliveredTotal({ price: 10, shipping: null, digital: true })).toBe(10);
  });
  it('sorts by known total first, then unknown by item price', () => {
    const s = sortByDeliveredTotal([{ id: 'a', price: 9, shipping: null }, { id: 'b', price: 10, shipping: 5 }, { id: 'c', price: 12, shipping: 0 }, { id: 'd', price: 8, shipping: null }]);
    expect(s.map((x) => x.id)).toEqual(['c', 'b', 'd', 'a']);
  });
});

describe('supplier quotation calculator (item 6)', () => {
  it('landed cost = goods + freight + duty on goods + tax on all + fees', () => {
    const r = landedCost({ unitPrice: 2, quantity: 100, shipping: 50, dutyPercent: 10, taxPercent: 5, otherFees: 10 });
    // goods 200, duty 20, tax 5% of 270 = 13.5, total 293.5
    expect(r).toMatchObject({ goods: 200, duty: 20, tax: 13.5, total: 293.5, perUnit: 2.94 });
  });
  it('marks the cheapest per unit and the saving vs the dearest', () => {
    const r = compareLandedCosts([{ label: 'A', unitPrice: 2, quantity: 100, shipping: 100 }, { label: 'B', unitPrice: 2.5, quantity: 100 }, { label: 'empty', unitPrice: 0, quantity: 1 }]);
    expect(r).toHaveLength(2);
    expect(r.find((x) => x.cheapest)?.label).toBe('B');
    expect(r.find((x) => x.cheapest)?.saving).toBe(0.5);
  });
});

it('widget ids are unique and point under /embed', () => {
  expect(new Set(WIDGETS.map((w) => w.id)).size).toBe(WIDGETS.length);
  for (const w of WIDGETS) expect(w.path.startsWith('/embed/')).toBe(true);
});
