import { describe, expect, it } from 'vitest';
import { instagramLinkText } from '../src/handlers/marketing';

describe('Instagram caption link (24 Dec 2026)', () => {
  const home = 'https://buysense.online';
  it('keeps the page and campaign tags of our own links', () => {
    expect(instagramLinkText('https://buysense.online/rfq/new?utm_source=instagram&utm_medium=social&utm_campaign=c01-beat-my-quotation', home))
      .toBe('buysense.online/rfq/new?utm_source=instagram&utm_medium=social&utm_campaign=c01-beat-my-quotation');
  });
  it('falls back to the home page for no link, other sites or bad links', () => {
    expect(instagramLinkText(undefined, home)).toBe('buysense.online');
    expect(instagramLinkText('https://example.com/x', home)).toBe('buysense.online');
    expect(instagramLinkText('not a url', home)).toBe('buysense.online');
    expect(instagramLinkText('https://buysense.online/', home)).toBe('buysense.online');
  });
});

describe('Instagram caption and Facebook reel text (29 Dec 2026)', async () => {
  const { instagramCaption, facebookVideoText } = await import('../src/handlers/marketing');
  const link = 'https://buysense.online/rfq/new?utm_source=facebook&utm_medium=social&utm_campaign=x';
  it('points Instagram to the bio and keeps the tagged page as text', () => {
    expect(instagramCaption(`Post ${link}`, link, 'https://buysense.online')).toBe('Post \nLink in bio 👆 (buysense.online/rfq/new?utm_source=facebook&utm_medium=social&utm_campaign=x)');
  });
  it('adds the tagged link to a Facebook reel description once', () => {
    expect(facebookVideoText('Reel text', link)).toBe(`Reel text\n${link}`);
    expect(facebookVideoText(`Reel ${link}`, link)).toBe(`Reel ${link}`);
    expect(facebookVideoText('Reel text', undefined)).toBe('Reel text');
  });
});
