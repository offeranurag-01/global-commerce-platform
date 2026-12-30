import { describe, expect, it } from 'vitest';
import { needWords, tradeOfText, needMissingFields, matchSuppliers, known } from '../src/index.js';

describe('site needs and supplier matching (owner 28 Dec 2026)', () => {
  it('keeps meaningful words only', () => {
    expect(needWords('Supply of 500 HDPE Pipes and fittings, per year')).toEqual(['hdpe', 'pipe', 'fitting']);
    expect(needWords('Batteries')).toEqual(['battery']);
    expect(needWords('glass')).toEqual(['glass']);
  });
  it('knows a complete need from one with gaps', () => {
    expect(known('Unknown')).toBe(false); expect(known(' TBC ')).toBe(false); expect(known('12 Jan')).toBe(true);
    expect(needMissingFields({ item: 'Ball valves', spec: '2 inch SS316', quantity: '400', place: 'Mombasa', date: '15 Jan' })).toEqual([]);
    expect(needMissingFields({ item: 'Ball valves', spec: '', quantity: 'Unknown', place: 'Mombasa', date: null })).toEqual(['spec', 'quantity', 'date']);
  });
  it('finds a trade sector by its words', () => {
    expect(tradeOfText('pumps and gate valves')).toBe('pumps, valves, compressors and fluid handling');
    expect(tradeOfText('zzz qqq')).toBeNull();
  });
  const book = [
    { id: 'a', products: 'Ball valves, gate valves, SS316', country: 'IN', trade: 'pumps, valves, compressors and fluid handling' },
    { id: 'b', products: 'HDPE pipes and PVC fittings', country: 'IN' },
    { id: 'c', products: 'Ball valves', country: 'PK' },
    { id: 'd', products: 'Pressure cookers, aluminium utensils', country: 'IN' },
  ];
  it('matches by item words, best first, with a reason', () => {
    const m = matchSuppliers({ item: 'Ball valves 2 inch', spec: 'SS316 body', country: 'IN', trade: 'pumps, valves, compressors and fluid handling' }, book);
    expect(m.map((x) => x.id)).toEqual(['a']);
    expect(m[0]!.reason).toContain('valve'); expect(m[0]!.reason).toContain('same trade'); expect(m[0]!.sameCountry).toBe(true);
  });
  it('never offers a supplier in a never-trade country', () => {
    expect(matchSuppliers({ item: 'ball valves' }, book).map((x) => x.id)).not.toContain('c');
  });
  it('gives no match for an excluded trade or an unrelated need', () => {
    expect(matchSuppliers({ item: 'ammunition boxes and valves' }, book)).toEqual([]);
    expect(matchSuppliers({ item: 'school uniforms' }, book)).toEqual([]);
  });
});
