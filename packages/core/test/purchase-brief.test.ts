import { describe, it, expect } from 'vitest';
import { readBrief, normaliseBrief, missingFields, isBusinessNeed, isServiceNeed } from '../src/index.js';

const today = new Date('2026-12-25T12:00:00Z');
const read = (t: string) => readBrief(t, today);

describe('purchasing assistant: reading a need without AI', () => {
  it('reads product, quantity, unit, place and date', () => {
    expect(read('We need 600 kg neem leaf powder, food grade, delivered to Dubai by 30 January')).toMatchObject({ product: 'neem leaf powder, food grade', quantity: 600, unit: 'kg', country: 'AE', city: 'Dubai', neededBy: '2027-01-30' });
    expect(read('200 office chairs for our new office in Nairobi, delivery in February')).toMatchObject({ product: 'office chairs', quantity: 200, unit: null, country: 'KE', neededBy: null });
    expect(read('Looking for 2.5 tonnes of basmati rice to Kenya')).toMatchObject({ product: 'basmati rice', quantity: 2500, unit: 'kg', country: 'KE' });
    expect(read('5,000 pairs of safety shoes, max USD 12 per pair, shipped to the United Kingdom by March 15, 2027')).toMatchObject({ quantity: 5000, unit: 'pairs', maxUnitPrice: 12, currency: 'USD', country: 'GB', neededBy: '2027-03-15' });
  });
  it('asks instead of guessing', () => {
    expect(missingFields(read('We need steel water bottles with our logo'))).toEqual(['quantity', 'country', 'neededBy']);
    expect(read('Need 100 desks, budget $5000').maxUnitPrice).toBeNull(); // a total budget is never turned into a unit price
    expect(read('Need 40 laptops made in China').country).toBeNull(); // origin, not destination
    expect(read('Need 40 laptops to Kenya or to Ghana').country).toBeNull();
    expect(read('Rice in bags of 25 kg').quantity).toBeNull(); // a pack size
    expect(read('LED lights 30 W, 6 m poles').quantity).toBeNull();
    expect(read('Need 10 desks by 31 February').neededBy).toBeNull();
  });
  it('holds AI output to what the buyer wrote', () => {
    const text = 'Neem powder 600 kg to Dubai';
    const b = normaliseBrief({ product: 'Neem leaf powder', quantity: 6000, unit: 'kg', maxUnitPrice: 3, currency: 'USD', country: 'AE', city: 'Dubai', neededBy: '2027-01-30', specs: ['Mesh 80', 'Powder form'], questions: ['Which mesh size?', 'b', 'Organic certificate needed?', 'Pack size?', 'x4 extra question'] }, text, today);
    expect(b).toMatchObject({ product: 'Neem leaf powder', quantity: 600, unit: 'kg', maxUnitPrice: null, neededBy: null, country: 'AE', specs: ['Powder form'] });
    expect(b.questions).toHaveLength(3);
    expect(normaliseBrief({ country: 'ZZ', quantity: '600' }, text, today)).toMatchObject({ product: 'Neem powder', quantity: 600, country: 'AE' });
  });
  it('does not take a shopper for a business buyer, and hears trade words (27 Dec)', () => {
    for (const t of ['200 watt speaker', '1000 piece puzzle', '32gb usb drive', '24 pack pens', '100 led string lights', '2026 calendar', '20000 mah power bank', 'laptop under 50000']) expect(isBusinessNeed(t), t).toBe(false);
    for (const t of ['need supplier for packaging boxes', 'looking for a manufacturer of steel pipes', 'I want to import tiles from India', 'two containers of ceramic tiles', '1000 pieces of steel bolts', '500 LED bulbs for a hotel']) expect(isBusinessNeed(t), t).toBe(true);
    expect(read('We need 1000 pieces of steel bolts')).toMatchObject({ quantity: 1000, unit: 'pieces' });
  });
  it('hears a service, and does not mistake goods or a shopper for one (28 Dec)', () => {
    for (const t of ['Daily cleaning services for our office in Mumbai', 'need freight forwarding from India to Kenya', 'website development for our clinic', '5 security guards for our warehouse in Dubai', 'looking for a catering contract', 'annual maintenance of lifts in our hotel']) { expect(isServiceNeed(t), t).toBe(true); expect(isBusinessNeed(t), t).toBe(true); expect(read(t).unit, t).toBe('service'); }
    for (const t of ['cleaning products for our hotel', '200 chairs with installation for our office', '12 piece dinner service set', 'watch repair kit', 'car service near me', 'website design book', '500 kg cleaning powder for our hotel', 'wireless earbuds']) expect(isServiceNeed(t), t).toBe(false);
    for (const t of ['cleaning products for our hotel', 'car service near me', 'phone repair', 'seo book for my business']) expect(isBusinessNeed(t), t).toBe(false);
    const b = read('Daily cleaning services for our office in Mumbai, from 1 February');
    expect(b).toMatchObject({ product: 'Daily cleaning services', quantity: null, unit: 'service', country: 'IN', city: 'Mumbai', neededBy: '2027-02-01' });
    expect(missingFields(b)).toEqual([]);
    expect(normaliseBrief({ product: 'Office cleaning', quantity: null, unit: 'service', country: 'IN' }, 'Someone to clean the office daily in Mumbai', today)).toMatchObject({ product: 'Office cleaning', unit: 'service', quantity: null });
  });
  it('tells a business purchase from a shopping search', () => {
    for (const t of ['We need 600 kg neem leaf powder', '200 office chairs for our office', 'bulk steel bottles', '1 container of tiles', '2 tonnes rice']) expect(isBusinessNeed(t), t).toBe(true);
    for (const t of ['I need a laptop under $800 for video editing', 'Find a birthday gift for my father under ₹2,000', 'RTX 4090 graphics card', 'iphone 15 case', 'Office chair for a small team under $150', '5 kg dumbbells', '500 ml water bottle', 'gift for 50 year old']) expect(isBusinessNeed(t), t).toBe(false);
  });
});
