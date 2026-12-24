import { describe, it, expect } from 'vitest';
import { utmFromUrl, withUtm } from '../lib/utm';

describe('campaign tags', () => {
  it('are read from the address and survive sign-in, and nothing else is passed on', () => {
    expect(utmFromUrl('?utm_source=linkedin&utm_campaign=c04-find-buyers')).toEqual({ utmSource: 'linkedin', utmCampaign: 'c04-find-buyers' });
    expect(withUtm('/supplier', '?utm_source=linkedin&utm_campaign=c04-find-buyers&email=a@b.com')).toBe('/supplier?utm_source=linkedin&utm_campaign=c04-find-buyers');
    expect(withUtm('/supplier', '')).toBe('/supplier');
  });
});
