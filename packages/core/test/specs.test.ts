import { describe, it, expect } from 'vitest';
import { extractSpecs } from '../src/specs.js';

describe('extractSpecs (owner item 3: technical specs from supplier text)', () => {
  it('keeps only labelled facts present in the text, with units split out', () => {
    const t = 'Product information: Material: ABS + silicone Color: Black, White Battery capacity: 2000mAh Charging time: 2 hours Bluetooth version: 5.3 Weight: 45g Packing list: Earbuds*2 + charging case*1 Visit https://evil.example now';
    const s = Object.fromEntries(extractSpecs(t).map((x) => [x.key, x]));
    expect(s.Material?.value).toBe('ABS + silicone');
    expect(s.Colour?.value).toBe('Black, White');
    expect(s.Capacity).toEqual({ key: 'Capacity', value: '2000', unit: 'mah' });
    expect(s['Charging time']).toEqual({ key: 'Charging time', value: '2', unit: 'hours' });
    expect(s.Bluetooth?.value).toBe('5.3');
    expect(s.Weight).toEqual({ key: 'Weight', value: '45', unit: 'g' });
    expect(s['In the box']?.value).toMatch(/^Earbuds/);
    expect(JSON.stringify(s)).not.toContain('https://');
  });
  it('returns nothing for text without labels and ignores empty values', () => {
    expect(extractSpecs('A lovely mug for your morning coffee.')).toEqual([]);
    expect(extractSpecs('Color: N/A')).toEqual([]);
    expect(extractSpecs(null)).toEqual([]);
  });
  it('reads HTML descriptions line by line', () => {
    const s = extractSpecs('<p>Size: 20 x 10 cm<br>Material: Stainless steel</p><p>Great gift</p>');
    expect(s.find((x) => x.key === 'Size')?.value).toBe('20 x 10 cm');
    expect(s.find((x) => x.key === 'Material')?.value).toBe('Stainless steel');
  });
});
