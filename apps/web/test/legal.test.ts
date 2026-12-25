import { describe, expect, it } from 'vitest';
import { LEGAL, isUnreviewedPolicy } from '../lib/legal';

describe('draft line on policy pages (S28.2)', () => {
  it('is gone from information pages and the approved shipping and returns pages, and stays on unreviewed policies', () => {
    const drafts = Object.keys(LEGAL).filter(isUnreviewedPolicy).sort();
    expect(drafts).toEqual(['advertising-disclosure', 'affiliate-disclosure', 'cookies', 'digital-downloads', 'intellectual-property', 'privacy', 'terms']);
  });
});
