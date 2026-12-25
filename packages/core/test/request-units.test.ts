import { describe, it, expect } from 'vitest';
import { withUnit, unitOf, requestLine } from '../src/index';

describe('request units (25 Dec 2026)', () => {
  it('writes the unit into the text, leaves pieces alone and reads it back', () => {
    expect(withUnit('neem powder', 'kg')).toBe('neem powder (quantity in kg)');
    expect(withUnit('office chair', 'pieces')).toBe('office chair'); expect(withUnit('office chair')).toBe('office chair');
    expect(unitOf('floor tiles (quantity in square metres)')).toBe('square metres'); expect(unitOf('office chair')).toBeNull();
    expect(requestLine('neem powder (quantity in kg)', 600)).toBe('neem powder: 600 kg');
    expect(requestLine('office chair', 40)).toBe('office chair: 40 units');
  });
});
