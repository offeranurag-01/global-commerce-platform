import { describe, it, expect } from 'vitest';
import { isWhatsappStop, replyNeedsOwnerYes, whatsappContact, whatsappLink, whatsappDigits, WHATSAPP_DEFAULT_NUMBER } from '../src/whatsapp';

describe('whatsappLink (23 Dec)', () => {
  it('falls back to the default number when the setting is empty or missing', () => {
    expect(whatsappLink(undefined, '')).toBe(`https://wa.me/${WHATSAPP_DEFAULT_NUMBER}`);
    expect(whatsappLink('Hi', undefined)).toBe(`https://wa.me/${WHATSAPP_DEFAULT_NUMBER}?text=Hi`);
  });
  it('uses a configured number and refuses an invalid one', () => {
    expect(whatsappLink('a b', '+44 7700 900123')).toBe('https://wa.me/447700900123?text=a%20b');
    expect(whatsappLink(undefined, '12')).toBeNull();
    expect(whatsappDigits('0091 98765 43210')).toBe('919876543210');
  });
});

describe('WhatsApp replies (29 Dec)', () => {
  it('knows a request to stop from a sentence with the word stop', () => {
    for (const s of ['STOP', 'stop.', 'Please stop', 'unsubscribe', 'Band karo!']) expect(isWhatsappStop(s)).toBe(true);
    for (const s of ['We can stop by your office', 'non-stop supply needed', '', null]) expect(isWhatsappStop(s)).toBe(false);
  });
  it('asks for the owner’s yes on money, payments and promises, not on questions', () => {
    for (const s of ['Our price is Rs 500', '₹ 90 each', '5 USD per kg', '10% off', 'Please pay the advance', 'We guarantee it', '90/- per piece', '2 lakh rupees']) expect(replyNeedsOwnerYes(s), s).toBe(true);
    for (const s of ['Please send your best price for 500 bags', 'Which size do you need?', 'We will reply within 24 hours', '20 sarees']) expect(replyNeedsOwnerYes(s), s).toBe(false);
  });
});

describe('whatsappContact (30 Dec)', () => {
  it('accepts a phone number or WhatsApp\u2019s own id for a username, nothing else', () => {
    expect(whatsappContact('+91 98765 43210')).toBe('919876543210'); expect(whatsappContact('IN.13491208655302741918')).toBe('IN.13491208655302741918');
    for (const v of ['', 'IN.', 'in.123', 'IN.12/3', 'someone', 'IN.1 OR 1']) expect(whatsappContact(v)).toBeNull();
  });
});
