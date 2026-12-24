import { describe, it, expect } from 'vitest';
import { senderLines, SENDER_NAME, SENDER_PHONE } from '../src/handlers/outreach.js';

// D22m (owner 24 Dec 2026): automatic buyer and supplier emails are signed by a real, named person,
// using only the name and phone already public on /legal/contact. No job title.
describe('D22m named sender in automatic emails', () => {
  it('signs with the public name and phone, keeping the saved team line', () => {
    expect(senderLines('BuySense sourcing team')).toBe(`Anurag Srivastava\nBuySense sourcing team\nPhone: +91 91515 54418`);
    expect(SENDER_NAME).toBe('Anurag Srivastava');
    expect(SENDER_PHONE).toBe('+91 91515 54418');
  });
  it('does not repeat the name or leave an empty line', () => {
    expect(senderLines('Anurag Srivastava')).toBe(`Anurag Srivastava\nPhone: +91 91515 54418`);
    expect(senderLines('')).toBe(`Anurag Srivastava\nPhone: +91 91515 54418`);
  });
  it('adds no job title', () => {
    expect(senderLines('BuySense team')).not.toMatch(/founder|ceo|director|manager|head of/i);
  });
});
