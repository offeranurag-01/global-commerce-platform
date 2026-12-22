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
  { id: 'medical', re: /medical (device|equipment|instrument)|surgical|dental|orthop|diagnostic/i, what: 'medical devices',
    tests: 'medical device materials testing, mechanical testing (tensile, compression, hardness) and failure analysis' },
  { id: 'coatings', re: /coating|paint|plating|powder coat|varnish/i, what: 'coatings and finishes',
    tests: 'peel and adhesion testing, surface roughness (optical profilometry) and SEM microscopy' },
  { id: 'plastics', re: /plastic|rubber|polymer|resin|moulded|molded/i, what: 'plastic and rubber parts',
    tests: 'polymer testing (DSC, TGA, pyrolysis GC-MS), tensile and Charpy/Izod impact testing, and failure analysis' },
  { id: 'electrical', re: /electric|electronic|computer|semiconductor|circuit|cable|battery/i, what: 'electrical and electronic products',
    tests: 'electrical insulation and dielectric testing, HALT reliability testing and failure analysis' },
  { id: 'metals', re: /metal|steel|alumin|casting|forging|foundr|machin(ed|ing) parts|fastener/i, what: 'metal parts',
    tests: 'metals and alloys testing, trace elements (ICP-MS), tensile, hardness and Charpy impact testing, ultrasonic testing (ASTM A578) and failure analysis' },
  { id: 'chemicals', re: /chemical|adhesive|lubricant|solvent|cosmetic|detergent/i, what: 'chemical products',
    tests: 'chemical analysis (HPLC/GC, ICP-MS for trace metals) and thermal analysis (DSC, TGA)' },
];
/** One regular expression for SQL (Postgres ~*): any family. */
export const TESTING_SQL_RE = TESTING_FAMILIES.map((f) => f.re.source).join('|');

export function testingFamily(p: { segment?: string | null; sells?: string[] | null; needs?: string[] | null }): TestingFamily | null {
  const text = [p.segment ?? '', ...(p.sells ?? []), ...(p.needs ?? [])].join(' ');
  const f = TESTING_FAMILIES.find((x) => x.re.test(text));
  return f ? { id: f.id, what: f.what, tests: f.tests } : null;
}

export function testingEmail(name: string, f: TestingFamily, step: number, parts: { site: string; footer: string; intro: string }) {
  const quote = `[[Request a testing quote|${parts.site}/partners/matestlab#quote]]`;
  const subject = `Testing for your ${f.what}`;
  if (step > 0) return { subject: `Re: ${subject}`,
    text: `Hello ${name} team,\n\nA short, last follow-up. If you need any of your ${f.what} tested, **reply with the part or material and the standard** and we'll come back with a quote from our testing partner Matestlab.\n\n${quote}\n\nWe won't email again unless you reply.${parts.footer}` };
  return { subject,
    text: `Hello ${name} team,\n\nCompanies making **${f.what}** often need tests such as ${f.tests}.\n\n**BuySense** works with **Matestlab Inc. (USA)**, our testing partner for materials testing, product testing and failure analysis to ASTM, ISO, MIL, DIN and OECD standards.\n\n**One question:** is there a part or material you need tested? **Reply with what it is and the standard or customer requirement**, and we'll come back with a quote. No cost to ask.\n\n${quote}\n\nOr simply **reply to this email**.\n\n${parts.intro}${parts.footer}` };
}
