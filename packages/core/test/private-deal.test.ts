import { describe, it, expect } from 'vitest';
import { hideContacts } from '../src/private-deal.js';

describe('private deals: contact details stay with BuySense (owner 31 Dec 2026)', () => {
  it('takes out email, website, phone and the company name', () => {
    const t = hideContacts('Acme Foods needs 600 kg. Write to buy@acme.co.uk or www.acme.co.uk/buy, acme.com, call 098765 43210 or +44 20 7946 0958.', 'Acme Foods');
    expect(t).not.toMatch(/acme|98765|7946/i);
    expect(t).toContain('needs 600 kg');
  });
  it('leaves sizes, grades, part numbers and dates alone', () => {
    const s = 'Plate 6061-T651, 2500 x 1250 x 12.5 mm, part 1234567890, EN 10204:2004, by 2027-01-15, 1.5 kW, IP65, contact plate 40 mm';
    expect(hideContacts(s, 'Co')).toBe(s);
  });
});
