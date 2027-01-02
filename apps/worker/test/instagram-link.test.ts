import { describe, expect, it } from 'vitest';
import { instagramCaption, instagramLinkText, tradeExamples } from '../src/handlers/marketing';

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
  const { facebookVideoText } = await import('../src/handlers/marketing');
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

describe('Post wording (gap check, 30 Dec 2026)', () => {
  const home = 'https://buysense.online'; const link = 'https://buysense.online/supplier?utm_source=instagram';
  it('leaves no "register here:" without a target', () => {
    expect(instagramCaption(`Register here: ${link}\n\n#export`, link, home)).toBe('Register here: Link in bio 👆 (buysense.online/supplier?utm_source=instagram)\n\n#export');
    expect(instagramCaption(`Free.\n${link}\n#b2b`, link, home)).toBe('Free.\n\n#b2b\nLink in bio 👆 (buysense.online/supplier?utm_source=instagram)');
  });
  it('names one market entry, one product and one service, changing daily', () => {
    const a = tradeExamples('rice', new Date('2027-01-02T00:00:00Z')); const b = tradeExamples('rice', new Date('2027-01-03T00:00:00Z'));
    expect(a.split(', ')).toHaveLength(3); expect(a.startsWith('rice, ')).toBe(true); expect(a).not.toBe(b);
  });
});
