import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

// AdSense site ownership: ads.txt must name the owner's publisher id as DIRECT,
// and the layout must carry the matching google-adsense-account meta tag (no ad script).
describe('AdSense ownership files', () => {
  it('ads.txt authorises only the owner publisher id', () => {
    const txt = readFileSync(join(__dirname, '../public/ads.txt'), 'utf8').trim();
    expect(txt).toBe('google.com, pub-7626800676408061, DIRECT, f08c7922ca5dc8fd');
  });
  it('layout has the verification meta and loads no ad script', () => {
    const layout = readFileSync(join(__dirname, '../app/layout.tsx'), 'utf8');
    expect(layout).toContain("'google-adsense-account'");
    expect(layout).toContain('ca-pub-7626800676408061');
    expect(layout).not.toContain('adsbygoogle');
  });
});
