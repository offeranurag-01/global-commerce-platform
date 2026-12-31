import { it, expect } from 'vitest';
import { badgeSvg, companyUrl, qrSvg } from '../lib/company-share';

it('the badge claims "Verified" only with a check date, and escapes the company name', () => {
  expect(badgeSvg('A & <b>', '2026-12-24T10:00:00Z')).toContain('Verified on BuySense · Dec 2026');
  expect(badgeSvg('A & <b>', null)).not.toContain('Verified');
  expect(badgeSvg('A & <b>', null)).not.toMatch(/<b>|A & /);
});
it('each shared piece carries its own source tag, so its visits can be counted', async () => {
  expect(companyUrl('x-1', 'catalogue')).toMatch(/\/companies\/x-1\?utm_source=supplier-catalogue&utm_campaign=supplier-sharing$/);
  expect(await qrSvg(companyUrl('x-1', 'card'))).toMatch(/^<svg/);
});
