import { describe, it, expect } from 'vitest';
import { buildAffiliateLink, linkPreservesAttribution } from '../src/affiliate-links.js';

describe('Amazon-style tag from the publisher id env var', () => {
  const t = { template: '{url}', appendParams: { tag: '{publisherId}' }, allowedHosts: ['amazon.in'], publisherId: 'buysense05-21' };
  it('appends tag to the product URL, keeping its own params', () => {
    const l = buildAffiliateLink('https://www.amazon.in/dp/B0TEST1234?th=1', t);
    expect(l).toBe('https://www.amazon.in/dp/B0TEST1234?th=1&tag=buysense05-21');
    expect(linkPreservesAttribution(l, t)).toBe(true);
  });
  it('refuses to build without the id, and never overwrites another tag', () => {
    expect(() => buildAffiliateLink('https://www.amazon.in/dp/B0TEST1234', { ...t, publisherId: undefined })).toThrow(/empty/);
    expect(() => buildAffiliateLink('https://www.amazon.in/dp/B0TEST1234?tag=someone-21', t)).toThrow(/overwrite/);
  });
});
