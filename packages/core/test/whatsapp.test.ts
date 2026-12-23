import { describe, it, expect } from 'vitest';
import { whatsappLink, whatsappDigits, WHATSAPP_DEFAULT_NUMBER } from '../src/whatsapp';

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
