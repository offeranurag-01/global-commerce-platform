import { describe, it, expect } from 'vitest';
import { WORLD_COUNTRIES, COUNTRY_REGIONS, countryName, isCountryCode, parseCountry } from '../src/world-countries.js';
import { SERVED_COUNTRIES, SCOPE_EXCLUDED_COUNTRIES, isServedCountry } from '../src/agent-scope.js';
import { COUNTRIES } from '../src/index.js';

// Owner 18 Dec 2026: supplier form country fields are searchable dropdowns (names, not typed codes), with regions for Ship to.
describe('world country list', () => {
  it('has every ISO country once, with English names', () => {
    const codes = WORLD_COUNTRIES.map(([c]) => c);
    expect(new Set(codes).size).toBe(codes.length);
    expect(codes.length).toBeGreaterThanOrEqual(245);
    for (const c of codes) expect(c).toMatch(/^[A-Z]{2}$/);
    expect(countryName('us')).toBe('United States');
    expect(countryName('IN')).toBe('India');
    expect(isCountryCode('EU')).toBe(false);
    expect(isCountryCode('gb')).toBe(true);
  });
  it('regions expand only to real country codes; Europe includes the UK and Switzerland', () => {
    for (const r of COUNTRY_REGIONS) for (const c of r.codes) expect(isCountryCode(c), `${r.id} ${c}`).toBe(true);
    const europe = COUNTRY_REGIONS.find((r) => r.id === 'europe')!.codes;
    expect(europe).toEqual(expect.arrayContaining(['DE', 'FR', 'GB', 'CH', 'NO']));
    expect(COUNTRY_REGIONS.find((r) => r.id === 'eu')!.codes).toHaveLength(27);
  });
  it('parses names, codes and the picker label', () => {
    expect(parseCountry('United States (US)')).toBe('US');
    expect(parseCountry('canada')).toBe('CA');
    expect(parseCountry('usa')).toBe('US');
    expect(parseCountry('uk')).toBe('GB');
    expect(parseCountry('Europe')).toBeNull();
    expect(parseCountry('')).toBeNull();
  });
});

describe('countries people can sign up from (27 Dec 2026)', () => {
  it('is the whole world less the excluded countries, and includes every shop country', () => {
    const codes = SERVED_COUNTRIES.map(([c]) => c);
    expect(codes).toHaveLength(WORLD_COUNTRIES.length - SCOPE_EXCLUDED_COUNTRIES.length);
    for (const c of SCOPE_EXCLUDED_COUNTRIES) expect(isServedCountry(c)).toBe(false);
    for (const c of COUNTRIES) expect(isServedCountry(c.code)).toBe(true);
    for (const c of ['BD', 'NP', 'LK', 'NG', 'KE', 'EG', 'VN', 'QA', 'KW', 'OM']) expect(isServedCountry(c)).toBe(true);
    expect(isServedCountry('ZZ')).toBe(false);
  });
});
