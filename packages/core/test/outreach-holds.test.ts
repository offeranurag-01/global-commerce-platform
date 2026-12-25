import { describe, expect, it } from 'vitest';
import { parseHold, notHeldEmailSql, notHeldHostSql } from '../src/index.js';

describe('outreach holds (25 Dec 2026)', () => {
  it('takes domains, URLs and single addresses', () => {
    expect(parseHold('ISCWales.com')).toEqual({ target: 'iscwales.com', kind: 'domain' });
    expect(parseHold('https://www.kandytoys.co.uk/contact')).toEqual({ target: 'kandytoys.co.uk', kind: 'domain' });
    expect(parseHold('Sales@Example.co.nz')).toEqual({ target: 'sales@example.co.nz', kind: 'address' });
  });
  it('refuses a whole free-mail domain and bad input', () => {
    expect(parseHold('outlook.co.nz')).toHaveProperty('error');
    expect(parseHold('someone@outlook.co.nz')).toEqual({ target: 'someone@outlook.co.nz', kind: 'address' });
    expect(parseHold('not a domain')).toHaveProperty('error');
    expect(parseHold('a@b@c.com')).toHaveProperty('error');
    expect(parseHold('')).toHaveProperty('error');
  });
  it('builds SQL on the given column', () => {
    expect(notHeldEmailSql('p.contact_email')).toContain("split_part(p.contact_email::text, '@', 2)");
    expect(notHeldHostSql('$1')).toContain("position('@' in h.target) = 0");
  });
});
