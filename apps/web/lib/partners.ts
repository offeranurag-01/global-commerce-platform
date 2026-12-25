/**
 * Named service partners shown on /partners.
 * A company is listed here only after it has agreed to be named as a BuySense partner and to the use of its logo
 * (hard rule: never claim an unapproved partner). Matestlab: owner confirmed their agreement on 18 Dec 2026.
 * Figures are the partner's own published claims, taken from its capability deck and write-up, and are labelled as theirs.
 */
export type Partner = {
  slug: string; name: string; short: string; logo: string; website: string; location: string; tagline: string; intro: string;
  services: { title: string; text: string; items: string[] }[];
  facts: { value: string; label: string }[];
  agreedOn: string;
};

export const PARTNERS: Partner[] = [
  {
    slug: 'matestlab',
    name: 'Matestlab Inc.',
    short: 'Matestlab',
    logo: '/partners/matestlab-logo.png',
    website: 'https://www.matestlabs.com',
    location: 'Claymont, Delaware, USA',
    tagline: 'Testing services partner',
    intro: 'Matestlab is a US-based material testing service provider for researchers, innovators, R&D, quality and procurement teams. It pairs in-house materials science expertise with a broad network of accredited partner laboratories, so one team handles routine and critical material and product testing across materials, techniques and standards.',
    services: [
      { title: 'Materials testing', text: 'Destructive and non-destructive testing with mechanical, chemical, thermal, optical and electrical methods to ASTM, ISO and other standards.', items: ['Polymers and plastics: tensile, flexural, impact, thermal, optical, chemical resistance', 'Metals and alloys: hardness, tensile, corrosion, metallography, composition', 'Ceramics: density, porosity, thermal stability, hardness', 'Paints and coatings: adhesion, thickness, weathering, corrosion protection', 'Electrical insulation: dielectric strength, surface and volume resistivity', 'Iron and steel products: ASTM A-series, tensile, impact, hardness', 'Water and environmental: chemical, biological and physical water quality', 'Medical devices: biocompatibility, sterility, mechanical (ISO 13485)', 'Chemical analysis'] },
      { title: 'Product testing', text: 'End-to-end product quality and performance evaluation using standard and custom test methods at accredited laboratories.', items: ['Standard and custom methodologies', 'Non-standard specimens and tailor-made test programmes', 'Reports for regulatory and research submissions'] },
      { title: 'Failure analysis', text: 'Root cause and failure mode analysis to find why a material or product failed and stop it happening again in manufacturing.', items: ['Root cause analysis', 'Failure mode analysis', 'Recommendations to prevent recurrence'] },
      { title: 'Custom research and synthesis', text: 'Synthesis of new chemical entities, impurities, reference standards, intermediates and specialty chemicals, plus analytical method development.', items: ['Pharmaceuticals and agrochemicals: API synthesis and intermediates, target discovery and molecule design', 'Impurities and reference standards: reference compounds, QC impurity standards, structure elucidation', 'Process R&D: synthetic scheme development, process optimisation, scale-up studies', 'Specialty chemicals: novel scaffolds and building blocks, library synthesis, analytical method development'] },
    ],
    facts: [
      { value: '2,200+', label: 'accredited partner laboratories in the US, with international capability' },
      { value: '10,000+', label: 'test types to ASTM, ISO, MIL, DIN, OECD and more' },
      { value: '15 min', label: 'targeted follow-up questions after a query' },
      { value: '5–7 days', label: 'typical routine analysis turnaround' },
    ],
    agreedOn: '2026-12-18',
  },
];

export const MATEST_TECHNIQUES: [string, string][] = [
  ['SEM', 'Scanning electron microscopy: surface morphology, microstructure, elemental mapping'],
  ['TEM', 'Transmission electron microscopy: nano-scale internal structure'],
  ['XRD', 'X-ray diffraction: crystal structure and phase identification'],
  ['DSC', 'Differential scanning calorimetry: Tg, melting, crystallisation'],
  ['TGA', 'Thermogravimetric analysis: thermal stability, decomposition, composition'],
  ['TMA', 'Thermomechanical analysis: dimensional change with temperature'],
  ['ICP-MS', 'Trace element and heavy metal quantification'],
  ['Pyrolysis GC-MS', 'Polymer ID, volatile organics, chemical fingerprinting'],
  ['HPLC / GC', 'Separation and quantification of chemical compounds'],
  ['HALT', 'Highly accelerated life testing for reliability'],
  ['Optical profilometry', 'Non-contact 3D surface roughness and topography'],
];

/** MATEST's main test groups, as MATEST gave them to the owner on 22 Dec 2026; other tests are available on request. */
export const MATEST_GROUPS = ['Destructive testing', 'Non-destructive testing', 'SEM / TEM / XRD', 'Material characterization', 'Electrical property testing', 'Mechanical property testing'];
export const MATEST_DT = ['Tensile and compression', 'Charpy / Izod impact', 'Bend and fracture', 'Peel and adhesion', 'Crush and drop weight', 'Hardness by indentation (Brinell, Rockwell, Vickers)'];
export const MATEST_NDT = ['Rebound hardness', 'Static and dynamic friction', 'Optical profilometry (surface roughness)', 'Ultrasonic testing (ASTM A578)', 'Radiography and visual inspection', 'Electrical / dielectric properties'];
export const MATEST_INDUSTRIES: [string, string][] = [
  ['Automotive', 'Component durability, fuel system materials, coatings, rubber parts'],
  ['Pharmaceuticals', 'API testing, excipient analysis, packaging material compliance'],
  ['Healthcare', 'Medical device biocompatibility, sterility, mechanical testing'],
  ['Metals and semiconductors', 'Alloy verification, wafer surface analysis, trace elements'],
  ['Energy and commodities', 'Corrosion testing, insulation materials, lubricant analysis'],
];
export const MATEST_TURNAROUND: [string, string][] = [['5–7 days', 'Routine analyses'], ['10–12 days', 'Research-oriented projects'], ['2–3 weeks', 'Failure analysis']];

export const partnerBySlug = (slug: string) => PARTNERS.find((p) => p.slug === slug);

/** Partners a site search should point to (22 Dec: "matestlab" and "matest" searches found nothing though /partners/matestlab exists). */
const norm = (t: string) => t.toLowerCase().replace(/[^a-z0-9]+/g, '');
export function partnersForQuery(q: string): Partner[] {
  const n = norm(q);
  if (n.length < 4) return [];
  return PARTNERS.filter((p) => [p.slug, p.name, p.short, p.website.replace(/^https?:\/\/(www\.)?/, '')].some((x) => { const k = norm(x); return k.includes(n) || n.includes(k.slice(0, 6)); }));
}
