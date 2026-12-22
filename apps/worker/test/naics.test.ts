import { describe, it, expect } from 'vitest';
import { naicsTitle, plainCategories } from '../src/handlers/naics.js';
import { composeOutreach } from '../src/handlers/outreach.js';
import { composeBuyerOutreach } from '../src/handlers/buyer-outreach.js';

const env = { SITE_URL: 'https://buysense.online', APP_ENCRYPTION_KEY: 'k' };
describe('real industry words, never registry codes (owner 22 Dec report review)', () => {
  it('NAICS codes become plain words; vague catch-alls dropped', () => {
    expect(naicsTitle('NAICS 332710, CA')).toBe('fabricated metal products');
    expect(naicsTitle('722511')).toBe('restaurants and food service');
    expect(naicsTitle('software')).toBeNull();
    expect(plainCategories(['general manufacturing', 'NAICS 332710, CA'])).toEqual(['fabricated metal products']);
    expect(plainCategories(['general manufacturing'])).toEqual(['general manufacturing']);
  });
  it('emails name the line of business, not the code', () => {
    const s = { enabled: true, startDate: '2026-12-17', ramp: [25], rampStepDays: 2, followUpDays: [5, 12], postalAddress: 'Shashwatek Innovations Pvt Ltd, Lucknow', signature: 'BuySense sourcing team' };
    const m = composeOutreach({ name: 'Acme', host: 'acme.com', kind: 'manufacturer', categories: ['general manufacturing', 'NAICS 332710, CA'], country_code: 'US' }, 0, s, env, 'info@acme.com');
    expect(m.subject).toBe('Wholesale enquiry: your fabricated metal products for US buyers');
    expect(m.text).not.toMatch(/NAICS|general manufacturing/);
    const b = composeBuyerOutreach({ name: 'Cafe', needs: [], sells: ['NAICS 722511, TX'] }, 0, { ...s, countries: ['US'] } as never, env, 'info@cafe.com', null, 'ab-items');
    expect(b.subject).toBe('Cutting purchasing costs for restaurants and food service companies');
  });
});

