export type Requirement = { id: string; kind: 'tender'; title: string; category: string | null; trade: string | null; country: string | null; closesAt: string; publishedOn: string | null; source: { name: string; licence: string } };
export type RequirementList = { total: number; matching: number; page: number; pages: number; countries: { code: string; count: number }[]; items: Requirement[] };
export const closing = (iso: string) => new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });
