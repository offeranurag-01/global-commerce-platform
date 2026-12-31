import { it, expect } from 'vitest';
import { publicRequirementTitle, requirementSource, requirementFit, sellingWords } from '../src/requirements.js';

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
