import { describe, it, expect } from 'vitest';
import { coldEmailBlockedByDomain } from '../src/outreach-countries.js';

describe('coldEmailBlockedByDomain (23 Dec)', () => {
  it('blocks country-code domains we may not cold-email', () => {
    for (const e of ['info@acd-gruppe.de', 'a@b.fr', 'x@y.co.uk'.replace('.co.uk', '.eu'), 'k@firm.ch', 's@x.pk', 'r@x.ru', 'c@x.cn']) expect(coldEmailBlockedByDomain(e)).not.toBeNull();
  });
  it('lets generic and allowed country domains through', () => {
    for (const e of ['sales@cma-purchasing.com', 'a@b.org', 'x@firm.co.uk', 'y@firm.in', 'z@firm.ae', 'w@firm.ng']) expect(coldEmailBlockedByDomain(e)).toBeNull();
  });
});
