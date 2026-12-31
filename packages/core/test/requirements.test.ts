import { describe, it, expect } from 'vitest';
import { publicRequirementTitle, requirementSource, requirementFit, sellingWords, publicTextProblem, namesPrice, withoutContacts } from '../src/requirements.js';

it('a public title never carries the buyer, an email, a link or a phone number', () => {
  expect(publicRequirementTitle('Northtown Council - Supply of LED street lights', 'Northtown Council')).toBe('Supply of LED street lights');
  expect(publicRequirementTitle("Office chairs for NORTHTOWN  council's library, mail buy@north.test or +44 20 7946 0000 https://north.test/x", 'Northtown Council')).toBe('Office chairs for library, mail or');
  expect(publicRequirementTitle('Northtown Council', 'Northtown Council')).toBeNull();
  expect(publicRequirementTitle('Suministro de papel (A4)', null)).toBe('Suministro de papel (A4)');
  expect(publicRequirementTitle('Paint for the Artisan Hall', 'Art')).toBe('Paint for the Artisan Hall'); // part of a word is not the name
});
it('only sources with a known licence can be shown', () => {
  expect(requirementSource('contracts_finder_tender')?.licence).toMatch(/Open Government/);
  expect(requirementSource('ocp_63')).not.toBeNull();
  expect(requirementSource('somewhere')).toBeNull();
});
it('matches on what the supplier sells, not on words every notice has', () => {
  const s = sellingWords(['LED lights', 'Supply services', 'Façade panels']);
  expect(requirementFit(s, 'Supply of LED street light fittings')).toEqual(['led', 'light']);
  expect(requirementFit(s, 'Supply services framework')).toEqual([]);
  expect(requirementFit(s, 'Facade repair')).toEqual(['facade']);
});

describe('texts people write for the public page', () => {
  it('refuses contacts and the writer\'s own name, and lets sizes, dates and part numbers through', () => {
    for (const t of ['write to a@b.co', 'see www.x.org', 'see shop-x.com today', 'call +91 98765 43210', 'Made by ACME  Works for you']) expect(publicTextProblem(t, 'Acme Works')).toBeTruthy();
    for (const t of ['4,000 PVC pipes 110 mm x 6 m, by 2027-02-15', 'Steel grade 1.4301, part 6204-2RS, 40 ft container']) expect(publicTextProblem(t, 'Acme Works')).toBeNull();
  });
});

it('finds a price in an offer text, not sizes or quantities', () => {
  for (const t of ['only $4.50 each', 'Rs. 200 per kg', '12 EUR/m', 'INR 90', '₹1,200']) expect(namesPrice(t)).toBe(true);
  for (const t of ['2,500 m, 300 gsm', '40 ft container, 60 W', '50 pounds bags', '3 rsj beams']) expect(namesPrice(t)).toBe(false);
});

it('takes contacts out of a company description and leaves the rest', () => {
  const t = withoutContacts('We make pumps, 110 mm. Mail a@b.co, see www.x.org or pumps-x.com/list, call +91 98765 43210. Since 1999.');
  expect(t).toMatch(/^We make pumps, 110 mm\./); expect(t).toMatch(/Since 1999\.$/); expect(t).not.toMatch(/a@b|x\.org|pumps-x|98765/);
});
