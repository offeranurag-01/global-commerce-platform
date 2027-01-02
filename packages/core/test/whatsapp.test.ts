import { describe, it, expect } from 'vitest';
import {isWhatsappStop, replyNeedsOwnerYes, whatsappContact, whatsappLink, whatsappDigits, WHATSAPP_DEFAULT_NUMBER, whatsappKind, whatsappMissing, whatsappQuestionDraft, WHATSAPP_BUY_TEXT, WHATSAPP_SUPPLY_TEXT } from '../src/whatsapp';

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

describe('sorting enquiries (31 Dec)', () => {
  it('sorts by our own link texts, leaves the owner\u2019s other business alone, and says nothing when unsure', () => {
    expect(whatsappKind(`${WHATSAPP_BUY_TEXT}500 bags`)).toBe('buyer'); expect(whatsappKind(`${WHATSAPP_SUPPLY_TEXT}LED lights`)).toBe('supplier');
    expect(whatsappKind("Hi BuySense, I'd like to order: Bonsai (\u20b9900). Delivery to (city, country): Pune")).toBe('buyer');
    expect(whatsappKind('Hello, I want details of the AI Yuva course')).toBe('other');
    for (const t of ['Hello', 'I need 500 bags', 'What is BuySense?', '']) expect(whatsappKind(t), t).toBeNull();
  });
  it('lists only what is still missing', () => {
    expect(whatsappMissing('buyer', [WHATSAPP_BUY_TEXT])).toHaveLength(3);
    expect(whatsappMissing('buyer', [`${WHATSAPP_BUY_TEXT}cotton bags`])).toEqual(['What quantity do you need?', 'To which city and country should it be delivered?']);
    expect(whatsappMissing('buyer', [`${WHATSAPP_BUY_TEXT}cotton bags`, '500 pieces', 'Delivery to Pune'])).toEqual([]);
    expect(whatsappMissing('buyer', ["Hi BuySense, I'd like to order: Moringa in bulk (\u20b9300 per kg, smallest order 20 kg in total). Quantity in kg and delivery to (city in India, PIN code): "])).toHaveLength(2);
    expect(whatsappMissing('supplier', [`${WHATSAPP_SUPPLY_TEXT}LED lights, factory in Vietnam`])).toEqual([]);
    expect(whatsappMissing('other', ['hello'])).toEqual([]);
  });
  it('drafts a question that offers a person and needs no owner\u2019s yes', () => {
    const d = whatsappQuestionDraft(whatsappMissing('buyer', [WHATSAPP_BUY_TEXT]))!;
    expect(d).toContain('talk to a person'); expect(d).toContain('Team BuySense'); expect(replyNeedsOwnerYes(d)).toBe(false); expect(whatsappQuestionDraft([])).toBeNull();
  });
});
