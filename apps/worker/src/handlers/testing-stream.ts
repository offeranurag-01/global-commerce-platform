/**
 * Testing stream for our testing partner Matestlab (owner 22 Dec 2026: "till now we didn't get any enquiries for matest").
 * Inside the buyer stream's daily cap, up to TESTING_DAILY first emails a day go to manufacturers whose industry needs
 * testing (metals, plastics, coatings, electrical/electronic, medical devices, chemicals), naming the tests that fit that
 * industry and asking for one concrete thing: the part or material and the standard needed. Campaign 'testing' keeps
 * sends, replies and RFQs separate (report item 10). An extra stream: the all-trades buyer search is unchanged.
 * Only tests in Matestlab's own service list (/mnt/project-files/suppliers/matest-labs-listing.md, 18 Dec) are named; no lab
 * counts, prices or turnaround times, which Matestlab has not confirmed for these emails. The email asks for the requirement.
 */
export const TESTING_DAILY = 100;

export interface TestingFamily { id: string; what: string; tests: string }
export const TESTING_FAMILIES: (TestingFamily & { re: RegExp })[] = [
  // 22 Dec (MATEST via the owner): main groups are destructive, non-destructive, SEM/TEM/XRD, material characterization,
  // electrical and mechanical property testing; other tests on request. Tests named only from Matestlab's own listing.
  { id: 'medical', re: /medical (device|equipment|instrument)|surgical|dental|orthop|diagnostic/i, what: 'medical devices',
    tests: 'material characterization, mechanical property testing (tensile, compression, hardness) and failure analysis' },
  { id: 'coatings', re: /coating|paint|plating|powder coat|varnish/i, what: 'coatings and finishes',
    tests: 'peel and adhesion testing, surface roughness (optical profilometry), SEM microscopy and material characterization' },
  { id: 'plastics', re: /plastic|rubber|polymer|resin|moulded|molded/i, what: 'plastic and rubber parts',
    tests: 'material characterization (DSC, TGA, pyrolysis GC-MS), mechanical property testing (tensile, Charpy/Izod impact) and failure analysis' },
  { id: 'electrical', re: /electric|electronic|computer|semiconductor|circuit|cable|battery/i, what: 'electrical and electronic products',
    tests: 'electrical property testing (insulation and dielectric), SEM/TEM/XRD analysis, HALT reliability testing and failure analysis' },
  { id: 'metals', re: /metal|steel|alumin|casting|forging|foundr|machin(ed|ing) parts|fastener/i, what: 'metal parts',
    tests: 'mechanical property testing (tensile, hardness, Charpy impact), non-destructive testing (ultrasonic, radiography), XRD and ICP-MS analysis, and failure analysis' },
  { id: 'chemicals', re: /chemical|adhesive|lubricant|solvent|cosmetic|detergent/i, what: 'chemical products',
    tests: 'chemical analysis (HPLC/GC, ICP-MS for trace metals), XRD and thermal analysis (DSC, TGA)' },
  { id: 'ceramics', re: /ceramic|glass|composite|concrete|cement|refractor/i, what: 'ceramic, glass and composite materials',
    tests: 'material characterization, SEM/TEM/XRD analysis and mechanical property testing (hardness, bend and fracture)' },
  // Coordinator 22 Dec: any manufacturer that may need testing, not only the six industries above.
  { id: 'manufacturing', re: /manufactur|fabricat|factory|\bmills?\b|assembl|machinery|automotive parts|aerospace/i, what: 'products and materials',
    tests: 'destructive and non-destructive testing, mechanical and electrical property testing, material characterization and SEM/TEM/XRD analysis' },
];
/** One regular expression for SQL (Postgres ~*): any family. */
export const TESTING_SQL_RE = TESTING_FAMILIES.map((f) => f.re.source).join('|');

// 23 Dec audit: 40 "home and gift retailers" got "Testing for your electrical and electronic products" because what they
// SELL (e.g. electrical goods wholesale) matched. Testing is for companies that MAKE things: a retailer, wholesaler,
// distributor or reseller is skipped unless it also says it manufactures.
export const MAKER_RE = /manufactur|fabricat|factory|\bmills?\b|assembl|foundr|\bproducers?\b|\bmakers?\b|machine shop|machining/i;
export const TRADER_RE = /retail|wholesal|distribut|reseller|\bstores?\b|\bshops?\b|merchant|dealer|e-?commerce|trading/i;
export function testingFamily(p: { name?: string | null; segment?: string | null; sells?: string[] | null; needs?: string[] | null }): TestingFamily | null {
  const text = [p.segment ?? '', ...(p.sells ?? []), ...(p.needs ?? [])].join(' ');
  if (TRADER_RE.test(text) && !MAKER_RE.test(`${text} ${p.name ?? ''}`)) return null;
  const f = TESTING_FAMILIES.find((x) => x.re.test(text));
  return f ? { id: f.id, what: f.what, tests: f.tests } : null;
}

export function testingEmail(name: string, f: TestingFamily, step: number, parts: { site: string; footer: string; intro: string }) {
  const quote = `[[Request a testing quote|${parts.site}/partners/matestlab#quote]]`;
  const subject = `Testing for your ${f.what}`;
  if (step > 0) return { subject: `Re: ${subject}`,
    text: `Hello ${name} team,\n\nA short, last follow-up. If you need any of your ${f.what} tested, **reply with the part or material and the standard** and we'll come back with a quote from our testing partner Matestlab.\n\n${quote}\n\nWe won't email again unless you reply.${parts.footer}` };
  return { subject,
    text: `Hello ${name} team,\n\nCompanies making **${f.what}** often need tests such as ${f.tests}.\n\n**BuySense** works with **Matestlab Inc. (USA)**, our testing partner for materials testing, product testing and failure analysis. **Other tests are available on request.**\n\n**One question:** is there a part or material you need tested? **Reply with what it is and the standard or customer requirement**, and we'll come back with a quote. No cost to ask.\n\n${quote}\n\nOr simply **reply to this email**.\n\n${parts.intro}${parts.footer}` };
}
